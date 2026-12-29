// La foto de toda la oficina en una sola llamada: es lo que dibuja la escena y el panel.
import { islas } from "../islas/logica.js";
import { clientes } from "../clientes/logica.js";
import { grupos } from "../grupos/logica.js";
import { agentes } from "../agentes/logica.js";
import { pendientes } from "../aprobaciones/logica.js";

export async function foto(ctx) {
  const [i, c, g, a, estados, esperan] = await Promise.all([
    islas.listar(ctx), clientes.listar(ctx), grupos.listar(ctx), agentes.listar(ctx),
    ctx.db.prepare("SELECT agente_id, estado, COUNT(*) AS n FROM tareas WHERE espacio_id = ? AND estado IN ('cola','curso','espera_ok','fallida') GROUP BY agente_id, estado LIMIT 2000").bind(ctx.espacio).all(),
    pendientes(ctx),
  ]);
  const por = {};
  for (const f of estados.results) (por[f.agente_id] ||= {})[f.estado] = f.n;
  return {
    islas: i, clientes: c, grupos: g,
    agentes: a.map((x) => ({ ...x, ocupado: !!por[x.id]?.curso, espera: !!por[x.id]?.espera_ok, cuenta: por[x.id] || {} })),
    esperan_tu_si: esperan,
  };
}
