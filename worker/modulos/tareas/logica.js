// Tareas. Estados: idea · programada · espera_previa · cola · curso · pregunta · espera_ok · hecha · fallida · cancelada.
// Las que abren su propio hilo (módulo mando) llevan además «disparo»: pendiente · enviando · abierto · duda · no_salio.
// «ronda» es la que espera a que la ronda de su agente la tome.
// Todo cambio de estado va con condición (UPDATE … WHERE lo que se leyó) y se mira si entró.
import { CAMPOS } from "../../../compartido/campos.js";
import { crearCrud } from "../../nucleo/crud.js";
import { huella, id, secreto } from "../../nucleo/ids.js";
import { noEncontrado, Rechazo } from "../../nucleo/respuesta.js";

export const tareas = crearCrud({ tabla: "tareas", prefijo: "ta", campos: CAMPOS.tareas, nombre: "Esa tarea", orden: "creada DESC", tope: 300 });
export const nuevoId = () => id("ta");
export const RESERVA_MS = 4 * 3600_000;
const HILO_MS = 24 * 3600_000, CORTADO_MS = 2 * 60_000;
const ABIERTAS = "('idea','programada','espera_previa','cola','curso','pregunta','espera_ok')";
const ORDEN_TURNO = "aprobada DESC, CASE prioridad WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, COALESCE(limite, 9e15), creada";

export async function crear(ctx, datos, { por = "dueno", rutina_id = null, estado, mas = {} } = {}) {
  const para = datos.para ? Number(datos.para) : null;
  return tareas.crear(ctx, datos, {
    estado: estado || (para && para > ctx.ahora ? "programada" : "cola"),
    por, rutina_id, creada: ctx.ahora, ...mas,
  });
}
export async function listar(ctx, { estado, agente, orden, conDisparo, tope = 200 } = {}) {
  const cond = [], args = [];
  if (estado === "abiertas") cond.push(`estado IN ${ABIERTAS}`);
  else if (estado) { cond.push("estado = ?"); args.push(estado); }
  if (agente) { cond.push("agente_id = ?"); args.push(agente); }
  if (orden) { cond.push("orden_id = ?"); args.push(orden); }
  if (conDisparo) cond.push("(disparo <> '' OR orden_id IS NOT NULL)");
  const { results } = await ctx.db
    .prepare(`SELECT * FROM tareas WHERE espacio_id = ? ${cond.map((c) => "AND " + c).join(" ")} ORDER BY creada DESC LIMIT ?`)
    .bind(ctx.espacio, ...args, Math.min(tope, 300)).all();
  return results.map(vista);
}
/** Los pedidos de varias órdenes, con el nombre de quien los hace. Para el chat. */
export async function deOrdenes(ctx, ordenes) {
  if (!ordenes.length) return [];
  const { results } = await ctx.db.prepare(`SELECT t.*, a.nombre AS agente FROM tareas t LEFT JOIN agentes a ON a.id = t.agente_id WHERE t.espacio_id = ? AND t.orden_id IN (${ordenes.map(() => "?").join(",")}) ORDER BY t.creada, t.rowid LIMIT 300`).bind(ctx.espacio, ...ordenes).all();
  return results.map(vista);
}
/** Lo que sale por la API: nunca la huella de la reserva. */
export function vista(f) {
  const { reserva_huella, ...o } = f;
  return { ...o, necesita_ok: !!f.necesita_ok, aprobada: !!f.aprobada, reservada: !!reserva_huella };
}
export async function abiertasDe(ctx, agenteId) {
  const f = await ctx.db.prepare(`SELECT COUNT(*) AS n FROM tareas WHERE espacio_id = ? AND agente_id = ? AND estado IN ${ABIERTAS}`).bind(ctx.espacio, agenteId).first();
  return f.n;
}
/** ¿Hay una sesión de ese agente trabajando ahora mismo? (No se despierta otra encima.) */
export async function reservaViva(ctx, agenteId) {
  return !!(await ctx.db
    .prepare("SELECT 1 FROM tareas WHERE espacio_id = ? AND agente_id = ? AND estado = 'curso' AND disparo = '' AND reserva_hasta > ? LIMIT 1")
    .bind(ctx.espacio, agenteId, ctx.ahora).first());
}
/** Lo que le toca a un agente en esta visita: primero lo que ya aprobaste, luego por prioridad y fecha límite. */
export async function turno(ctx, agenteId, tope = 5) {
  const { results } = await ctx.db
    .prepare(`SELECT * FROM tareas WHERE espacio_id = ? AND agente_id = ? AND estado = 'cola' AND disparo <> 'pendiente' AND (para IS NULL OR para <= ?) ORDER BY ${ORDEN_TURNO} LIMIT ?`)
    .bind(ctx.espacio, agenteId, ctx.ahora, tope).all();
  return results.map(vista);
}
/** Tomar una tarea: queda reservada con una clave que solo tiene esa sesión. */
export async function tomar(ctx, agenteId, tareaId) {
  const clave = secreto("res", 24);
  const r = await ctx.db
    .prepare("UPDATE tareas SET estado = 'curso', disparo = '', empezada = ?, reserva_huella = ?, reserva_hasta = ?, version = version + 1, actualizado = ? WHERE id = ? AND espacio_id = ? AND agente_id = ? AND estado = 'cola'")
    .bind(ctx.ahora, await huella(clave), ctx.ahora + RESERVA_MS, ctx.ahora, tareaId, ctx.espacio, agenteId).run();
  if (!r.meta.changes) throw new Rechazo(409, "Esa tarea ya no está en tu cola: otra sesión la tomó, se canceló o no es tuya. Llama a mi_turno otra vez.");
  return { clave, tarea: vista(await fila(ctx, tareaId)) };
}
async function fila(ctx, id) {
  const f = await ctx.db.prepare("SELECT * FROM tareas WHERE id = ? AND espacio_id = ?").bind(id, ctx.espacio).first();
  if (!f) throw noEncontrado("Esa tarea");
  return f;
}
export const ver = async (ctx, id) => vista(await fila(ctx, id));

