// Las llaves con que un Claude entra por MCP. Se enseñan UNA vez; se guarda solo su huella.
import { huella, id, secreto } from "../../nucleo/ids.js";
import { noEncontrado, Rechazo } from "../../nucleo/respuesta.js";

// dueno: todo · mando: ordena y mira (Duet y otros Claudes) · trabajo: solo entrega el pedido cuya clave trae
const OFICIOS = ["dueno", "mando", "trabajo"];
const DURA_MS = 365 * 24 * 3600_000;

export async function crear(ctx, { agente_id = null, nombre, oficio = "dueno" }) {
  if (!agente_id && !OFICIOS.includes(oficio)) throw new Rechazo(400, `Ese tipo de llave no existe. Los que hay: ${OFICIOS.join(", ")}.`);
  const n = String(nombre || "").trim().slice(0, 60);
  if (!n) throw new Rechazo(400, "Ponle un nombre a la llave, para reconocerla después.");
  const llave = secreto("ofi", 40);
  const nueva = id("ll");
  await ctx.db
    .prepare("INSERT INTO llaves (id, espacio_id, agente_id, nombre, huella, pista, creada, vence, oficio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(nueva, ctx.espacio, agente_id, n, await huella(llave), llave.slice(0, 8) + "…", ctx.ahora, ctx.ahora + DURA_MS, agente_id ? "" : oficio).run();
  return { id: nueva, llave, nombre: n, vence: ctx.ahora + DURA_MS };
}
export async function listar(ctx) {
  const { results } = await ctx.db
    .prepare("SELECT id, agente_id, oficio, nombre, pista, creada, vence, revocada, ultimo_uso FROM llaves WHERE espacio_id = ? ORDER BY creada DESC LIMIT 200")
    .bind(ctx.espacio).all();
  return results;
}
export async function revocar(ctx, cual) {
  const r = await ctx.db.prepare("UPDATE llaves SET revocada = 1 WHERE id = ? AND espacio_id = ?").bind(cual, ctx.espacio).run();
  if (!r.meta.changes) throw noEncontrado("Esa llave");
  return { ok: true };
}
export async function borrarDeAgente(ctx, agenteId) {
  await ctx.db.prepare("DELETE FROM llaves WHERE espacio_id = ? AND agente_id = ?").bind(ctx.espacio, agenteId).run();
}
/** ¿De quién es esta llave? null si no vale. Apunta el uso como mucho una vez cada 10 minutos. */
export async function reconocer(db, llave, ahora) {
  if (typeof llave !== "string" || !/^ofi_[a-z0-9]{40}$/.test(llave)) return null;
  const f = await db.prepare("SELECT id, espacio_id, agente_id, oficio, nombre, vence, revocada, ultimo_uso FROM llaves WHERE huella = ?").bind(await huella(llave)).first();
  if (!f || f.revocada || f.vence < ahora) return null;
  if (!f.ultimo_uso || ahora - f.ultimo_uso > 600_000) await db.prepare("UPDATE llaves SET ultimo_uso = ? WHERE id = ?").bind(ahora, f.id).run();
  return { espacio: f.espacio_id, agente_id: f.agente_id, oficio: f.agente_id ? "agente" : f.oficio || "dueno", nombre: f.nombre, vence: f.vence };
}
