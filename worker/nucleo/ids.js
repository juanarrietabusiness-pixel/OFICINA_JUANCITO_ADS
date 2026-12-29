const ABC = "abcdefghijkmnpqrstuvwxyz23456789";
/** Un id corto y difícil de adivinar, con el prefijo de su tabla (ag_, is_, ta_…). */
export function id(prefijo, largo = 12) {
  const b = crypto.getRandomValues(new Uint8Array(largo));
  let s = "";
  for (const x of b) s += ABC[x % ABC.length];
  return `${prefijo}_${s}`;
}
export function secreto(prefijo, largo = 40) {
  return id(prefijo, largo);
}
export async function huella(texto) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
