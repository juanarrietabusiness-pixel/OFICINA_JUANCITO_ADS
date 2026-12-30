// Los campos de cada cosa de la oficina, en UN sitio. El servidor valida con esto y la pantalla dibuja el
// formulario con esto: un campo nuevo es una línea aquí.
// tipo: texto | largo | entero | bool | color | opcion | ref | lista | fecha
import { ESFUERZOS, PROVEEDORES_IA } from "./ia.js";

export const MODOS = [
  { valor: "momento", nombre: "Al momento: cada tarea abre su hilo" },
  { valor: "ronda", nombre: "Por rondas: las tareas esperan a su ronda" },
];
export const REQUIERE = [
  { valor: "", nombre: "Cualquier cliente" },
  { valor: "publicidad", nombre: "Solo quien paga publicidad" },
  { valor: "tienda", nombre: "Solo quien tiene sistema de tienda" },
];
export const PRIORIDADES = [
  { valor: "alta", nombre: "Alta" },
  { valor: "media", nombre: "Media" },
  { valor: "baja", nombre: "Baja" },
];
/** El agente que reparte las órdenes del mando. No tiene tarea en Claude: usa la de cada cliente. */
export const REPARTIDOR = "ag_repartidor";
export const COLOR_TAREA = { curso: "azul", pregunta: "oro", espera_ok: "oro", hecha: "verde", fallida: "rojo" };
export const ESTADOS_TAREA = {
  idea: "Idea",
  programada: "Programada",
  espera_previa: "Espera al paso anterior",
  cola: "En cola",
  curso: "En curso",
  pregunta: "Te pregunta",
  espera_ok: "Espera tu sí",
  hecha: "Hecha",
  fallida: "Falló",
  cancelada: "Cancelada",
};
const visible = { tipo: "bool", nombre: "Se ve en la oficina", defecto: true };
const orden = { tipo: "entero", nombre: "Orden", min: 0, max: 9999, defecto: 100 };

export const CAMPOS = {
  islas: {
    nombre: { tipo: "texto", nombre: "Nombre", max: 40, requerido: true },
    descripcion: { tipo: "largo", nombre: "Qué clientes van aquí", max: 300 },
    color: { tipo: "color", nombre: "Color", defecto: "#3B9BFF" },
    orden,
    visible,
  },
  clientes: {
    nombre: { tipo: "texto", nombre: "Nombre", max: 60, requerido: true },
    rubro: { tipo: "texto", nombre: "Rubro", max: 200 },
    isla_id: { tipo: "ref", nombre: "Isla", tabla: "islas", vacio: "Sin isla" },
    calendario_ref: { tipo: "texto", nombre: "Nombre en el calendario", max: 80 },
    paga_publicidad: { tipo: "bool", nombre: "Paga publicidad", defecto: false },
    tiene_tienda: { tipo: "bool", nombre: "Tiene sistema de tienda", defecto: false },
    activo: { tipo: "bool", nombre: "Activo", defecto: true },
    orden,
    visible,
  },
  grupos: {
    nombre: { tipo: "texto", nombre: "Nombre", max: 40, requerido: true },
    descripcion: { tipo: "largo", nombre: "Para qué es", max: 300 },
    color: { tipo: "color", nombre: "Color", defecto: "#3B9BFF" },
    activo: { tipo: "bool", nombre: "Activo", defecto: true },
    orden,
    visible,
  },
  agentes: {
    nombre: { tipo: "texto", nombre: "Nombre", max: 30, requerido: true },
    puesto: { tipo: "texto", nombre: "Puesto", max: 80 },
    grupo_id: { tipo: "ref", nombre: "Grupo", tabla: "grupos", requerido: true },
    hace: { tipo: "largo", nombre: "Qué hace", max: 400 },
    instrucciones: { tipo: "largo", nombre: "Instrucciones fijas", max: 4000 },
    jefe_id: { tipo: "ref", nombre: "Su jefe (quien le delega)", tabla: "agentes", vacio: "Nadie" },
    modo: { tipo: "opcion", nombre: "Cuándo hace sus tareas", opciones: MODOS, defecto: "momento" },
    ronda_texto: { tipo: "largo", nombre: "Qué hace en cada ronda, aunque no tenga tareas", max: 1500 },
    chat_proveedor: { tipo: "opcion", nombre: "IA de pago para chatear", opciones: [{ valor: "", nombre: "La general" }, ...Object.entries(PROVEEDORES_IA).map(([valor, p]) => ({ valor, nombre: p.nombre }))], defecto: "" },
    chat_modelo: { tipo: "texto", nombre: "Modelo del chat (vacío: el general)", max: 60 },
    chat_esfuerzo: { tipo: "opcion", nombre: "Esfuerzo del chat", opciones: [{ valor: "", nombre: "El general" }, ...ESFUERZOS], defecto: "" },
    requiere: { tipo: "opcion", nombre: "A qué clientes atiende", opciones: REQUIERE, defecto: "" },
    alcance_islas: { tipo: "lista", nombre: "Islas que atiende", tabla: "islas", vacio: "Todas las islas" },
    herramientas: { tipo: "largo", nombre: "Herramientas del calendario que usa", max: 600 },
    palabras: { tipo: "largo", nombre: "Palabras que lo llaman (separadas por comas)", max: 400 },
    color: { tipo: "color", nombre: "Color", defecto: "#3B9BFF" },
    lider: { tipo: "bool", nombre: "Lidera su grupo", defecto: false },
    activo: { tipo: "bool", nombre: "Encendido", defecto: true },
    orden,
    visible,
  },
  rutinas: {
    titulo: { tipo: "texto", nombre: "Título", max: 90, requerido: true },
    texto: { tipo: "largo", nombre: "Qué se le pide", max: 3000, requerido: true },
    agente_id: { tipo: "ref", nombre: "Agente", tabla: "agentes", requerido: true },
    cliente_id: { tipo: "ref", nombre: "Cliente", tabla: "clientes", vacio: "Todos los que atiende" },
    cuando: { tipo: "cuando", nombre: "Cuándo", requerido: true },
    prioridad: { tipo: "opcion", nombre: "Prioridad", opciones: PRIORIDADES, defecto: "media" },
    necesita_ok: { tipo: "bool", nombre: "Espera tu sí antes de terminar", defecto: true },
    pausada: { tipo: "bool", nombre: "En pausa", defecto: false },
  },
  tareas: {
    titulo: { tipo: "texto", nombre: "Título", max: 90, requerido: true },
    texto: { tipo: "largo", nombre: "Qué hay que hacer", max: 4000 },
    agente_id: { tipo: "ref", nombre: "Agente", tabla: "agentes", requerido: true },
    cliente_id: { tipo: "ref", nombre: "Cliente", tabla: "clientes", vacio: "Ninguno" },
    prioridad: { tipo: "opcion", nombre: "Prioridad", opciones: PRIORIDADES, defecto: "media" },
    necesita_ok: { tipo: "bool", nombre: "Espera tu sí antes de terminar", defecto: true },
    para: { tipo: "fecha", nombre: "Arranca el" },
    limite: { tipo: "fecha", nombre: "Fecha límite" },
  },
  mensajes: {
    texto: { tipo: "largo", nombre: "Tu pedido", max: 3000, requerido: true },
    cliente_id: { tipo: "ref", nombre: "Cliente", tabla: "clientes", vacio: "Sin cliente" },
  },
};

