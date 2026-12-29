// Limpia y valida lo que llega contra los campos de compartido/campos.js.
import { Rechazo } from "./respuesta.js";

const COLOR = /^#[0-9a-fA-F]{6}$/;
const ID = /^[a-z]{2,4}_[a-z0-9]{2,40}$/;

function uno(clave, def, v) {
  const mal = (m) => new Rechazo(400, `«${def.nombre}»: ${m}`, { campo: clave });
  const vacio = v === undefined || v === null || v === "";
  switch (def.tipo) {
    case "texto":
    case "largo": {
      if (vacio) { if (def.requerido) throw mal("no puede quedar vacío."); return ""; }
      if (typeof v !== "string") throw mal("tiene que ser un texto.");
      const t = def.tipo === "texto" ? v.replace(/\s+/g, " ").trim() : v.trim();
      if (!t && def.requerido) throw mal("no puede quedar vacío.");
      if (t.length > def.max) throw mal(`le sobran ${t.length - def.max} letras (máximo ${def.max}).`);
      return t;
    }
    case "entero": {
      if (vacio) return def.defecto ?? 0;
      const n = Number(v);
      if (!Number.isInteger(n) || n < def.min || n > def.max) throw mal(`tiene que ser un número entre ${def.min} y ${def.max}.`);
      return n;
    }
    case "bool":
      if (vacio) return def.defecto ? 1 : 0;
      if (v === true || v === 1) return 1;
      if (v === false || v === 0) return 0;
      throw mal("tiene que ser sí o no.");
    case "color":
      if (vacio) return def.defecto || "#3B9BFF";
      if (typeof v !== "string" || !COLOR.test(v)) throw mal("tiene que ser un color como #3B9BFF.");
      return v.toUpperCase();
    case "opcion":
      if (v === undefined || v === null) return def.defecto ?? "";
      if (!def.opciones.some((o) => o.valor === v)) throw mal("no es una de las opciones.");
      return v;
    case "ref":
      if (vacio) { if (def.requerido) throw mal("hay que elegir uno."); return null; }
      if (typeof v !== "string" || !ID.test(v)) throw mal("no es válido.");
      return v;
    case "lista": {
      if (vacio) return "[]";
      if (!Array.isArray(v) || v.length > 50 || v.some((x) => typeof x !== "string" || !ID.test(x))) throw mal("no es una lista válida.");
      return JSON.stringify([...new Set(v)]);
    }
    case "fecha": {
      if (vacio) return null;
      const n = typeof v === "number" ? v : Date.parse(v);
      if (!Number.isFinite(n) || n < 0) throw mal("no es una fecha.");
      return Math.round(n);
    }
    case "cuando":
      return v; // lo valida el módulo de rutinas, que es quien sabe de horarios
    default:
      throw new Error(`tipo de campo desconocido: ${def.tipo}`);
  }
}

/** parcial = true: solo lo que venga (un cambio); false: todo, con sus valores por defecto (una creación). */
export function limpiar(campos, datos, { parcial = false } = {}) {
  const fuera = Object.keys(datos).filter((k) => !(k in campos) && k !== "version");
  if (fuera.length) throw new Rechazo(400, `No conozco este dato: ${fuera.join(", ")}.`);
  const out = {};
  for (const [k, def] of Object.entries(campos)) {
    if (parcial && !(k in datos)) continue;
    out[k] = uno(k, def, datos[k]);
  }
  return out;
}
/** De la fila de la base a lo que sale por la API: las listas vuelven a ser listas y los sí/no, booleanos. */
export function vestir(campos, fila) {
  if (!fila) return fila;
  const o = { ...fila };
  for (const [k, def] of Object.entries(campos)) {
    if (!(k in o)) continue;
    if (def.tipo === "bool") o[k] = !!o[k];
    else if (def.tipo === "lista") { try { o[k] = JSON.parse(o[k] || "[]"); } catch { o[k] = []; } }
    else if (def.tipo === "cuando") { try { o[k] = JSON.parse(o[k] || "null"); } catch { o[k] = null; } }
  }
  return o;
}
