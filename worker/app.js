// La oficina sin Cloudflare: recibe la base, el entorno y la hora, y contesta. Así se prueba en Node tal cual.
import { MODULOS } from "./modulos/indice.js";
import { puertaMcp } from "./modulos/mcp/indice.js";
import { buscar, compilar } from "./nucleo/enrutador.js";
import { deError, json, Rechazo } from "./nucleo/respuesta.js";
import { leer, mismoOrigen } from "./nucleo/sesion.js";

const TABLA = compilar(MODULOS.flatMap((m) => m.rutas));
const RELOJES = MODULOS.filter((m) => m.reloj).map((m) => ({ nombre: m.nombre, correr: m.reloj }));

// `fetch` va envuelto: guardado suelto y llamado como `ctx.traer(…)`, Cloudflare lo rechaza («Illegal invocation») y
// ningún disparo ni chat sale. En Node no se nota.
export function base({ db, env, ahora = Date.now(), traer = (...a) => fetch(...a) }) {
  return { db, env, ahora, traer, espacio: env.ESPACIO || "agencia", quien: "oficina" };
}
/** Devuelve una Response, o null si la dirección no es de la API (la sirve la página). */
export async function atender(entorno, req) {
  const b = base(entorno);
  const camino = new URL(req.url).pathname;
  try {
    if (camino === "/mcp" || camino.startsWith("/mcp/")) return await puertaMcp(b, req, camino);
    if (!camino.startsWith("/api/")) return null;
    const hallada = buscar(TABLA, req.method, camino);
    if (!hallada) throw new Rechazo(404, "Esa dirección no existe en la oficina.");
    const sesion = await leer(b.env, req, b.ahora).catch(() => null);
    if (!hallada.ruta.publica) {
      if (!sesion) throw new Rechazo(401, "Entra primero a la oficina.");
      if (req.method !== "GET" && !mismoOrigen(req)) throw new Rechazo(403, "Esa petición no viene de la oficina.");
    }
    const ctx = { ...b, sesion, espacio: sesion?.espacio || b.espacio, quien: sesion ? "dueno" : "oficina" };
    const r = await hallada.ruta.hacer(ctx, req, hallada.p);
    return r instanceof Response ? r : json(r);
  } catch (e) {
    return deError(e);
  }
}
/** El reloj de cada minuto: cada tarea con su nombre; si una falla, las demás corren igual. */
export async function reloj(entorno) {
  const b = base(entorno);
  const hecho = {};
  for (const r of RELOJES) {
    try { hecho[r.nombre] = await r.correr(b.db, b.ahora, b); }
    catch (e) { hecho[r.nombre] = "fallo"; console.error("reloj", r.nombre, e?.stack || e); }
  }
  return hecho;
}
