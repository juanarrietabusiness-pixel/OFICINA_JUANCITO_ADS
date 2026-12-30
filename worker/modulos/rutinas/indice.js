import { cuerpo, Rechazo } from "../../nucleo/respuesta.js";
import { anotar } from "../../nucleo/bitacora.js";
import * as R from "./logica.js";
import { agentes } from "../agentes/logica.js";
import * as T from "../tareas/logica.js";
import { arrancar } from "../mando/logica.js";

async function conAgente(ctx, d) {
  if (d.agente_id && !(await agentes.existe(ctx, d.agente_id))) throw new Rechazo(400, "Ese agente ya no existe.");
  return d;
}
export default {
  nombre: "rutinas",
  reloj: R.reloj,
  rutas: [
    { metodo: "GET", ruta: "/api/rutinas", hacer: (ctx) => R.rutinas.listar(ctx) },
    { metodo: "POST", ruta: "/api/rutinas", hacer: async (ctx, req) => {
      const r = await R.crear(ctx, await conAgente(ctx, await cuerpo(req)));
      await anotar(ctx, "rutina", `Creó la automatización «${r.titulo}»`, r.id);
      return r;
    } },
    { metodo: "PATCH", ruta: "/api/rutinas/:id", hacer: async (ctx, req, p) => R.cambiar(ctx, p.id, await conAgente(ctx, await cuerpo(req))) },
    { metodo: "DELETE", ruta: "/api/rutinas/:id", hacer: async (ctx, _r, p) => {
      const r = await R.rutinas.ver(ctx, p.id);
      await R.rutinas.borrar(ctx, p.id);
      await anotar(ctx, "rutina", `Borró la automatización «${r.titulo}»`, p.id);
      return { ok: true };
    } },
    // «Correr ahora»: la hace ya, sin mover el horario.
    { metodo: "POST", ruta: "/api/rutinas/:id/ahora", hacer: async (ctx, _r, p) => {
      const r = await R.rutinas.ver(ctx, p.id);
      const t = await T.crear(ctx, { titulo: r.titulo, texto: r.texto, agente_id: r.agente_id, cliente_id: r.cliente_id, prioridad: r.prioridad, necesita_ok: r.necesita_ok }, { por: "rutina", rutina_id: r.id });
      await anotar(ctx, "rutina", `Corrió ahora «${r.titulo}»`, r.id);
      return { ...t, despertar: await arrancar(ctx, t, { ya: true }) };
    } },
  ],
};
