import * as G from "./logica.js";
import { REPARTIDOR } from "../../../compartido/campos.js";
import { clientes } from "../clientes/logica.js";
import { agentes } from "../agentes/logica.js";
import { rutinasDe } from "../rutinas/logica.js";
import { crear as crearLlave } from "../llaves/logica.js";
import { anotar } from "../../nucleo/bitacora.js";

export default {
  nombre: "guia",
  rutas: [
    { metodo: "GET", ruta: "/api/guia/proyecto", hacer: async (ctx) => ({ prompt: G.promptProyecto((await agentes.listar(ctx)).filter((a) => a.activo && a.motor === "visita" && a.id !== REPARTIDOR)) }) },
    { metodo: "GET", ruta: "/api/guia/cliente/:id", hacer: async (ctx, _r, p) => ({ instruccion: G.instruccionCliente(await clientes.ver(ctx, p.id)) }) },
    // Genera una llave NUEVA para ese agente y devuelve el prompt con su dirección. La llave se ve esta única vez.
    { metodo: "POST", ruta: "/api/guia/agente/:id", hacer: async (ctx, req, p) => {
      const a = await agentes.ver(ctx, p.id);
      const l = await crearLlave(ctx, { agente_id: a.id, nombre: `Claude · ${a.nombre}` });
      await anotar(ctx, "llave", `Generó el prompt de Claude para «${a.nombre}» (con una llave nueva)`, a.id);
      const urlMcp = `${new URL(req.url).origin}/mcp/k/${l.llave}`;
      return { instruccion: G.instruccionFija(a), prompt: G.promptCrearEnClaude(a, { urlMcp, rutinas: await rutinasDe(ctx, a.id) }), url_mcp: urlMcp };
    } },
  ],
};
