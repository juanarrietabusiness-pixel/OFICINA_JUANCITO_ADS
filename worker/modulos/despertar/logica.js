// Despertar: abrir AHORA una sesión de Claude de un agente, disparando su tarea programada por API.
// NUNCA se reintenta: cada llamada abre otra sesión. Un despertar por regla no lleva datos (el trabajo se lee al
// entrar, por MCP); un pedido del chat SÍ lleva el cliente y el pedido, y no pasa por la cola.
import { cifrar, descifrar } from "../../nucleo/cifrado.js";
import { noEncontrado, Rechazo } from "../../nucleo/respuesta.js";
import { reservaViva } from "../tareas/logica.js";
import { proximaVisita } from "../rutinas/logica.js";
import { trabaja } from "../agentes/logica.js";

export const ESPERA_MS = 10 * 60_000;
const URL_OK = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/trig_[A-Za-z0-9]+\/fire$/;
const AVISO = "La Oficina de Juancito Ads tiene algo para ti. Llama a mi_turno de la Oficina y sigue tu instrucción fija.";

export async function guardarDespertador(ctx, agenteId, url, token) {
  if (typeof url !== "string" || !URL_OK.test(url.trim())) throw new Rechazo(400, "La dirección de disparo tiene que ser la que da Claude: https://api.anthropic.com/v1/claude_code/routines/trig_…/fire");
  if (typeof token !== "string" || token.trim().length < 20 || token.length > 400) throw new Rechazo(400, "La llave de disparo no parece completa. Cópiala entera de Claude (se ve una sola vez).");
  if (!ctx.env.SECRETO_SESION) throw new Rechazo(503, "Falta configurar SECRETO_SESION en el Worker.");
  const c = await cifrar(ctx.env.SECRETO_SESION, agenteId, token.trim());
  await ctx.db
    .prepare("INSERT INTO despertadores (agente_id, espacio_id, url, token_cifrado, creado) VALUES (?, ?, ?, ?, ?) ON CONFLICT(agente_id) DO UPDATE SET url = excluded.url, token_cifrado = excluded.token_cifrado, ultimo_estado = ''")
    .bind(agenteId, ctx.espacio, url.trim(), c, ctx.ahora).run();
  return { ok: true };
}
export async function quitarDespertador(ctx, agenteId) {
  await ctx.db.prepare("DELETE FROM despertadores WHERE agente_id = ? AND espacio_id = ?").bind(agenteId, ctx.espacio).run();
  return { ok: true };
}
/** Para el panel: quién tiene despertador y cómo le fue la última vez. La llave no sale nunca. */
export async function despertadores(ctx) {
  const { results } = await ctx.db.prepare("SELECT agente_id, ultimo, ultimo_estado, creado FROM despertadores WHERE espacio_id = ? LIMIT 500").bind(ctx.espacio).all();
  return results;
}
export async function reglas(ctx) {
  return (await ctx.db.prepare("SELECT clave, titulo, despierta, solo_si_urge FROM reglas_despertar WHERE espacio_id = ? ORDER BY orden LIMIT 100").bind(ctx.espacio).all())
    .results.map((r) => ({ ...r, despierta: !!r.despierta, solo_si_urge: !!r.solo_si_urge }));
}
export async function reglaDespierta(ctx, clave) {
  return !!(await ctx.db.prepare("SELECT despierta FROM reglas_despertar WHERE espacio_id = ? AND clave = ?").bind(ctx.espacio, clave).first())?.despierta;
}
/** destino: un agente (ag_…) o un cliente (cl_…). Cada uno tiene su tarea programada en Claude. */
export async function tieneDespertador(ctx, destino) {
  return !!(await ctx.db.prepare("SELECT 1 FROM despertadores WHERE agente_id = ? AND espacio_id = ?").bind(destino, ctx.espacio).first());
}
export async function disparosDesde(ctx, desde) {
  return (await ctx.db.prepare("SELECT COUNT(*) AS n FROM despertares WHERE espacio_id = ? AND cuando > ?").bind(ctx.espacio, desde).first()).n;
}
export async function cambiarRegla(ctx, clave, despierta) {
  const r = await ctx.db.prepare("UPDATE reglas_despertar SET despierta = ? WHERE espacio_id = ? AND clave = ?").bind(despierta ? 1 : 0, ctx.espacio, clave).run();
  if (!r.meta.changes) throw noEncontrado("Esa regla");
  return { ok: true };
}
export async function historial(ctx, tope = 30) {
  return (await ctx.db.prepare("SELECT * FROM despertares WHERE espacio_id = ? ORDER BY id DESC LIMIT ?").bind(ctx.espacio, tope).all()).results;
}
/** ¿Esperar a la próxima visita del agente llega tarde? Sin visita programada, cualquier fecha límite urge. */
export async function urge(ctx, agente, limite) {
  if (!limite) return false;
  const visita = await proximaVisita(ctx, agente.id);
  return !visita || limite < visita;
}

/** La decisión, pura: recibe los hechos y dice si se despierta y por qué. */
export function decidir({ regla, urge, trabaja, motor, tieneDespertador, sesionViva }) {
  if (!regla) return { despertar: false, porque: "No hay una regla para esa situación." };
  if (!regla.despierta) return { despertar: false, porque: "Esa situación no despierta: espera a la próxima visita." };
  if (regla.solo_si_urge && !urge) return { despertar: false, porque: "No corre prisa: la próxima visita del agente llega a tiempo." };
  if (!trabaja) return { despertar: false, porque: "El agente o su grupo están apagados." };
  if (motor !== "visita") return { despertar: false, porque: "Ese agente trabaja por API: no tiene sesión de Claude que despertar." };
  if (sesionViva) return { despertar: false, porque: "Ya hay una sesión de ese agente trabajando; lo verá al terminar lo que tiene." };
  if (!tieneDespertador) return { despertar: false, porque: "Ese agente no tiene despertador puesto: lo verá en su próxima visita." };
  return { despertar: true, porque: "" };
}

