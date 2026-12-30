// Agentes: crear, cambiar, encender, apagar, ocultar y borrar. Nada de esto toca código.
import { cuerpo, Rechazo } from "../../nucleo/respuesta.js";
import { anotar } from "../../nucleo/bitacora.js";
import { agentes, comprobarChat, comprobarJefe, soltarEquipo } from "./logica.js";
import { grupos } from "../grupos/logica.js";
import { abiertasDe } from "../tareas/logica.js";
import { rutinasDe } from "../rutinas/logica.js";
import { borrarDeAgente } from "../llaves/logica.js";
import { borrarDeAgente as borrarChat } from "../chat/logica.js";
import { quitarDespertador } from "../despertar/logica.js";

/** Lo que un agente señala tiene que existir, y nadie puede acabar siendo jefe de su propio jefe. */
async function conGrupo(ctx, d, propio = null) {
  if (d.grupo_id && !(await grupos.existe(ctx, d.grupo_id))) throw new Rechazo(400, "Ese grupo ya no existe.");
  comprobarChat(d);
  if (d.jefe_id) await comprobarJefe(ctx, d.jefe_id, propio);
  return d;
}
export default {
  nombre: "agentes",
  rutas: [
    { metodo: "POST", ruta: "/api/agentes", hacer: async (ctx, req) => {
      const a = await agentes.crear(ctx, await conGrupo(ctx, await cuerpo(req)));
      await anotar(ctx, "agente", `Creó al agente «${a.nombre}»`, a.id);
      return a;
    } },
    { metodo: "PATCH", ruta: "/api/agentes/:id", hacer: async (ctx, req, p) => {
      const d = await conGrupo(ctx, await cuerpo(req), p.id);
      const a = await agentes.cambiar(ctx, p.id, d);
      if ("activo" in d) await anotar(ctx, "agente", `${a.activo ? "Encendió" : "Apagó"} a «${a.nombre}»`, a.id);
      return a;
    } },
    { metodo: "DELETE", ruta: "/api/agentes/:id", hacer: async (ctx, _r, p) => {
      const a = await agentes.ver(ctx, p.id);
      const [t, r] = [await abiertasDe(ctx, p.id), (await rutinasDe(ctx, p.id)).length];
      if (t || r) throw new Rechazo(409, `«${a.nombre}» tiene ${t} tarea${t === 1 ? "" : "s"} sin terminar y ${r} de automatización. Pásalas a otro agente o bórralas primero; si solo quieres que no trabaje, apágalo.`);
      await borrarDeAgente(ctx, p.id);
      await quitarDespertador(ctx, p.id);
      await borrarChat(ctx, p.id);
      await soltarEquipo(ctx, p.id);
      await agentes.borrar(ctx, p.id);
      await anotar(ctx, "agente", `Borró al agente «${a.nombre}»`, p.id);
      return { ok: true };
    } },
  ],
};
