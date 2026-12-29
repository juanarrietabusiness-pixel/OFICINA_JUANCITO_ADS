import { cuerpo, Rechazo } from "../../nucleo/respuesta.js";
import { anotar } from "../../nucleo/bitacora.js";
import * as T from "./logica.js";
import { agentes } from "../agentes/logica.js";
import { despertarPorRegla, reglaDespierta, tieneDespertador, urge } from "../despertar/logica.js";
import { lanzar } from "../mando/logica.js";

async function conAgente(ctx, d) {
  if (d.agente_id && !(await agentes.existe(ctx, d.agente_id))) throw new Rechazo(400, "Ese agente ya no existe.");
  return d;
}
export default {
  nombre: "tareas",
  reloj: T.reloj,
  rutas: [
    { metodo: "GET", ruta: "/api/tareas", hacer: (ctx, req) => {
      const u = new URL(req.url).searchParams;
      return T.listar(ctx, { estado: u.get("estado") || "", agente: u.get("agente") || "" });
    } },
    { metodo: "POST", ruta: "/api/tareas", hacer: async (ctx, req) => {
      const t = await T.crear(ctx, await conAgente(ctx, await cuerpo(req)));
      await anotar(ctx, "tarea", `Creó la tarea «${t.titulo}»`, t.id);
      let despertar = null;
      if (t.estado === "cola" && t.prioridad === "alta") {
        const a = await agentes.ver(ctx, t.agente_id);
        despertar = await despertarPorRegla(ctx, "tarea_urgente", a, { urge: await urge(ctx, a, t.limite), motivo: `Tarea urgente: ${t.titulo}` });
      }
      return { ...t, despertar };
    } },
    { metodo: "PATCH", ruta: "/api/tareas/:id", hacer: async (ctx, req, p) => {
      const actual = await T.ver(ctx, p.id);
      if (actual.estado === "curso") throw new Rechazo(409, "Un agente la está trabajando ahora. Espera a que termine o cancélala.");
      return T.vista(await T.tareas.cambiar(ctx, p.id, await conAgente(ctx, await cuerpo(req))));
    } },
    { metodo: "POST", ruta: "/api/tareas/:id/cancelar", hacer: async (ctx, _r, p) => {
      const t = await T.pasar(ctx, p.id, "cancelada", ["idea", "programada", "espera_previa", "cola", "curso", "pregunta", "espera_ok", "fallida"], { terminada: ctx.ahora });
      await anotar(ctx, "tarea", `Canceló «${t.titulo}»`, t.id);
      return t;
    } },
    { metodo: "POST", ruta: "/api/tareas/:id/reintentar", hacer: async (ctx, _r, p) => {
      const previa = await T.ver(ctx, p.id);
      const t = await T.pasar(ctx, p.id, "cola", ["fallida", "cancelada", "idea"], { error: "", terminada: null, empezada: null, disparo: previa.disparo ? "pendiente" : "" });
      await anotar(ctx, "tarea", `Volvió a poner en cola «${t.titulo}»`, t.id);
      return t;
    } },
    { metodo: "POST", ruta: "/api/tareas/:id/ahora", hacer: async (ctx, _r, p) => {
      const t = await T.ver(ctx, p.id);
      const a = await agentes.ver(ctx, t.agente_id);
      // Con su propio hilo, si hay quien lo abra: el pedido viaja en el disparo y el agente no necesita conector propio.
      const puede = (await tieneDespertador(ctx, a.id)) || (t.cliente_id && (await tieneDespertador(ctx, t.cliente_id)));
      if (t.estado === "cola" && a.motor === "visita" && puede && (await reglaDespierta(ctx, "ahora"))) {
        await T.pasar(ctx, t.id, "cola", ["cola"], { disparo: "pendiente" });
        const r = await lanzar(ctx, t.id);
        return { desperto: r.salio, porque: r.porque, enlace: r.enlace };
      }
      return despertarPorRegla(ctx, "ahora", a, { urge: true, motivo: `Hazlo ahora: ${t.titulo}` });
    } },
  ],
};