const plano = (s) => ` ${String(s || "").normalize("NFD").replace(/[\u0300-\u036f'’´`]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
const SOBRA = / (panama|pty|service) $/;
/** Los clientes que nombra un texto. «D'CASA» vale por «D'CASA Panamá». */
export function clientesNombrados(texto, clientes) {
  const t = plano(texto);
  return clientes.filter((c) => [c.nombre, c.calendario_ref].some((n) => {
    const p = plano(n);
    return p.trim() && (t.includes(p) || t.includes(p.replace(SOBRA, " ")));
  }));
}
/** Qué cliente nombra un texto, o null si ninguno o más de uno. */
export function clienteNombrado(texto, clientes) {
  const hay = clientesNombrados(texto, clientes);
  return hay.length === 1 ? hay[0] : null;
}
/** ¿Usa el texto alguna de estas palabras (separadas por comas)? Sin tildes ni mayúsculas, palabras enteras. */
export function nombraA(texto, palabras) {
  const t = plano(texto);
  return String(palabras || "").split(",").some((p) => plano(p).trim() && t.includes(plano(p)));
}
/** ¿Este agente atiende a este cliente? La regla única, para el servidor y la pantalla. */
export function atiende(agente, cliente) {
  if (!agente || !cliente || !cliente.activo) return false;
  if (agente.requiere === "publicidad" && !cliente.paga_publicidad) return false;
  if (agente.requiere === "tienda" && !cliente.tiene_tienda) return false;
  const islas = agente.alcance_islas || [];
  if (islas.length && !islas.includes(cliente.isla_id)) return false;
  return true;
}
/** Todos los que dependen de un jefe, directos o no. Un círculo mal puesto no lo cuelga. */
export function equipoDe(jefeId, agentes) {
  const vistos = new Set([jefeId]), equipo = [];
  for (let nivel = [jefeId]; nivel.length;) {
    const suyos = agentes.filter((a) => nivel.includes(a.jefe_id) && !vistos.has(a.id));
    for (const a of suyos) { vistos.add(a.id); equipo.push(a); }
    nivel = suyos.map((a) => a.id);
  }
  return equipo;
}
