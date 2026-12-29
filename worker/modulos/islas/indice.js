// Islas: los grupos de clientes. Mover un cliente de isla es cambiar un dato, nunca código.
import { cuerpo } from "../../nucleo/respuesta.js";
import { anotar } from "../../nucleo/bitacora.js";
import { islas } from "./logica.js";
import { soltarDeIsla } from "../clientes/logica.js";

export default {
  nombre: "islas",
  rutas: [
    { metodo: "POST", ruta: "/api/islas", hacer: async (ctx, req) => {
      const i = await islas.crear(ctx, await cuerpo(req));
      await anotar(ctx, "isla", `Creó la isla «${i.nombre}»`, i.id);
      return i;
    } },
    { metodo: "PATCH", ruta: "/api/islas/:id", hacer: async (ctx, req, p) => islas.cambiar(ctx, p.id, await cuerpo(req)) },
    { metodo: "DELETE", ruta: "/api/islas/:id", hacer: async (ctx, _r, p) => {
      const i = await islas.ver(ctx, p.id);
      // Sus clientes no se borran: quedan «sin isla», a la vista, para llevarlos a otra.
      await soltarDeIsla(ctx, p.id);
      await islas.borrar(ctx, p.id);
      await anotar(ctx, "isla", `Borró la isla «${i.nombre}»; sus clientes quedaron sin isla`, p.id);
      return { ok: true };
    } },
  ],
};