/** Sale de «en curso» hacia otro estado, solo si quien lo pide tiene la clave de la reserva. */
async function cerrar(ctx, agenteId, tareaId, clave, estado, campos) {
  const ks = Object.keys(campos);
  const r = await ctx.db
    .prepare(`UPDATE tareas SET estado = ?, ${ks.map((k) => `${k} = ?`).join(", ")}, reserva_huella = NULL, reserva_hasta = NULL, version = version + 1, actualizado = ? WHERE id = ? AND espacio_id = ? AND agente_id = ? AND estado = 'curso' AND reserva_huella = ?`)
    .bind(estado, ...ks.map((k) => campos[k]), ctx.ahora, tareaId, ctx.espacio, agenteId, await huella(String(clave || ""))).run();
  if (!r.meta.changes) throw new Rechazo(409, "No pude cerrar esa tarea: la clave no es la de quien la tomó, o la reserva venció y volvió a la cola. Llama a mi_turno otra vez.");
  return ver(ctx, tareaId);
}
export const terminar = (ctx, ag, id, clave, resultado) => cerrar(ctx, ag, id, clave, "hecha", { resultado, terminada: ctx.ahora });
export const aEsperaOk = (ctx, ag, id, clave, resultado) => cerrar(ctx, ag, id, clave, "espera_ok", { resultado });
export const fallar = (ctx, ag, id, clave, error) => cerrar(ctx, ag, id, clave, "fallida", { error, terminada: ctx.ahora });
export const soltar = (ctx, ag, id, clave) => cerrar(ctx, ag, id, clave, "cola", { empezada: null });

