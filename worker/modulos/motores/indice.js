import { cuerpo } from "../../nucleo/respuesta.js";
import { guardarAjuste } from "../../nucleo/ajustes.js";
import { anotar } from "../../nucleo/bitacora.js";
import * as M from "./logica.js";

export default {
  nombre: "motores",
  reloj: M.reloj,
  rutas: [
    { metodo: "GET", ruta: "/api/ia", hacer: (ctx) => M.estadoIA(ctx) },
    { metodo: "PUT", ruta: "/api/ia", hacer: async (ctx, req) => {
      const v = M.validarIA(await cuerpo(req));
      await guardarAjuste(ctx, "ia", v);
      await anotar(ctx, "ia", `IA por API: ${v.encendido ? "encendida" : "apagada"}, ${v.modelo}, tope ${v.tope_llamadas_dia} al día`);
      return M.estadoIA(ctx);
    } },
  ],
};
