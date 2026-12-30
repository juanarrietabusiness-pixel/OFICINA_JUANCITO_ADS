// El mando por HTTP: el panel (con su sesión) y /externo, para lo que no habla MCP (con una llave de mando o de dueño).
import { cuerpo, Rechazo } from "../../nucleo/respuesta.js";
import { reconocer } from "../llaves/logica.js";
import { leer } from "../sala/logica.js";
import * as T from "../tareas/logica.js";
import * as M from "./logica.js";

const orden = (d) => ({ texto: d.instruccion, cliente: texto(d.cliente), agente: texto(d.agente), espera_el_si: d.espera_el_si === true, despues_de: texto(d.despues_de), marca: texto(d.marca), ahora: d.ahora === true });
const texto = (x) => (typeof x === "string" ? x.slice(0, 400) : "");
const ver = async (ctx, id) => ({ ...(await T.ver(ctx, id)), conversacion: await leer(ctx, { tarea_id: id }) });
async function conLlave(ctx, req) {
  const q = await reconocer(ctx.db, (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""), ctx.ahora);
  if (!q || !["dueno", "mando"].includes(q.oficio)) throw new Rechazo(401, "Esa llave no vale para mandar órdenes. Crea una de mando en Ajustes → Llaves.");
  return { ...ctx, sesion: null, espacio: q.espacio, quien: `mando:${q.nombre}`, nombre: q.nombre };
}
export default {
  nombre: "mando",
  reloj: M.reloj,
  rutas: [
    { metodo: "GET", ruta: "/api/mando", hacer: async (ctx) => ({ freno: await M.freno(ctx), pedidos: await T.listar(ctx, { conDisparo: true, tope: 60 }) }) },
    { metodo: "POST", ruta: "/api/mando", hacer: async (ctx, req) => M.mandar(ctx, orden(await cuerpo(req))) },
    { metodo: "PUT", ruta: "/api/mando/freno", hacer: async (ctx, req) => M.guardarFreno(ctx, await cuerpo(req)) },
    { metodo: "POST", ruta: "/api/mando/externo", publica: true, hacer: async (ctx, req) => M.mandar(await conLlave(ctx, req), orden(await cuerpo(req))) },
    { metodo: "GET", ruta: "/api/mando/externo/:id", publica: true, hacer: async (ctx, req, p) => ver(await conLlave(ctx, req), p.id) },
    { metodo: "GET", ruta: "/api/mando/:id", hacer: (ctx, _r, p) => ver(ctx, p.id) },
    { metodo: "POST", ruta: "/api/mando/:id/seguir", hacer: async (ctx, req, p) => {
      const d = await cuerpo(req);
      return M.seguir(ctx, { pedido_id: p.id, mensaje: d.mensaje, nuevo_hilo: d.nuevo_hilo === true });
    } },
  ],
};
