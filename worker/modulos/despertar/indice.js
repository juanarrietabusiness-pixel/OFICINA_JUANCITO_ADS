import { cuerpo, Rechazo } from "../../nucleo/respuesta.js";
import { anotar } from "../../nucleo/bitacora.js";
import * as D from "./logica.js";
import { agentes } from "../agentes/logica.js";
import { clientes } from "../clientes/logica.js";

export default {
  nombre: "despertar",
  rutas: [
    { metodo: "GET", ruta: "/api/despertar", hacer: async (ctx) => ({ despertadores: await D.despertadores(ctx), reglas: await D.reglas(ctx), historial: await D.historial(ctx) }) },
    { metodo: "PUT", ruta: "/api/despertar/agente/:id", hacer: async (ctx, req, p) => {
      const a = await agentes.ver(ctx, p.id);
      const d = await cuerpo(req);
      await anotar(ctx, "despertar", `Puso el despertador de «${a.nombre}»`, a.id);
      return D.guardarDespertador(ctx, a.id, d.url, d.token);
    } },
    { metodo: "DELETE", ruta: "/api/despertar/agente/:id", hacer: (ctx, _r, p) => D.quitarDespertador(ctx, p.id) },
    { metodo: "PUT", ruta: "/api/despertar/cliente/:id", hacer: async (ctx, req, p) => {
      const c = await clientes.ver(ctx, p.id);
      const d = await cuerpo(req);
      const r = await D.guardarDespertador(ctx, c.id, d.url, d.token);
      await anotar(ctx, "despertar", `Puso el despertador del cliente «${c.nombre}»`, c.id);
      return r;
    } },
    { metodo: "DELETE", ruta: "/api/despertar/cliente/:id", hacer: (ctx, _r, p) => D.quitarDespertador(ctx, p.id) },
    { metodo: "POST", ruta: "/api/despertar/agente/:id/ahora", hacer: async (ctx, _r, p) => {
      const a = await agentes.ver(ctx, p.id);
      return D.despertarPorRegla(ctx, "ahora", a, { urge: true, motivo: "Pulsaste «Despertar ahora»" });
    } },
    { metodo: "PATCH", ruta: "/api/despertar/reglas/:clave", hacer: async (ctx, req, p) => {
      const d = await cuerpo(req);
      if (typeof d.despierta !== "boolean") throw new Rechazo(400, "Di si esa situación despierta: sí o no.");
      await anotar(ctx, "despertar", `Cambió la regla «${p.clave}» a ${d.despierta ? "despierta" : "no despierta"}`);
      return D.cambiarRegla(ctx, p.clave, d.despierta);
    } },
  ],
};
