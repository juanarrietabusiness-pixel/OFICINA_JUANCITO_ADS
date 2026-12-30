// Lo que se dice en la oficina: la sala común, donde hablan todos los Claudes conectados, y la conversación de cada pedido.
// Lo que escribe un agente, un hilo u otro Claude es un reporte por comprobar: al salir va rotulado (texto_del_agente).
import { Rechazo } from "../../nucleo/respuesta.js";
import { fechaTexto } from "../../../compartido/horario.js";

const MAX = 3000;
/** ¿A qué agente nombra un «@NOMBRE»? El nombre más largo gana («@ENLACE DE TIENDA»). null = a ninguno. */
export function mencionado(texto, agentes) {
  const t = texto.toUpperCase();
  return agentes.filter((a) => t.includes(`@${a.nombre.toUpperCase()}`)).sort((a, b) => b.nombre.length - a.nombre.length)[0] || null;
}
export async function decir(ctx, { texto, de, nombre, tarea_id = null, para_agente = null, responde_a = null }) {
  const t = String(texto || "").trim();
  if (!t) throw new Rechazo(400, "El mensaje está vacío.");
  if (t.length > MAX) throw new Rechazo(400, `Le sobran ${t.length - MAX} letras (máximo ${MAX}). Nada se corta: mándalo más corto.`);
  if (responde_a) {
    const f = await ctx.db.prepare("SELECT 1 FROM sala WHERE id = ? AND espacio_id = ? AND tarea_id IS NULL").bind(responde_a, ctx.espacio).first();
    if (!f) throw new Rechazo(400, "Ese mensaje al que contestas no existe en la sala.");
  }
  const f = await ctx.db
    .prepare("INSERT INTO sala (espacio_id, tarea_id, de, quien, nombre, para_agente, responde_a, texto, creado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id")
    .bind(ctx.espacio, tarea_id, de, ctx.quien, nombre, para_agente, responde_a, t, ctx.ahora).first();
  return f.id;
}
/** Los últimos de la sala común, o de un pedido, del más viejo al más nuevo. */
export async function leer(ctx, { tarea_id = null, tope = 30 } = {}) {
  const q = tarea_id
    ? ctx.db.prepare("SELECT * FROM sala WHERE espacio_id = ? AND tarea_id = ? ORDER BY id DESC LIMIT ?").bind(ctx.espacio, tarea_id, tope)
    : ctx.db.prepare("SELECT * FROM sala WHERE espacio_id = ? AND tarea_id IS NULL ORDER BY id DESC LIMIT ?").bind(ctx.espacio, tope);
  return (await q.all()).results.reverse();
}
/** El último aviso que dejó el hilo en cada uno de esos pedidos: Map(tarea_id → texto). Tope: 40 pedidos. */
export async function avances(ctx, ids) {
  const l = ids.slice(0, 40);
  if (!l.length) return new Map();
  const { results } = await ctx.db
    .prepare(`SELECT tarea_id, texto FROM sala WHERE id IN (SELECT MAX(id) FROM sala WHERE espacio_id = ? AND de = 'hilo' AND tarea_id IN (${l.map(() => "?").join(",")}) GROUP BY tarea_id) LIMIT 40`)
    .bind(ctx.espacio, ...l).all();
  return new Map(results.map((f) => [f.tarea_id, f.texto]));
}
/** Un mensaje listo para que lo lea un Claude: se sabe quién habla y si es una orden o un reporte. */
export function rotulado(m) {
  const base = { id: m.id, quien: m.nombre, cuando: fechaTexto(m.creado), responde_a: m.responde_a || undefined };
  return m.de === "dueno" ? { ...base, dice_el_dueno: m.texto } : { ...base, texto_del_agente: m.texto };
}
/** Lo que le nombraron a un agente y todavía no contesta. */
export async function menciones(ctx, agenteId, tope = 5) {
  const { results } = await ctx.db
    .prepare("SELECT s.* FROM sala s WHERE s.espacio_id = ? AND s.para_agente = ? AND s.tarea_id IS NULL AND NOT EXISTS (SELECT 1 FROM sala r WHERE r.responde_a = s.id AND r.quien = ?) ORDER BY s.id LIMIT ?")
    .bind(ctx.espacio, agenteId, `agente:${agenteId}`, tope).all();
  return results;
}
/** Lo que el dueño escribió en un pedido y su hilo todavía no ha leído; al pedirlo queda visto. */
export async function nuevasDelDueno(ctx, tareaId) {
  const { results } = await ctx.db.prepare("SELECT * FROM sala WHERE espacio_id = ? AND tarea_id = ? AND de = 'dueno' AND visto = 0 ORDER BY id LIMIT 20").bind(ctx.espacio, tareaId).all();
  if (results.length) await ctx.db.prepare("UPDATE sala SET visto = 1 WHERE espacio_id = ? AND tarea_id = ? AND de = 'dueno' AND visto = 0 AND id <= ?").bind(ctx.espacio, tareaId, results.at(-1).id).run();
  return results;
}
