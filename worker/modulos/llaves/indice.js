import { cuerpo, Rechazo } from "../../nucleo/respuesta.js";
import { anotar } from "../../nucleo/bitacora.js";
import * as L from "./logica.js";
import { agentes } from "../agentes/logica.js";

export default {
  nombre: "llaves",
  rutas: [
    { metodo: "GET", ruta: "/api/llaves", hacer: (ctx) => L.listar(ctx) },
    { metodo: "POST", ruta: "/api/llaves", hacer: async (ctx, req) => {
      const d = await cuerpo(req);
      if (d.agente_id && !(await agentes.existe(ctx, d.agente_id))) throw new Rechazo(400, "Ese agente ya no existe.");
      const l = await L.crear(ctx, { agente_id: d.agente_id || null, nombre: d.nombre, oficio: d.oficio || "dueno" });
      await anotar(ctx, "llave", `Creó la llave «${l.nombre}»`, d.agente_id || "");
      return l;
    } },
    { metodo: "DELETE", ruta: "/api/llaves/:id", hacer: async (ctx, _r, p) => {
      await anotar(ctx, "llave", "Revocó una llave", p.id);
      return L.revocar(ctx, p.id);
    } },
  ],
};
