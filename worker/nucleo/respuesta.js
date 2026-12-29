// Respuestas y rechazos. Un Rechazo ES una respuesta: dice qué pasó y qué hacer en su lugar.
export class Rechazo extends Error {
  constructor(estado, mensaje, extra = {}) {
    super(mensaje);
    this.estado = estado;
    this.extra = extra;
  }
}
export const noEncontrado = (que = "Eso") => new Rechazo(404, `${que} no existe o ya no está.`);
export const cambio = () =>
  new Rechazo(409, "Otra persona o un agente lo cambió mientras lo mirabas. Vuelve a abrirlo y repite el cambio.");

const CABECERAS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
};
export function json(datos, estado = 200, cabeceras = {}) {
  return new Response(JSON.stringify(datos), { status: estado, headers: { ...CABECERAS, ...cabeceras } });
}
export function deError(e) {
  if (e instanceof Rechazo) return json({ error: e.message, ...e.extra }, e.estado);
  console.error("error", e?.stack || e);
  return json({ error: "Algo falló dentro de la oficina. Inténtalo otra vez." }, 500);
}
/** Lee el cuerpo JSON con tope: nada se corta en silencio, lo largo se rechaza entero. */
export async function cuerpo(req, tope = 64_000) {
  const texto = await req.text();
  if (texto.length > tope) throw new Rechazo(413, "Lo que mandaste es demasiado largo.");
  if (!texto) return {};
  try {
    const d = JSON.parse(texto);
    if (d && typeof d === "object" && !Array.isArray(d)) return d;
  } catch { /* cae abajo */ }
  throw new Rechazo(400, "No pude leer lo que mandaste.");
}
