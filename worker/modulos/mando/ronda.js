// La ronda: la tarea programada de Claude de un agente que va «por rondas» entra a su hora, SIEMPRE EN SU MISMO HILO, y
// toma de una vez lo que se le fue juntando. Un disparo por API no puede hacer eso: Claude abre un hilo por disparo.
import { Rechazo } from "../../nucleo/respuesta.js";
import { anotarVisita, trabaja } from "../agentes/logica.js";
import { leer, nuevasDelDueno } from "../sala/logica.js";
import * as T from "../tareas/logica.js";

export const POR_RONDA = 5;
const INFORME_MS = 20 * 3600_000;
export async function tomarRonda(ctx, agente) {
  if (!(await trabaja(ctx, agente))) throw new Rechazo(409, `${agente.nombre} o su grupo están apagados: termina la ronda.`);
  if (agente.modo !== "ronda") throw new Rechazo(409, `${agente.nombre} no va por rondas: sus tareas abren su propio hilo. Termina.`);
  await anotarVisita(ctx, agente.id);
  // Lo de siempre de la ronda es un pedido más, y no se repite si la ronda entra dos veces el mismo día.
  if (agente.ronda_texto) await ctx.db
    .prepare("INSERT INTO tareas (id, espacio_id, agente_id, titulo, texto, estado, prioridad, necesita_ok, disparo, por, creada, version, actualizado) SELECT ?, ?, ?, ?, ?, 'cola', 'baja', 0, 'ronda', 'ronda', ?, 1, ? WHERE NOT EXISTS (SELECT 1 FROM tareas WHERE espacio_id = ? AND agente_id = ? AND por = 'ronda' AND (estado IN ('cola','curso') OR creada > ?))")
    .bind(T.nuevoId(), ctx.espacio, agente.id, `Ronda de ${agente.nombre}`, agente.ronda_texto, ctx.ahora, ctx.ahora, ctx.espacio, agente.id, ctx.ahora - INFORME_MS).run();
  const cola = await T.turno(ctx, agente.id, POR_RONDA + 1), pedidos = [];
  for (const t of cola.slice(0, POR_RONDA)) {
    const clave = await T.apartarParaHilo(ctx, t.id, { ronda: true });
    if (!clave) continue; // otra ronda a la vez la tomó
    const conversacion = await leer(ctx, { tarea_id: t.id });
    await nuevasDelDueno(ctx, t.id);
    pedidos.push({ tarea: t, clave, conversacion });
  }
  return { pedidos, hay_mas: cola.length > POR_RONDA };
}
