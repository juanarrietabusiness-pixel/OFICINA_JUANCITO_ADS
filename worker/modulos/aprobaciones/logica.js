// Aprobaciones: el borrador que un agente deja para que tú digas sí, no o después.
import { id } from "../../nucleo/ids.js";
import { noEncontrado, Rechazo } from "../../nucleo/respuesta.js";

const RIESGOS = ["bajo", "medio", "alto"];

export async function pedir(ctx, tarea, borrador, riesgo = "bajo") {
  const nueva = id("ap");
  await ctx.db
    .prepare("INSERT INTO aprobaciones (id, espacio_id, tarea_id, agente_id, titulo, borrador, riesgo, creada) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(nueva, ctx.espacio, tarea.id, tarea.agente_id, tarea.titulo, borrador, RIESGOS.includes(riesgo) ? riesgo : "bajo", ctx.ahora).run();
  return nueva;
}
export async function listar(ctx, { todas = false } = {}) {
  const { results } = await ctx.db
    .prepare(`SELECT * FROM aprobaciones WHERE espacio_id = ? ${todas ? "" : "AND estado IN ('pendiente','despues')"} ORDER BY CASE estado WHEN 'pendiente' THEN 0 ELSE 1 END, creada DESC LIMIT 100`)
    .bind(ctx.espacio).all();
  return results;
}
export async function pendientes(ctx) {
  const f = await ctx.db.prepare("SELECT COUNT(*) AS n FROM aprobaciones WHERE espacio_id = ? AND estado = 'pendiente'").bind(ctx.espacio).first();
  return f.n;
}
/** El dueño pidió cambios en vez de decidir: ese borrador ya no se decide, llegará otro. */
export async function reemplazar(ctx, tareaId) {
  await ctx.db.prepare("UPDATE aprobaciones SET estado = 'reemplazada', decidida = ? WHERE espacio_id = ? AND tarea_id = ? AND estado IN ('pendiente','despues')").bind(ctx.ahora, ctx.espacio, tareaId).run();
}
/** Apunta la decisión, una sola vez. Devuelve la aprobación ya decidida. */
export async function decidir(ctx, cual, decision, nota = "") {
  if (!["si", "no", "despues"].includes(decision)) throw new Rechazo(400, "La decisión es sí, no o después.");
  if (nota.length > 1000) throw new Rechazo(400, "La nota es demasiado larga (máximo 1000 letras).");
  const r = await ctx.db
    .prepare("UPDATE aprobaciones SET estado = ?, nota = ?, decidida = ? WHERE id = ? AND espacio_id = ? AND estado IN ('pendiente','despues')")
    .bind(decision, nota, decision === "despues" ? null : ctx.ahora, cual, ctx.espacio).run();
  const a = await ctx.db.prepare("SELECT * FROM aprobaciones WHERE id = ? AND espacio_id = ?").bind(cual, ctx.espacio).first();
  if (!a) throw noEncontrado("Esa aprobación");
  if (!r.meta.changes) throw new Rechazo(409, "Eso ya estaba decidido.");
  return a;
}
