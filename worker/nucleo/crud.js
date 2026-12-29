// Crear, cambiar, borrar y listar una tabla con dueño (espacio). Todo cambio va con su versión como condición:
// dos que llegan a la vez no se pisan. Toda lista lleva tope.
import { id } from "./ids.js";
import { limpiar, vestir } from "./validar.js";
import { cambio, noEncontrado, Rechazo } from "./respuesta.js";

export function crearCrud({ tabla, prefijo, campos, nombre = "Eso", tope = 500, orden = "orden, nombre" }) {
  const cols = Object.keys(campos);
  const guardar = (k, v) => (campos[k].tipo === "cuando" ? JSON.stringify(v) : v);

  async function listar(ctx, donde = "", args = []) {
    const { results } = await ctx.db
      .prepare(`SELECT * FROM ${tabla} WHERE espacio_id = ? ${donde} ORDER BY ${orden} LIMIT ${tope}`)
      .bind(ctx.espacio, ...args).all();
    return results.map((f) => vestir(campos, f));
  }
  async function ver(ctx, cual) {
    const f = await ctx.db.prepare(`SELECT * FROM ${tabla} WHERE id = ? AND espacio_id = ?`).bind(cual, ctx.espacio).first();
    if (!f) throw noEncontrado(nombre);
    return vestir(campos, f);
  }
  async function crear(ctx, datos, extra = {}) {
    const d = { ...limpiar(campos, datos), ...extra };
    const nuevo = id(prefijo);
    const ks = Object.keys(d);
    await ctx.db
      .prepare(`INSERT INTO ${tabla} (id, espacio_id, ${ks.join(", ")}, version, actualizado) VALUES (?, ?, ${ks.map(() => "?").join(", ")}, 1, ?)`)
      .bind(nuevo, ctx.espacio, ...ks.map((k) => (k in campos ? guardar(k, d[k]) : d[k])), ctx.ahora).run();
    return ver(ctx, nuevo);
  }
  async function cambiar(ctx, cual, datos, extra = {}) {
    const version = Number(datos.version);
    if (!Number.isInteger(version)) throw new Rechazo(400, "Falta la versión de lo que estás cambiando.");
    const d = { ...limpiar(campos, datos, { parcial: true }), ...extra };
    const ks = Object.keys(d);
    if (!ks.length) return ver(ctx, cual);
    const r = await ctx.db
      .prepare(`UPDATE ${tabla} SET ${ks.map((k) => `${k} = ?`).join(", ")}, version = version + 1, actualizado = ? WHERE id = ? AND espacio_id = ? AND version = ?`)
      .bind(...ks.map((k) => (k in campos ? guardar(k, d[k]) : d[k])), ctx.ahora, cual, ctx.espacio, version).run();
    if (!r.meta.changes) { await ver(ctx, cual); throw cambio(); }
    return ver(ctx, cual);
  }
  async function borrar(ctx, cual) {
    const r = await ctx.db.prepare(`DELETE FROM ${tabla} WHERE id = ? AND espacio_id = ?`).bind(cual, ctx.espacio).run();
    if (!r.meta.changes) throw noEncontrado(nombre);
    return { ok: true };
  }
  async function existe(ctx, cual) {
    return !!(await ctx.db.prepare(`SELECT 1 FROM ${tabla} WHERE id = ? AND espacio_id = ?`).bind(cual, ctx.espacio).first());
  }
  return { listar, ver, crear, cambiar, borrar, existe, cols, campos, tabla };
}