/** Aparta una tarea para el hilo que se va a abrir (o para la ronda que ya está abierta) y devuelve su clave. null = otro la apartó antes. */
export async function apartarParaHilo(ctx, tareaId, { ronda = false } = {}) {
  const clave = secreto("res", 24);
  const r = await ctx.db
    .prepare(`UPDATE tareas SET estado = 'curso', disparo = ?, disparo_detalle = '', enlace = '', empezada = ?, reserva_huella = ?, reserva_hasta = ?, version = version + 1, actualizado = ? WHERE id = ? AND espacio_id = ? AND estado = 'cola' AND disparo ${ronda ? "<>" : "="} 'pendiente'`)
    .bind(ronda ? "abierto" : "enviando", ctx.ahora, await huella(clave), ctx.ahora + HILO_MS, ctx.ahora, tareaId, ctx.espacio).run();
  return r.meta.changes ? clave : null;
}
/** Qué pasó con el disparo. Solo si seguro no salió vuelve a la cola; el hilo pudo entregar antes de que esto se apunte. */
export async function trasDisparo(ctx, tareaId, { desperto, duda, porque, enlace }) {
  const q = desperto || duda
    ? ctx.db.prepare("UPDATE tareas SET disparo = ?, disparo_detalle = ?, enlace = ? WHERE id = ? AND espacio_id = ? AND disparo = 'enviando'").bind(desperto ? "abierto" : "duda", porque, enlace, tareaId, ctx.espacio)
    : ctx.db.prepare("UPDATE tareas SET estado = 'cola', disparo = 'no_salio', disparo_detalle = ?, empezada = NULL, reserva_huella = NULL, reserva_hasta = NULL, version = version + 1 WHERE id = ? AND espacio_id = ? AND disparo = 'enviando' AND estado = 'curso'").bind(porque, tareaId, ctx.espacio);
  await q.run();
}
/** No abrirá hilo: se queda en la cola de su agente, con el motivo. */
export async function sinDisparo(ctx, tareaId, porque) {
  await ctx.db.prepare("UPDATE tareas SET disparo = ?, disparo_detalle = ? WHERE id = ? AND espacio_id = ? AND estado = 'cola' AND disparo = 'pendiente'").bind(porque ? "no_salio" : "", porque, tareaId, ctx.espacio).run();
}
const CLAVE_NO = "La clave no es la de este pedido, o ya no vale: se entregó, se canceló o se abrió otro hilo para seguirlo. No sigas trabajándolo.";
/** La tarea, solo para quien trae la clave que viajó en su disparo. */
export async function conClave(ctx, tareaId, clave) {
  const f = await ctx.db.prepare("SELECT * FROM tareas WHERE id = ? AND espacio_id = ? AND disparo <> '' AND reserva_huella = ?").bind(tareaId, ctx.espacio, await huella(String(clave || ""))).first();
  if (!f) throw new Rechazo(409, CLAVE_NO);
  return vista(f);
}
/** Entrega un hilo. Tras una pregunta o un fallo conserva la clave: el dueño puede contestarle en el propio hilo. */
export async function entregarConClave(ctx, tareaId, clave, estado, campos) {
  const ks = Object.keys(campos), cierra = estado === "hecha" || estado === "espera_ok";
  const r = await ctx.db
    .prepare(`UPDATE tareas SET estado = ?, ${ks.map((k) => `${k} = ?`).join(", ")}, terminada = ?, reserva_hasta = NULL${cierra ? ", reserva_huella = NULL" : ""}, version = version + 1, actualizado = ? WHERE id = ? AND espacio_id = ? AND reserva_huella = ? AND estado IN ('curso','pregunta','fallida')`)
    .bind(estado, ...ks.map((k) => campos[k]), ["hecha", "fallida"].includes(estado) ? ctx.ahora : null, ctx.ahora, tareaId, ctx.espacio, await huella(String(clave || ""))).run();
  if (!r.meta.changes) throw new Rechazo(409, CLAVE_NO);
  return ver(ctx, tareaId);
}

