// Hablar con la oficina. Un fallo llega como Error con el motivo en palabras.
export async function api(metodo, ruta, cuerpo) {
  let r;
  try {
    r = await fetch(ruta, { method: metodo, headers: cuerpo === undefined ? {} : { "content-type": "application/json" }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), signal: AbortSignal.timeout(75_000) });
  } catch {
    throw new Error("No hay conexión con la oficina. Inténtalo otra vez.");
  }
  let datos = null;
  try { datos = await r.json(); } catch { /* sin cuerpo */ }
  if (!r.ok) {
    const e = new Error(datos?.error || `La oficina contestó ${r.status}.`);
    e.estado = r.status;
    throw e;
  }
  return datos;
}
