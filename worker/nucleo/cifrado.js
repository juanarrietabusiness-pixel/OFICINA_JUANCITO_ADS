// Guardar un secreto ajeno (la llave con que se despierta a un Claude) cifrado, atado a quien pertenece.
const enc = new TextEncoder();
async function llave(secreto, atadoA) {
  const base = await crypto.subtle.importKey("raw", enc.encode(secreto), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: enc.encode("oficina-despertar"), info: enc.encode(atadoA) },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const aB64 = (u8) => btoa(String.fromCharCode(...u8));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function cifrar(secreto, atadoA, texto) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await llave(secreto, atadoA), enc.encode(texto));
  return `${aB64(iv)}.${aB64(new Uint8Array(c))}`;
}
export async function descifrar(secreto, atadoA, guardado) {
  const [iv, c] = guardado.split(".");
  const t = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(iv) }, await llave(secreto, atadoA), deB64(c));
  return new TextDecoder().decode(t);
}
