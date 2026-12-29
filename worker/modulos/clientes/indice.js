import { cuerpo, Rechazo } from "../../nucleo/respuesta.js";
import { anotar } from "../../nucleo/bitacora.js";
import { clientes } from "./logica.js";
import { islas } from "../islas/logica.js";
import { quitarDespertador } from "../despertar/logica.js";

async function conIsla(ctx, d) {
  if (d.isla_id && !(await islas.existe(ctx, d.isla_id))) throw new Rechazo(400, "Esa isla ya no existe.");
  return d;
}
export default {
  nombre: "clientes",
  rutas: [
    { metodo: "POST", ruta: "/api/clientes", hacer: async (ctx, req) => {
      const c = await clientes.crear(ctx, await conIsla(ctx, await cuerpo(req)));
      await anotar(ctx, "cliente", `Añadió al cliente «${c.nombre}»`, c.id);
      return c;
    } },
    { metodo: "PATCH", ruta: "/api/clientes/:id", hacer: async (ctx, req, p) => {
      const d = await conIsla(ctx, await cuerpo(req));
      const c = await clientes.cambiar(ctx, p.id, d);
      if ("isla_id" in d) await anotar(ctx, "cliente", `Movió a «${c.nombre}» de isla`, c.id);
      return c;
    } },
    { metodo: "DELETE", ruta: "/api/clientes/:id", hacer: async (ctx, _r, p) => {
      const c = await clientes.ver(ctx, p.id);
      await quitarDespertador(ctx, p.id);
      await clientes.borrar(ctx, p.id);
      await anotar(ctx, "cliente", `Quitó al cliente «${c.nombre}» de la oficina (en el calendario sigue igual)`, p.id);
      return { ok: true };
    } },
  ],
};
