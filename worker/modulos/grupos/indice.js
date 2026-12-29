import { cuerpo, Rechazo } from "../../nucleo/respuesta.js";
import { anotar } from "../../nucleo/bitacora.js";
import { grupos } from "./logica.js";
import { cuantosEnGrupo } from "../agentes/logica.js";

export default {
  nombre: "grupos",
  rutas: [
    { metodo: "POST", ruta: "/api/grupos", hacer: async (ctx, req) => {
      const g = await grupos.crear(ctx, await cuerpo(req));
      await anotar(ctx, "grupo", `Creó el grupo «${g.nombre}»`, g.id);
      return g;
    } },
    { metodo: "PATCH", ruta: "/api/grupos/:id", hacer: async (ctx, req, p) => {
      const d = await cuerpo(req);
      const g = await grupos.cambiar(ctx, p.id, d);
      if ("activo" in d) await anotar(ctx, "grupo", `${g.activo ? "Habilitó" : "Deshabilitó"} el grupo «${g.nombre}»`, g.id);
      return g;
    } },
    { metodo: "DELETE", ruta: "/api/grupos/:id", hacer: async (ctx, _r, p) => {
      const g = await grupos.ver(ctx, p.id);
      const n = await cuantosEnGrupo(ctx, p.id);
      if (n) throw new Rechazo(409, `El grupo «${g.nombre}» tiene ${n} agente${n === 1 ? "" : "s"}. Muévelos a otro grupo o bórralos primero; si solo quieres que no trabaje, deshabilítalo.`);
      await grupos.borrar(ctx, p.id);
      await anotar(ctx, "grupo", `Borró el grupo «${g.nombre}»`, p.id);
      return { ok: true };
    } },
  ],
};