/** Cambios que hace el dueño desde el panel. `de` son los estados desde los que vale. */
export async function pasar(ctx, tareaId, a, de, campos = {}) {
  const ks = Object.keys(campos);
  const r = await ctx.db
    .prepare(`UPDATE tareas SET estado = ?${ks.map((k) => `, ${k} = ?`).join("")}, reserva_huella = NULL, reserva_hasta = NULL, version = version + 1, actualizado = ? WHERE id = ? AND espacio_id = ? AND estado IN (${de.map(() => "?").join(",")})`)
    .bind(a, ...ks.map((k) => campos[k]), ctx.ahora, tareaId, ctx.espacio, ...de).run();
  if (!r.meta.changes) { await fila(ctx, tareaId); throw new Rechazo(409, "Esa tarea ya cambió de estado. Vuelve a mirarla."); }
  return ver(ctx, tareaId);
}
/** El reloj: lo programado que ya llegó pasa a la cola, y una reserva vencida devuelve su tarea a la cola. */
export async function reloj(db, ahora) {
  const hay = await db.prepare("SELECT 1 FROM tareas WHERE (estado = 'programada' AND para <= ?) OR (estado = 'curso' AND (reserva_hasta <= ? OR (disparo = 'enviando' AND empezada <= ?))) OR (estado = 'espera_previa' AND despues_de IN (SELECT id FROM tareas WHERE estado = 'hecha')) LIMIT 1").bind(ahora, ahora, ahora - CORTADO_MS).first();
  if (!hay) return 0; // no se escribe en vano
  const r = await db.batch([
    db.prepare("UPDATE tareas SET estado = 'cola', version = version + 1, actualizado = ? WHERE estado = 'programada' AND para <= ?").bind(ahora, ahora),
    db.prepare("UPDATE tareas SET estado = 'cola', empezada = NULL, reserva_huella = NULL, reserva_hasta = NULL, version = version + 1, actualizado = ? WHERE estado = 'curso' AND disparo = '' AND reserva_hasta <= ?").bind(ahora, ahora),
    // Un hilo que no entregó no se repite solo: queda a la vista. Conserva su clave, por si entrega tarde.
    db.prepare("UPDATE tareas SET estado = 'fallida', error = 'El hilo no entregó en 24 horas. Ábrelo para ver dónde quedó.', terminada = ?, reserva_hasta = NULL, version = version + 1, actualizado = ? WHERE estado = 'curso' AND disparo <> '' AND reserva_hasta <= ?").bind(ahora, ahora, ahora),
    db.prepare("UPDATE tareas SET disparo = 'duda', disparo_detalle = 'El disparo se cortó a medias: mira en Claude si el hilo se abrió.' WHERE disparo = 'enviando' AND empezada <= ?").bind(ahora - CORTADO_MS),
    // El paso siguiente de una orden arranca cuando el anterior quedó hecho.
    db.prepare("UPDATE tareas SET estado = 'cola', version = version + 1, actualizado = ? WHERE estado = 'espera_previa' AND despues_de IN (SELECT id FROM tareas WHERE estado = 'hecha')").bind(ahora),
  ]);
  return r.reduce((n, x) => n + (x.meta.changes || 0), 0);
}
/** Un resumen en palabras del estado de la oficina, para el supervisor. Solo cuentas y títulos. */
export async function resumen(ctx) {
  const { results } = await ctx.db
    .prepare("SELECT t.estado, t.titulo, t.error, t.creada, t.terminada, a.nombre AS agente FROM tareas t JOIN agentes a ON a.id = t.agente_id WHERE t.espacio_id = ? AND (t.estado IN ('cola','curso','pregunta','espera_ok','fallida','programada') OR t.terminada > ?) ORDER BY t.creada DESC LIMIT 80")
    .bind(ctx.espacio, ctx.ahora - 24 * 3600_000).all();
  return results;
}
