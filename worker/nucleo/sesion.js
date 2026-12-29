// La sesión del panel: una cookie firmada (HMAC). Por ahora entra una sola persona, con la clave CLAVE_ADMIN.
// El espacio va dentro de la sesión: el día que entren las empresas de los clientes, cada una trae el suyo.
import { Rechazo } from "./respuesta.js";

const NOMBRE = "ofi_sesion";
const DURA_MS = 30 * 24 * 3600_000;
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function firmar(secreto, texto) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", k, enc.encode(texto)));
}
function iguales(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function secretoDe(env) {
  if (!env.SECRETO_SESION || env.SECRETO_SESION.length < 24) throw new Rechazo(503, "Falta configurar SECRETO_SESION en el Worker.");
  return env.SECRETO_SESION;
}
export async function entrar(env, clave, ahora) {
  if (!env.CLAVE_ADMIN || env.CLAVE_ADMIN.length < 10) throw new Rechazo(503, "Falta configurar CLAVE_ADMIN en el Worker.");
  const a = await firmar(secretoDe(env), `clave:${clave || ""}`);
  const b = await firmar(secretoDe(env), `clave:${env.CLAVE_ADMIN}`);
  if (!iguales(a, b)) throw new Rechazo(401, "Esa no es la clave.");
  const carga = `${env.ESPACIO || "agencia"}.${ahora + DURA_MS}`;
  const valor = `${carga}.${await firmar(secretoDe(env), carga)}`;
  return `${NOMBRE}=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DURA_MS / 1000}`;
}
export const salir = () => `${NOMBRE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function leer(env, req, ahora) {
  const m = new RegExp(`(?:^|; )${NOMBRE}=([^;]+)`).exec(req.headers.get("cookie") || "");
  if (!m) return null;
  const [espacio, vence, firma] = m[1].split(".");
  if (!espacio || !vence || !firma || Number(vence) < ahora) return null;
  if (!iguales(firma, await firmar(secretoDe(env), `${espacio}.${vence}`))) return null;
  return { espacio, quien: "dueno" };
}
/** Una escritura desde el navegador tiene que venir de esta misma oficina. */
export function mismoOrigen(req) {
  const o = req.headers.get("origin");
  return !o || o === new URL(req.url).origin;
}
