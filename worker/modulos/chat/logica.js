// El chat con un agente. Con sesión de Claude: cada mensaje dispara su tarea programada CON el cliente y el pedido, y
// abre un hilo. Por API: contesta aquí mismo. El mensaje se guarda antes de disparar: nada se pierde ni sale dos veces.
import { CAMPOS, atiende } from "../../../compartido/campos.js";
import { id } from "../../nucleo/ids.js";
import { Rechazo } from "../../nucleo/respuesta.js";
import { limpiar } from "../../nucleo/validar.js";
import { clientes } from "../clientes/logica.js";
import { dispararPedido, puedePedido } from "../despertar/logica.js";
import { conversar } from "../motores/logica.js";

const ENVIO = /^[A-Za-z0-9-]{16,64}$/;
const CORTADO_MS = 2 * 60_000;
const COLS = "id, cliente_id, cliente_nombre, de, texto, estado, detalle, enlace, creado";

export async function mensajesDe(ctx, agenteId, tope = 60) {
  const { results } = await ctx.db.prepare(`SELECT ${COLS} FROM mensajes WHERE espacio_id = ? AND agente_id = ? ORDER BY n DESC LIMIT ?`).bind(ctx.espacio, agenteId, tope).all();
  // Un «enviando» viejo es una llamada que se cortó a medias: no se sabe si el hilo se abrió.
  return results.reverse().map((m) => (m.estado === "enviando" && m.creado < ctx.ahora - CORTADO_MS ? { ...m, estado: "duda" } : m));
}
/** La conversación y, antes de escribir, si el mensaje va a salir o por qué no. */
export async function conversacion(ctx, agente) {
  return { mensajes: await mensajesDe(ctx, agente.id), aviso: await puedePedido(ctx, agente) };
}
export async function borrarDeAgente(ctx, agenteId) {
  await ctx.db.prepare("DELETE FROM mensajes WHERE espacio_id = ? AND agente_id = ?").bind(ctx.espacio, agenteId).run();
}
/** Lo que viaja en el disparo. Puro. El cliente y el pedido van con su nombre delante para que el agente no adivine. */
export function textoDelDisparo(agente, cliente, texto) {
  return [
    `Pedido para ${agente.nombre}, escrito por el dueño en el chat de la Oficina de Juancito Ads.`,
    `Cliente: ${cliente ? cliente.calendario_ref || cliente.nombre : "no eligió ninguno; si el pedido lo necesita y no lo nombra, pregúntalo en este hilo antes de empezar"}`,
    "Pedido:", texto, "",
    "Es un pedido directo: no está en la cola de la Oficina, así que no hace falta mi_turno.",
  ].join("\n");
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
const cerrar = (ctx, cual, estado, detalle = "", enlace = "") => ctx.db
  .prepare("UPDATE mensajes SET estado = ?, detalle = ?, enlace = ? WHERE id = ? AND espacio_id = ? AND estado = 'enviando'")
  .bind(estado, detalle, enlace, cual, ctx.espacio).run();

export async function enviar(ctx, agente, { envio, ...datos }) {
  if (typeof envio !== "string" || !ENVIO.test(envio)) throw new Rechazo(400, "Falta la marca del envío. Recarga la página y vuelve a escribirlo.");
  const { texto, cliente_id } = limpiar(CAMPOS.mensajes, datos);
  const cliente = await clientePara(ctx, agente, cliente_id);
  const previos = agente.motor === "api" ? await mensajesDe(ctx, agente.id, 10) : [];
  const cual = await guardar(ctx, agente, cliente, { de: "dueno", texto, estado: "enviando", envio });
  if (!cual) return conversacion(ctx, agente); // ese mismo envío ya entró: no se dispara otra vez
  if (agente.motor === "api") {
    const aviso = await puedePedido(ctx, agente);
    try {
      if (aviso) throw new Rechazo(409, aviso);
      const respuesta = await conversar(ctx, agente, { texto, cliente: cliente?.nombre || "", previos });
      await guardar(ctx, agente, cliente, { de: "agente", texto: respuesta, estado: "respuesta" });
      await cerrar(ctx, cual, "contestado");
    } catch (e) {
      if (!(e instanceof Rechazo)) console.error("chat", e?.stack || e);
      await cerrar(ctx, cual, "no_salio", e instanceof Rechazo ? e.message : "Falló por dentro al contestar.");
    }
  } else {
    const r = await dispararPedido(ctx, agente, textoDelDisparo(agente, cliente, texto), `Chat${cliente ? ` · ${cliente.nombre}` : ""}: ${texto}`);
    await cerrar(ctx, cual, r.desperto ? "abierto" : r.duda ? "duda" : "no_salio", r.porque, r.enlace);
  }
  return conversacion(ctx, agente);
}
