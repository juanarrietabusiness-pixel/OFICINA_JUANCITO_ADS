// El chat con cada agente: leer la conversación y mandarle un pedido.
import { cuerpo } from "../../nucleo/respuesta.js";
import { agentes } from "../agentes/logica.js";
import { conversacion, enviar } from "./logica.js";

export default {
  nombre: "chat",
  rutas: [
    { metodo: "GET", ruta: "/api/chat/:id", hacer: async (ctx, _r, p) => conversacion(ctx, await agentes.ver(ctx, p.id)) },
    { metodo: "POST", ruta: "/api/chat/:id", hacer: async (ctx, req, p) => enviar(ctx, await agentes.ver(ctx, p.id), await cuerpo(req)) },
  ],
};