async function apuntar(ctx, agenteId, motivo, resultado, detalle = "") {
  await ctx.db.prepare("INSERT INTO despertares (espacio_id, agente_id, motivo, cuando, resultado, detalle) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(ctx.espacio, agenteId, motivo.slice(0, 200), ctx.ahora, resultado, detalle.slice(0, 300)).run();
}
const ERRORES = { 400: "La tarea programada está en pausa en Claude.", 401: "La llave de disparo ya no vale: genera otra en Claude.", 403: "Claude no permite ese disparo con esta llave.", 404: "Esa tarea programada ya no existe en Claude.", 429: "Claude ya no admite más disparos por ahora (límite por hora)." };

export async function despertarPorRegla(ctx, clave, agente, { urge: corre = false, motivo = "" } = {}) {
  const regla = await ctx.db.prepare("SELECT clave, despierta, solo_si_urge FROM reglas_despertar WHERE espacio_id = ? AND clave = ?").bind(ctx.espacio, clave).first();
  const d = await ctx.db.prepare("SELECT url, token_cifrado FROM despertadores WHERE agente_id = ? AND espacio_id = ?").bind(agente.id, ctx.espacio).first();
  const v = decidir({ regla, urge: corre, trabaja: await trabaja(ctx, agente), motor: agente.motor, tieneDespertador: !!d, sesionViva: await reservaViva(ctx, agente.id) });
  if (!v.despertar) return { desperto: false, porque: v.porque };
  // Se aparta antes de llamar: de dos «sí» a la vez, llama uno. Y no se repite en diez minutos.
  const ap = await ctx.db.prepare("UPDATE despertadores SET apartado = ? WHERE agente_id = ? AND espacio_id = ? AND apartado <= ?")
    .bind(ctx.ahora, agente.id, ctx.espacio, ctx.ahora - ESPERA_MS).run();
  if (!ap.meta.changes) return { desperto: false, porque: "Se le despertó hace menos de diez minutos; lo verá en esa misma sesión." };
  return disparar(ctx, agente, d, AVISO, motivo || clave);
}
const enlaceDe = (u) => (typeof u === "string" && /^https:\/\/claude\.ai\/[\w\-./?=&%#]+$/.test(u) ? u : "");

/** El disparo, una sola vez. `duda`: Claude no contestó y puede que el hilo se haya abierto. */
async function disparar(ctx, agente, d, texto, motivo) {
  let estado = "ok", detalle = "", enlace = "", duda = false, token = "";
  try { token = await descifrar(ctx.env.SECRETO_SESION, agente.id, d.token_cifrado); }
  catch { estado = "fallo"; detalle = "No se pudo leer la llave de disparo guardada: ponla otra vez en Ajustes → Despertar."; }
  if (token) try {
    const r = await ctx.traer(d.url, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(20_000),
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "anthropic-version": "2023-06-01", "anthropic-beta": "experimental-cc-routine-2026-04-01" },
      body: JSON.stringify({ text: texto }),
    });
    if (!r.ok) { estado = "fallo"; duda = r.status >= 500; detalle = ERRORES[r.status] || `Claude contestó ${r.status}.`; }
    else enlace = enlaceDe((await r.json().catch(() => null))?.claude_code_session_url);
  } catch { estado = "fallo"; duda = true; detalle = "No hubo respuesta de Claude a tiempo. No se reintenta: podría abrir dos sesiones."; }
  await ctx.db.prepare("UPDATE despertadores SET ultimo = ?, ultimo_estado = ? WHERE agente_id = ?").bind(ctx.ahora, estado === "ok" ? "ok" : detalle, agente.id).run();
  await apuntar(ctx, agente.id, motivo, estado, detalle);
  return { desperto: estado === "ok", porque: detalle, enlace, duda };
}

/** Por qué un mensaje del chat NO saldría ahora mismo ("" = saldría). La pantalla lo enseña antes de escribir. */
export async function puedePedido(ctx, agente) {
  if (!(await trabaja(ctx, agente))) return `${agente.nombre} o su grupo están apagados: enciéndelo para escribirle.`;
  if (agente.motor !== "visita") return "";
  if (!(await reglaDespierta(ctx, "chat"))) return "Escribir en el chat no abre hilos: está apagado en Ajustes → Despertar.";
  return (await tieneDespertador(ctx, agente.id)) ? "" : `${agente.nombre} todavía no tiene su enlace y su llave de disparo: ponlos en Ajustes → Despertar.`;
}
/** Un pedido con su texto: abre su propio hilo aunque haya otro trabajando (es otro pedido, no la misma cola). Decide el módulo mando. */
export async function dispararPedido(ctx, destino, texto, motivo) {
  const d = await ctx.db.prepare("SELECT url, token_cifrado FROM despertadores WHERE agente_id = ? AND espacio_id = ?").bind(destino.id, ctx.espacio).first();
  if (!d) return { desperto: false, porque: "Ya no tiene su enlace y su llave de disparo.", enlace: "", duda: false };
  return disparar(ctx, destino, d, texto, motivo);
}
