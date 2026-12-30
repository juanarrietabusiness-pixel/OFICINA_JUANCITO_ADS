// El mando: la oficina como control remoto. Una orden → el reparto → una tarea por agente y cliente → cada una dispara
// su tarea programada de Claude, que abre un hilo → el hilo entrega aquí. Un disparo NUNCA se repite solo.
import { leerAjuste, guardarAjuste } from "../../nucleo/ajustes.js";
import { anotar } from "../../nucleo/bitacora.js";
import { huella, id } from "../../nucleo/ids.js";
import { Rechazo } from "../../nucleo/respuesta.js";
import { agentes, trabaja } from "../agentes/logica.js";
import { clientes } from "../clientes/logica.js";
import * as T from "../tareas/logica.js";
import * as Ap from "../aprobaciones/logica.js";
import { disparosDesde, dispararPedido, reglaDespierta, tieneDespertador } from "../despertar/logica.js";
import { decir, leer, nuevasDelDueno } from "../sala/logica.js";
import { REPARTIDOR } from "../../../compartido/campos.js";
import { repartir } from "./reparto.js";
import { textoDelPedido } from "./texto.js";
export { tomarRonda } from "./ronda.js";

const HORA = 3600_000, REPETIDA_MS = 3 * 60_000;
export const FRENO = { tope_hora: 20, tope_dia: 80 };
export const ORDEN_MAX = 3400;

export const freno = (ctx) => leerAjuste(ctx, "mando", FRENO);
export async function guardarFreno(ctx, d) {
  const v = { tope_hora: Number(d.tope_hora), tope_dia: Number(d.tope_dia) };
  if (!Number.isInteger(v.tope_hora) || v.tope_hora < 0 || v.tope_hora > 100) throw new Rechazo(400, "El tope por hora va de 0 a 100 (Claude no admite más de 100 por cuenta).");
  if (!Number.isInteger(v.tope_dia) || v.tope_dia < 0 || v.tope_dia > 1000) throw new Rechazo(400, "El tope por día va de 0 a 1000.");
  await guardarAjuste(ctx, "mando", v);
  return v;
}
/** "" = caben n disparos más. Es lo que corta un bucle de Claudes mandándose trabajo. */
async function frenado(ctx, n = 1) {
  const f = await freno(ctx);
  const [h, d] = await Promise.all([disparosDesde(ctx, ctx.ahora - HORA), disparosDesde(ctx, ctx.ahora - 24 * HORA)]);
  if (h + n > f.tope_hora) return `Con esto se pasaría del tope de ${f.tope_hora} hilos por hora (van ${h}).`;
  if (d + n > f.tope_dia) return `Con esto se pasaría del tope de ${f.tope_dia} hilos por día (van ${d}).`;
  return "";
}
const titulo = (t) => { const l = t.replace(/\s+/g, " ").trim(); return l.length > 90 ? `${l.slice(0, 89)}…` : l; };

/** Una orden nueva. Devuelve los pedidos con su enlace, o con el motivo si alguno no salió. */
export async function mandar(ctx, { texto, cliente = "", agente = "", espera_el_si = false, despues_de = "", marca = "", solo_plan = false, ahora = false, regla = "mando" }) {
  const orden = String(texto || "").trim();
  if (!orden) throw new Rechazo(400, "Falta la instrucción.");
  if (orden.length > ORDEN_MAX) throw new Rechazo(400, `A la instrucción le sobran ${orden.length - ORDEN_MAX} letras (máximo ${ORDEN_MAX}).`);
  if (!(await reglaDespierta(ctx, regla))) throw new Rechazo(409, `${regla === "chat" ? "Mandar tareas desde el chat" : "El mando"} está apagado en Ajustes → Despertar.`);
  if (despues_de) await T.ver(ctx, despues_de);
  if (solo_plan) return { plan: true, ...(await repartir(ctx, { texto: orden, cliente, agente })) };

  const cual = id("or"), sello = await huella(marca ? `m|${marca}` : `t|${ctx.quien}|${orden}|${cliente}|${agente}|${despues_de}`);
  const desde = ctx.ahora - (marca ? 24 * HORA : REPETIDA_MS);
  const entro = await ctx.db
    .prepare("INSERT INTO ordenes (id, espacio_id, quien, texto, marca, creado) SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM ordenes WHERE espacio_id = ? AND marca = ? AND creado > ?)")
    .bind(cual, ctx.espacio, ctx.quien, orden, sello, ctx.ahora, ctx.espacio, sello, desde).run();
  if (!entro.meta.changes) {
    const o = await ctx.db.prepare("SELECT id FROM ordenes WHERE espacio_id = ? AND marca = ? ORDER BY creado DESC LIMIT 1").bind(ctx.espacio, sello).first();
    return { repetida: true, pedidos: await deOrden(ctx, o.id), omitidos: [] };
  }
  const hechos = [];
  let r;
  try {
    r = await repartir(ctx, { texto: orden, cliente, agente });
    const alto = await frenado(ctx, r.pasos.filter((p) => p.tras === null && (ahora || p.agente.modo !== "ronda")).length);
    if (alto && !despues_de) throw new Rechazo(429, `${alto} No se abrió ninguno. Espera, o sube el tope en Ajustes → Despertar.`);
    for (const p of r.pasos) {
      const previa = p.tras === null ? despues_de || null : hechos[p.tras].id;
      hechos.push(await crearPedido(ctx, { ...p, texto: p.parte && r.pasos.length > 1 ? `${p.parte}\n\nLa orden completa: ${orden}` : orden, necesita_ok: espera_el_si, orden_id: cual, despues_de: previa, ahora }));
    }
  } catch (e) {
    if (!hechos.length) await ctx.db.prepare("DELETE FROM ordenes WHERE id = ?").bind(cual).run(); // corregida, se puede repetir ya
    throw e;
  }
  await ctx.db.prepare("UPDATE ordenes SET reparto = ? WHERE id = ?").bind(r.por, cual).run();
  await anotar(ctx, "mando", `Mandó «${titulo(orden)}»: ${r.pasos.map((p) => `${p.agente.nombre}${p.cliente ? ` · ${p.cliente.nombre}` : ""}`).join("; ")}`, cual);
  await Promise.all(hechos.filter((t) => t.estado === "cola" && t.disparo === "pendiente").map((t) => lanzar(ctx, t.id)));
  return { pedidos: await deOrden(ctx, cual), omitidos: r.omitidos, por: r.por, orden_id: cual };
}
export const deOrden = async (ctx, orden) => T.listar(ctx, { orden });

