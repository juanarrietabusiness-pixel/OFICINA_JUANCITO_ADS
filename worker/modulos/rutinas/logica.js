// Tareas programadas: lo que un agente hace por su cuenta a una hora. El reloj las convierte en tareas.
import { CAMPOS } from "../../../compartido/campos.js";
import { proxima, validarCuando } from "../../../compartido/horario.js";
import { crearCrud } from "../../nucleo/crud.js";
import { id } from "../../nucleo/ids.js";
import { Rechazo } from "../../nucleo/respuesta.js";

export const rutinas = crearCrud({ tabla: "rutinas", prefijo: "ru", campos: CAMPOS.rutinas, nombre: "Esa tarea programada", orden: "titulo" });

function conHorario(ctx, d) {
  if (!("cuando" in d)) return d.pausada === false ? { proxima: null } : {};
  try { d.cuando = validarCuando(d.cuando); } catch (e) { throw new Rechazo(400, `«Cuándo»: ${e.message}`, { campo: "cuando" }); }
  return { proxima: proxima(d.cuando, ctx.ahora) };
}
export const crear = (ctx, d) => rutinas.crear(ctx, d, conHorario(ctx, d));
export const cambiar = (ctx, cual, d) => rutinas.cambiar(ctx, cual, d, conHorario(ctx, d));
export const rutinasDe = (ctx, agenteId) => rutinas.listar(ctx, "AND agente_id = ?", [agenteId]);

/** Cuándo vuelve a entrar ese agente por su cuenta (su próxima tarea programada). null = no tiene. */
export async function proximaVisita(ctx, agenteId) {
  const f = await ctx.db
    .prepare("SELECT MIN(proxima) AS p FROM rutinas WHERE espacio_id = ? AND agente_id = ? AND pausada = 0 AND proxima > ?")
    .bind(ctx.espacio, agenteId, ctx.ahora).first();
  return f?.p || null;
}
/** El reloj: cada rutina vencida deja UNA tarea y avanza. Si la oficina estuvo caída, se hace una vez, no veinte. */
export async function reloj(db, ahora) {
  // Una rutina sin hora siguiente (recién sembrada, o reactivada) la recibe aquí. No se escribe en vano: primero se mira.
  const sin = await db.prepare("SELECT id, cuando FROM rutinas WHERE pausada = 0 AND proxima IS NULL LIMIT 20").all();
  for (const r of sin.results) await db.prepare("UPDATE rutinas SET proxima = ? WHERE id = ? AND proxima IS NULL").bind(proxima(JSON.parse(r.cuando), ahora), r.id).run();
  const { results } = await db
    .prepare(`SELECT r.*, a.motor AS motor_agente, g2.despierta FROM rutinas r JOIN agentes a ON a.id = r.agente_id JOIN grupos g ON g.id = a.grupo_id
        LEFT JOIN reglas_despertar g2 ON g2.espacio_id = r.espacio_id AND g2.clave = 'rutina'
      WHERE r.pausada = 0 AND r.proxima IS NOT NULL AND r.proxima <= ? AND a.activo = 1 AND g.activo = 1 ORDER BY r.proxima LIMIT 20`)
    .bind(ahora).all();
  let hechas = 0;
  for (const r of results) {
    const sig = proxima(JSON.parse(r.cuando), ahora);
    // Primero se aparta la rutina (con condición); solo quien la aparta crea la tarea.
    const u = await db.prepare("UPDATE rutinas SET proxima = ?, ultima = ? WHERE id = ? AND proxima = ?").bind(sig, ahora, r.id, r.proxima).run();
    if (!u.meta.changes) continue;
    await db
      .prepare("INSERT INTO tareas (id, espacio_id, agente_id, cliente_id, rutina_id, titulo, texto, estado, prioridad, motor, necesita_ok, disparo, por, creada, version, actualizado) VALUES (?, ?, ?, ?, ?, ?, ?, 'cola', ?, ?, ?, ?, 'rutina', ?, 1, ?)")
      .bind(id("ta"), r.espacio_id, r.agente_id, r.cliente_id, r.id, r.titulo, r.texto, r.prioridad, r.motor, r.necesita_ok, r.despierta && (r.motor || r.motor_agente) === "visita" ? "pendiente" : "", ahora, ahora).run();
    hechas++;
  }
  return hechas;
}
