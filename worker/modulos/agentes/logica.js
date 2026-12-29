import { CAMPOS, atiende } from "../../../compartido/campos.js";
import { crearCrud } from "../../nucleo/crud.js";

export const agentes = crearCrud({ tabla: "agentes", prefijo: "ag", campos: CAMPOS.agentes, nombre: "Ese agente" });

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