export async function crearPedido(ctx, { agente, cliente, texto, necesita_ok = false, orden_id = null, despues_de = null, delego = null, ahora = false }) {
  return T.crear(ctx, { titulo: titulo(texto), texto, agente_id: agente.id, cliente_id: cliente?.id || null, necesita_ok },
    { por: ctx.quien, estado: despues_de ? "espera_previa" : "cola", mas: { disparo: agente.modo === "ronda" && !ahora ? "ronda" : "pendiente", orden_id, despues_de, delego_id: delego?.id || null } });
}
/** Qué tarea programada abre el hilo: la del agente; si no tiene, la del cliente. La orden general, siempre la del cliente. */
async function destinoDe(ctx, agente, cliente) {
  const orden = agente.id === REPARTIDOR ? [cliente, agente] : [agente, cliente];
  for (const d of orden) if (d && (await tieneDespertador(ctx, d.id))) return d;
  return null;
}
/** Abre el hilo de UNA tarea pendiente. Se aparta antes de llamar: de dos a la vez, llama una. */
export async function lanzar(ctx, tareaId) {
  const t = await T.ver(ctx, tareaId);
  const agente = await agentes.ver(ctx, t.agente_id);
  const cliente = t.cliente_id ? await clientes.ver(ctx, t.cliente_id).catch(() => null) : null;
  const no = async (porque) => { await T.sinDisparo(ctx, t.id, porque); return { salio: false, porque }; };
  if (!(await trabaja(ctx, agente))) return no(`${agente.nombre} o su grupo están apagados.`);
  const destino = await destinoDe(ctx, agente, cliente);
  if (!destino) return no(`${[cliente, agente].filter((d) => d && d.id !== REPARTIDOR).map((d) => d.nombre).join(" y ") || agente.nombre}: sin su enlace y su llave de disparo. Ponlos en Ajustes → Despertar y pulsa «Hazlo ahora» en Tareas.`);
  const alto = await frenado(ctx);
  if (alto) return { salio: false, porque: `${alto} Saldrá solo cuando baje.` };
  const clave = await T.apartarParaHilo(ctx, t.id);
  if (!clave) return { salio: false, otra: true, porque: "Ya la estaba lanzando otra petición." };
  const notas = await leer(ctx, { tarea_id: t.id, tope: 12 });
  await nuevasDelDueno(ctx, t.id); // van dentro del disparo: ya no son nuevas para ese hilo
  const previa = t.despues_de ? (await T.ver(ctx, t.despues_de).catch(() => null))?.resultado : null;
  const quien = t.por.startsWith("mando:") ? `el dueño, por «${t.por.slice(6)}»` : t.por === "rutina" ? "una automatización que puso el dueño" : "el dueño";
  const texto = textoDelPedido({ tarea: notas.some((n) => n.de === "hilo") && t.resultado.length <= 2900 ? { ...t, resultado: "" } : t, agente, cliente, clave, quien, destino: destino.id, notas, previa });
  const r = await dispararPedido(ctx, destino, texto, `Pedido${cliente ? ` · ${cliente.nombre}` : ""}: ${t.titulo}`);
  await T.trasDisparo(ctx, t.id, r);
  return { salio: r.desperto, porque: r.porque, enlace: r.enlace, duda: r.duda };
}
/** Una tarea que ya está en la cola abre su hilo. null = se queda en la cola: va por rondas, o no hay quien lo abra. */
export async function arrancar(ctx, t, { ya = false } = {}) {
  if (!["cola", "programada"].includes(t.estado) || t.disparo === "pendiente") return null;
  const agente = await agentes.ver(ctx, t.agente_id);
  if ((!ya && agente.modo === "ronda") || !(await reglaDespierta(ctx, ya ? "ahora" : "mando"))) return null;
  if (!(await destinoDe(ctx, agente, t.cliente_id ? { id: t.cliente_id } : null))) return null;
  await T.pasar(ctx, t.id, t.estado, [t.estado], { disparo: "pendiente" });
  if (t.estado === "programada") return null; // el reloj la lanza cuando llegue su fecha
  const r = await lanzar(ctx, t.id);
  return { desperto: r.salio, porque: r.porque, enlace: r.enlace };
}
/** El hilo devuelve su trabajo. Solo con la clave que viajó en su disparo. */
export async function entregar(ctx, { pedido_id, clave, como, resultado }) {
  const t = await T.conClave(ctx, pedido_id, clave);
  if (como === "hecho") {
    const nuevas = await nuevasDelDueno(ctx, t.id);
    if (nuevas.length) return { falta: nuevas };
  }
  const espera = como === "hecho" && t.necesita_ok && !t.aprobada;
  const estado = { hecho: espera ? "espera_ok" : "hecha", pregunta: "pregunta", no_pude: "fallida" }[como];
  const f = await T.entregarConClave(ctx, t.id, clave, estado, como === "no_pude" ? { error: resultado } : { resultado, error: "" });
  if (espera) await Ap.pedir(ctx, f, resultado);
  await decir(ctx, { texto: resultado.length > 2900 ? `${resultado.slice(0, 2900)}… (entero, en el resultado del pedido)` : resultado, de: "hilo", nombre: "El hilo", tarea_id: t.id });
  await anotar(ctx, "mando", `${{ hecho: "Entregó", pregunta: "Pregunta en", no_pude: "No pudo con" }[como]} «${t.titulo}»`, t.id);
  return { tarea: f, espera };
}
/** Seguir hablando de un pedido. Claude no deja escribir en un hilo ajeno: si ya terminó, se abre otro con lo hablado. */
export async function seguir(ctx, { pedido_id, mensaje, nuevo_hilo = false, nombre = "Dueño" }) {
  const t = await T.ver(ctx, pedido_id);
  const vivo = t.estado === "curso" && !nuevo_hilo;
  const espera = ["espera_previa", "programada", "idea"].includes(t.estado);
  if (!vivo && !espera && !(await reglaDespierta(ctx, "mando"))) throw new Rechazo(409, "El mando está apagado en Ajustes → Despertar.");
  await decir(ctx, { texto: mensaje, de: "dueno", nombre, tarea_id: t.id });
  if (vivo) return { anotado: true, nota: "Su hilo sigue trabajando. Lo leerá al consultar el pedido o, como tarde, antes de poder entregarlo." };
  if (espera) return { anotado: true, nota: "Todavía no arranca. Lo leerá al empezar." };
  await Ap.reemplazar(ctx, t.id);
  const ronda = !nuevo_hilo && (await agentes.ver(ctx, t.agente_id)).modo === "ronda";
  await T.pasar(ctx, t.id, "cola", ["pregunta", "hecha", "fallida", "cancelada", "cola", "espera_ok", "curso"], { disparo: ronda ? "ronda" : "pendiente", disparo_detalle: "", enlace: "", error: "", terminada: null, empezada: null, aprobada: 0 });
  await anotar(ctx, "mando", `Siguió «${t.titulo}»`, t.id);
  if (ronda) return { anotado: true, nota: "Trabaja por rondas: lo tomará en la próxima. Para que lo haga ya, pide un hilo nuevo." };
  return { ...(await lanzar(ctx, t.id)), anotado: true };
}
/** El reloj: lanza lo pendiente (tareas programadas, el paso siguiente, lo aprobado). Pocas por vuelta. */
export async function reloj(db, ahora, base) {
  const { results } = await db.prepare("SELECT id, espacio_id FROM tareas WHERE disparo = 'pendiente' AND estado = 'cola' ORDER BY creada LIMIT 3").all();
  let n = 0;
  for (const f of results) if ((await lanzar({ ...base, espacio: f.espacio_id, quien: "reloj" }, f.id)).salio) n++;
  return n;
}
