// La sala común, desde el panel. Los Claudes entran por MCP (mcp/sala.js).
import { cuerpo } from "../../nucleo/respuesta.js";
import { agentes } from "../agentes/logica.js";
import { decir, leer, mencionado } from "./logica.js";

export default {
  nombre: "sala",
  rutas: [
    { metodo: "GET", ruta: "/api/sala", hacer: (ctx) => leer(ctx, { tope: 60 }) },
    { metodo: "POST", ruta: "/api/sala", hacer: async (ctx, req) => {
      const { texto } = await cuerpo(req);
      const para = mencionado(String(texto || ""), await agentes.listar(ctx));
      await decir(ctx, { texto, de: "dueno", nombre: "Dueño", para_agente: para?.id });
      return leer(ctx, { tope: 60 });
    } },
  ],
};
