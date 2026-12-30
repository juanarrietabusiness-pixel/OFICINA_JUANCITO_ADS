// El chat con un agente. Dos motores, y aquí está el cambio de uno a otro:
// - CONVERSAR lo contesta aquí mismo la IA de pago de ese agente (Ajustes → API y tokens).
// - TRABAJAR es una orden del mando: va a la suscripción de Claude, por la tarea programada del agente. Sale cuando en la
//   conversación pides el trabajo, o con «Mandar como tarea», que no usa la IA de pago.
// El mensaje se guarda antes de llamar a nadie: el mismo envío no sale dos veces.
import { CAMPOS, atiende, equipoDe } from "../../../compartido/campos.js";
import { id } from "../../nucleo/ids.js";
import { Rechazo } from "../../nucleo/respuesta.js";
import { limpiar } from "../../nucleo/validar.js";
import { agentes } from "../agentes/logica.js";
import { clientes } from "../clientes/logica.js";
import { puedePedido } from "../despertar/logica.js";
import { mandar } from "../mando/logica.js";
import * as T from "../tareas/logica.js";
import { conversar, porQueNoChatea } from "../motores/logica.js";

const ENVIO = /^[A-Za-z0-9-]{16,64}$/;
const CORTADO_MS = 3 * 60_000;
const COLS = "id, envio, cliente_id, cliente_nombre, de, texto, estado, detalle, enlace, creado, orden_id";

export async function mensajesDe(ctx, agenteId, tope = 60) {
  const { results } = await ctx.db.prepare(`SELECT ${COLS} FROM mensajes WHERE espacio_id = ? AND agente_id = ? ORDER BY n DESC LIMIT ?`).bind(ctx.espacio, agenteId, tope).all();
  const pedidos = await T.deOrdenes(ctx, results.map((m) => m.orden_id).filter(Boolean));
  // Un «enviando» viejo es una llamada que se cortó a medias: no se sabe si algo salió.
  return results.reverse().flatMap((m) => {
    const suyos = m.orden_id ? pedidos.filter((t) => t.orden_id === m.orden_id) : [];
    const con = { ...m, estado: m.estado === "enviando" && m.creado <= ctx.ahora - CORTADO_MS ? "duda" : m.estado,
      pedidos: suyos.map((t) => ({ id: t.id, agente_id: t.agente_id, agente: t.agente, estado: t.estado, disparo: t.disparo, detalle: t.disparo_detalle, enlace: t.enlace })) };
    // Lo que entregó cada uno sale detrás del mensaje, como respuesta de quien lo hizo.
    return [con, ...suyos.filter((t) => t.resultado || t.error).map((t) => ({ id: `${t.id}_r`, de: "agente", nombre: t.agente, texto: t.estado === "fallida" ? t.error : t.resultado || t.error, estado: "respuesta", detalle: "", enlace: t.enlace, cliente_id: m.cliente_id, cliente_nombre: m.cliente_nombre, creado: t.terminada || m.creado, pedidos: [] }))];
  });
}
/** La conversación y, antes de escribir, si se puede charlar y si se puede mandar una tarea (o por qué no). */
export async function conversacion(ctx, agente) {
  return { mensajes: await mensajesDe(ctx, agente.id), aviso: (await puedePedido(ctx, agente, { charla: true })) || (await porQueNoChatea(ctx, agente)), aviso_tarea: await puedePedido(ctx, agente) };
}
export async function borrarDeAgente(ctx, agenteId) {
  await ctx.db.prepare("DELETE FROM mensajes WHERE espacio_id = ? AND agente_id = ?").bind(ctx.espacio, agenteId).run();
}
async function clientePara(ctx, agente, clienteId) {
  if (!clienteId) return null;
  const c = await clientes.ver(ctx, clienteId);
  if (!atiende(agente, c)) throw new Rechazo(400, `${agente.nombre} no atiende a ${c.nombre} con sus reglas de ahora. Elige otro cliente o cambia a quién atiende.`);
  return c;
}
async function guardar(ctx, agente, cliente, { de, texto, estado, envio = null }) {
  const nuevo = id("me");
  const r = await ctx.db
    .prepare("INSERT INTO mensajes (id, espacio_id, agente_id, cliente_id, cliente_nombre, envio, de, texto, estado, creado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING")
    .bind(nuevo, ctx.espacio, agente.id, cliente?.id ?? null, cliente?.nombre ?? "", envio, de, texto, estado, ctx.ahora).run();
  return r.meta.changes ? nuevo : null;
}
const cerrar = (ctx, cual, { estado, detalle = "", enlace = "", orden_id = null }) => ctx.db
  .prepare("UPDATE mensajes SET estado = ?, detalle = ?, enlace = ?, orden_id = ? WHERE id = ? AND espacio_id = ? AND estado = 'enviando'")
  .bind(estado, detalle, enlace, orden_id, cual, ctx.espacio).run();
