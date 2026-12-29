// Entrar y salir del panel.
import { cuerpo, json } from "../../nucleo/respuesta.js";
import { entrar, salir } from "../../nucleo/sesion.js";

export default {
  nombre: "espacio",
  rutas: [
    { metodo: "GET", ruta: "/api/sesion", publica: true, hacer: (ctx) => ({ dentro: !!ctx.sesion }) },
    { metodo: "POST", ruta: "/api/sesion", publica: true, hacer: async (ctx, req) => {
      const d = await cuerpo(req, 2000);
      return json({ dentro: true }, 200, { "set-cookie": await entrar(ctx.env, d.clave, ctx.ahora) });
    } },
    { metodo: "DELETE", ruta: "/api/sesion", publica: true, hacer: () => json({ dentro: false }, 200, { "set-cookie": salir() }) },
  ],
};
