// Lo que pasa después de tu decisión. Solo una persona decide: ningún agente aprueba, ni lo suyo ni lo de otro.
import { cuerpo } from "../../nucleo/respuesta.js";
import { anotar } from "../../nucleo/bitacora.js";
import * as A from "./logica.js";
import * as T from "../tareas/logica.js";
import { agentes } from "../agentes/logica.js";
import { despertarPorRegla, urge } from "../despertar/logica.js";

export default {
  nombre: "aprobaciones",
  rutas: [
    { metodo: "GET", ruta: "/api/aprobaciones", hacer: (ctx, req) => A.listar(ctx, { todas: new URL(req.url).searchParams.get("todas") === "1" }) },
    { metodo: "POST", ruta: "/api/aprobaciones/:id/decidir", hacer: async (ctx, req, p) => {
      const d = await cuerpo(req);
      const ap = await A.decidir(ctx, p.id, d.decision, typeof d.nota === "string" ? d.nota.trim() : "");
      const tarea = await T.ver(ctx, ap.tarea_id);
      const agente = await agentes.ver(ctx, ap.agente_id);
      let despertar = null;
      if (ap.estado === "si") {
        // Vuelve a su cola, aprobado, para que haga lo que faltaba (programar, guardar…).
        if (tarea.disparo) {
          // Trabajó en su propio hilo: el reloj abre otro, ya con el sí, para que haga lo que faltaba.
          await T.pasar(ctx, tarea.id, "cola", ["espera_ok"], { aprobada: 1, nota_dueno: ap.nota, disparo: agente.modo === "ronda" ? "ronda" : "pendiente" });
          despertar = { desperto: false, porque: agente.modo === "ronda" ? "Lo termina en su próxima ronda." : "Se abre un hilo en menos de un minuto para terminarlo." };
        } else {
          await T.pasar(ctx, tarea.id, "cola", ["espera_ok"], { aprobada: 1, nota_dueno: ap.nota });
          const corre = d.urgente === true || (await urge(ctx, agente, tarea.limite));
          despertar = await despertarPorRegla(ctx, corre ? "si_urgente" : "si_sin_prisa", agente, { urge: corre, motivo: `Aprobado: ${tarea.titulo}` });
        }
      } else if (ap.estado === "no") {
        await T.pasar(ctx, tarea.id, "cancelada", ["espera_ok"], { nota_dueno: ap.nota, terminada: ctx.ahora });
      }
      await anotar(ctx, "aprobacion", `Dijo «${{ si: "sí", no: "no", despues: "después" }[ap.estado]}» a «${ap.titulo}»`, tarea.id);
      return { aprobacion: ap, despertar };
    } },
  ],
};