const porque = (e) => { if (e instanceof Rechazo) return e.message; console.error("chat", e?.stack || e); return "Falló por dentro."; };

/** Del chat al mando. Devuelve cómo queda el mensaje; nunca lanza: el motivo se lee en la conversación. */
async function ordenar(ctx, agente, cliente, texto, envio) {
  try {
    const aviso = await puedePedido(ctx, agente);
    if (aviso) throw new Rechazo(409, aviso);
    const r = await mandar(ctx, { texto, cliente: cliente?.id || "", agente: agente.id, marca: `chat:${agente.id}:${envio}`, regla: "chat" });
    const hay = (d) => r.pedidos.filter((t) => t.disparo === d), van = [...hay("abierto"), ...hay("ronda"), ...hay("pendiente"), ...hay("enviando")];
    if (!van.length && !hay("duda").length) {
      // Lo que no salió se escribe otra vez: no se deja una copia esperando en la cola.
      for (const t of r.pedidos) if (t.estado === "cola") await T.pasar(ctx, t.id, "cancelada", ["cola"], { disparo: "no_salio", terminada: ctx.ahora });
      return { estado: "no_salio", detalle: (r.pedidos[0]?.disparo_detalle || "No salió.").replace(" y pulsa «Hazlo ahora» en Tareas", " y mándalo otra vez"), orden_id: r.orden_id };
    }
    const malos = hay("no_salio").map((t) => t.disparo_detalle);
    return { estado: hay("abierto").length ? "abierto" : van.length ? "espera" : "duda", detalle: [...malos, ...r.omitidos, ...hay("duda").map((t) => t.disparo_detalle)].join(" "), enlace: hay("abierto")[0]?.enlace || "", orden_id: r.orden_id };
  } catch (e) { return { estado: "no_salio", detalle: porque(e) }; }
}
export async function enviar(ctx, agente, { envio, como = "charla", ...datos }) {
  if (typeof envio !== "string" || !ENVIO.test(envio)) throw new Rechazo(400, "Falta la marca del envío. Recarga la página y vuelve a escribirlo.");
  if (!["charla", "tarea"].includes(como)) throw new Rechazo(400, "Di si es una charla o una tarea.");
  const { texto, cliente_id } = limpiar(CAMPOS.mensajes, datos);
  const cliente = await clientePara(ctx, agente, cliente_id);
  const previos = como === "charla" ? (await mensajesDe(ctx, agente.id, 20)).slice(-20) : [];
  const cual = await guardar(ctx, agente, cliente, { de: "dueno", texto, estado: "enviando", envio });
  if (!cual) return conversacion(ctx, agente); // ese mismo envío ya entró: no se dispara otra vez
  if (como === "tarea") {
    await cerrar(ctx, cual, await ordenar(ctx, agente, cliente, texto, envio));
    return conversacion(ctx, agente);
  }
  try {
    const aviso = await puedePedido(ctx, agente, { charla: true });
    if (aviso) throw new Rechazo(409, aviso);
    const [ags, cls] = await Promise.all([agentes.listar(ctx), clientes.listar(ctx)]);
    const activos = cls.filter((c) => c.activo);
    const r = await conversar(ctx, agente, { texto, cliente: cliente?.nombre || "", clientes: activos, equipo: equipoDe(agente.id, ags).filter((a) => a.activo), previos });
    await cerrar(ctx, cual, { estado: "contestado" });
    const suya = await guardar(ctx, agente, cliente, { de: "agente", texto: r.respuesta, estado: r.tarea ? "enviando" : "respuesta" });
    if (r.tarea) {
      const para = cliente || activos.find((c) => c.nombre.toLowerCase() === r.tarea.cliente.trim().toLowerCase()) || null;
      // Va el encargo que resumió la IA y, debajo, lo que escribió el dueño: si no coinciden, manda lo segundo.
      const completo = `${r.tarea.pedido}\n\nLo que escribió el dueño, tal cual: ${texto}`;
      await cerrar(ctx, suya, await ordenar(ctx, agente, para, completo.length <= CAMPOS.mensajes.texto.max ? completo : texto, envio));
    }
  } catch (e) { await cerrar(ctx, cual, { estado: "no_salio", detalle: porque(e) }); }
  return conversacion(ctx, agente);
}
