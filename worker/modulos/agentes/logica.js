import { CAMPOS, atiende, equipoDe } from "../../../compartido/campos.js";
import { MODELO_OK } from "../../../compartido/ia.js";
import { Rechazo } from "../../nucleo/respuesta.js";
import { crearCrud } from "../../nucleo/crud.js";

export const agentes = crearCrud({ tabla: "agentes", prefijo: "ag", campos: CAMPOS.agentes, nombre: "Ese agente" });

export function comprobarChat(d) {
  if (d.chat_modelo && !MODELO_OK.test(d.chat_modelo)) throw new Rechazo(400, "El modelo del chat tiene que ser su nombre exacto, sin espacios.", { campo: "chat_modelo" });
}
export async function comprobarJefe(ctx, jefeId, propio) {
  const todos = await agentes.listar(ctx);
  if (!todos.some((a) => a.id === jefeId)) throw new Rechazo(400, "Ese jefe ya no existe.", { campo: "jefe_id" });
  if (propio && (jefeId === propio || equipoDe(propio, todos).some((a) => a.id === jefeId))) throw new Rechazo(400, "Ese agente está en su propio equipo: no puede ser su jefe.", { campo: "jefe_id" });
}
/** Al borrar un jefe, su equipo pasa a depender del jefe de arriba. */
export async function soltarEquipo(ctx, jefeId) {
  const j = await agentes.ver(ctx, jefeId);
  await ctx.db.prepare("UPDATE agentes SET jefe_id = ?, version = version + 1 WHERE espacio_id = ? AND jefe_id = ?").bind(j.jefe_id || null, ctx.espacio, jefeId).run();
}
export async function cuantosEnGrupo(ctx, grupoId) {
  const f = await ctx.db.prepare("SELECT COUNT(*) AS n FROM agentes WHERE espacio_id = ? AND grupo_id = ?").bind(ctx.espacio, grupoId).first();
  return f.n;
}
/** Un agente trabaja si él y su grupo están encendidos. */
export async function trabaja(ctx, agente) {
  if (!agente.activo) return false;
  const g = await ctx.db.prepare("SELECT activo FROM grupos WHERE id = ? AND espacio_id = ?").bind(agente.grupo_id, ctx.espacio).first();
  return !!g && !!g.activo;
}
export async function anotarVisita(ctx, agenteId) {
  await ctx.db.prepare("UPDATE agentes SET ultima_visita = ? WHERE id = ? AND espacio_id = ?").bind(ctx.ahora, agenteId, ctx.espacio).run();
}
export function clientesDe(agente, clientes) {
  return clientes.filter((c) => atiende(agente, c));
}
