// La puerta MCP. Dos formas de traer la llave: cabecera «Authorization: Bearer ofi_…», o en la dirección
// (/mcp/k/ofi_…) para los conectores de Claude que no dejan poner cabeceras.
import { json } from "../../nucleo/respuesta.js";
import { reconocer } from "../llaves/logica.js";
import { atender } from "./protocolo.js";
import { DE_AGENTE } from "./agente.js";
import { DE_AJUSTES } from "./ajustes.js";
import { DE_DUENO } from "./dueno.js";
import { DE_MANDO } from "./mando.js";
import { DE_SALA } from "./sala.js";

export const HERRAMIENTAS = [...DE_MANDO, ...DE_AGENTE, ...DE_DUENO, ...DE_AJUSTES, ...DE_SALA];

export async function puertaMcp(base, req, camino) {
  if (req.method !== "POST") return json({ error: "El MCP de la oficina se usa por POST." }, 405, { allow: "POST" });
  const enRuta = /^\/mcp\/k\/(ofi_[a-z0-9]{40})$/.exec(camino);
  const llave = enRuta ? enRuta[1] : (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const quien = await reconocer(base.db, llave, base.ahora);
  if (!quien) return json({ error: "Esa llave de la oficina no vale, venció o fue revocada." }, 401, { "www-authenticate": "Bearer" });
  const ctx = { ...base, espacio: quien.espacio, quien: quien.agente_id ? `agente:${quien.agente_id}` : quien.oficio === "dueno" ? "dueno-mcp" : `${quien.oficio}:${quien.nombre}`, nombre: quien.nombre };
  return atender(ctx, quien, HERRAMIENTAS, req);
}
export default { nombre: "mcp", rutas: [] };
