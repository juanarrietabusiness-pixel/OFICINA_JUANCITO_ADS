// API y tokens: qué IA de pago usa el chat, con qué llave y con qué tope.
import { cuerpo, Rechazo } from "../../nucleo/respuesta.js";
import { anotar } from "../../nucleo/bitacora.js";
import * as M from "./logica.js";

const CONFIG = ["encendido", "proveedor", "modelo", "esfuerzo", "tope_llamadas_dia"];
export default {
  nombre: "motores",
  rutas: [
    { metodo: "GET", ruta: "/api/ia", hacer: (ctx) => M.estadoIA(ctx) },
    { metodo: "PUT", ruta: "/api/ia", hacer: async (ctx, req) => {
      const d = await cuerpo(req), fuera = Object.keys(d).filter((k) => !CONFIG.includes(k));
      if (fuera.length) throw new Rechazo(400, `No conozco este dato: ${fuera.join(", ")}.`);
      const v = await M.guardarIA(ctx, d);
      await anotar(ctx, "ia", `IA del chat: ${v.encendido ? "encendida" : "apagada"}, ${v.modelo}, tope ${v.tope_llamadas_dia} al día`);
      return v;
    } },
    { metodo: "PUT", ruta: "/api/ia/llave/:id", hacer: async (ctx, req, p) => {
      const v = await M.guardarLlaveIA(ctx, p.id, (await cuerpo(req)).llave);
      await anotar(ctx, "ia", `Puso la llave de IA de ${p.id}`);
      return v;
    } },
    { metodo: "DELETE", ruta: "/api/ia/llave/:id", hacer: async (ctx, _r, p) => {
      const v = await M.quitarLlaveIA(ctx, p.id);
      await anotar(ctx, "ia", `Quitó la llave de IA de ${p.id}`);
      return v;
    } },
  ],
};
