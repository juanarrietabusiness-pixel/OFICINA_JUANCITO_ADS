// Horarios de las tareas programadas, en hora de Panamá (UTC-5 todo el año). Puro: lo usan el servidor y la pantalla.
// cuando = { tipo: "diaria" | "laborables" | "semanal" | "mensual", hora: "HH:MM", dias?: [0..6], dia?: 1..31 | -1 }
export const DESFASE_MS = -5 * 3600_000;
export const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

export function partes(ms) {
  const d = new Date(ms + DESFASE_MS);
  return { a: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dia: d.getUTCDay(), h: d.getUTCHours(), min: d.getUTCMinutes() };
}
export const instante = (a, m, d, h = 0, min = 0) => Date.UTC(a, m, d, h, min) - DESFASE_MS;
export function fechaTexto(ms) {
  if (!ms) return "";
  const p = partes(ms), dd = (n) => String(n).padStart(2, "0");
  return `${DIAS[p.dia]} ${p.d}/${p.m + 1} ${dd(p.h)}:${dd(p.min)}`;
}

/** Devuelve el horario limpio, o lanza Error con el motivo en palabras. */
export function validarCuando(c) {
  if (!c || typeof c !== "object") throw new Error("falta decir cuándo.");
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(c.hora || "");
  if (!m) throw new Error("la hora tiene que ser como 09:30.");
  const out = { tipo: c.tipo, hora: c.hora };
  if (c.tipo === "diaria" || c.tipo === "laborables") return out;
  if (c.tipo === "semanal") {
    const dias = [...new Set(c.dias || [])].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
    if (!dias.length) throw new Error("elige al menos un día de la semana.");
    return { ...out, dias };
  }
  if (c.tipo === "mensual") {
    if (!Number.isInteger(c.dia) || (c.dia !== -1 && (c.dia < 1 || c.dia > 31))) throw new Error("el día del mes va de 1 a 31, o «último».");
    return { ...out, dia: c.dia };
  }
  throw new Error("no conozco ese tipo de horario.");
}

function toca(c, p) {
  if (c.tipo === "diaria") return true;
  if (c.tipo === "laborables") return p.dia >= 1 && p.dia <= 5;
  if (c.tipo === "semanal") return c.dias.includes(p.dia);
  const ultimo = new Date(Date.UTC(p.a, p.m + 1, 0)).getUTCDate();
  return c.dia === -1 ? p.d === ultimo : p.d === Math.min(c.dia, ultimo);
}
/** La primera vez que toca DESPUÉS de `desde` (ms). */
export function proxima(c, desde) {
  const [h, min] = c.hora.split(":").map(Number);
  const p0 = partes(desde);
  for (let i = 0; i < 400; i++) {
    const t = instante(p0.a, p0.m, p0.d + i, h, min);
    if (t > desde && toca(c, partes(t))) return t;
  }
  return null;
}
/** Todas las veces que toca entre dos instantes (para pintar el calendario). Con tope. */
export function ocurrencias(c, desde, hasta, tope = 100) {
  const out = [];
  let t = proxima(c, desde - 1);
  while (t !== null && t < hasta && out.length < tope) { out.push(t); t = proxima(c, t); }
  return out;
}
export function describir(c) {
  if (!c) return "";
  if (c.tipo === "diaria") return `todos los días a las ${c.hora}`;
  if (c.tipo === "laborables") return `de lunes a viernes a las ${c.hora}`;
  if (c.tipo === "semanal") return `${c.dias.map((d) => DIAS[d]).join(", ")} a las ${c.hora}`;
  return c.dia === -1 ? `el último día del mes a las ${c.hora}` : `el día ${c.dia} de cada mes a las ${c.hora}`;
}
