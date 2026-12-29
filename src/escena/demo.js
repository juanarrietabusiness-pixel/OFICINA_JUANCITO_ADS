// Página suelta para ver la escena con datos de ejemplo (inventados): npx vite → /src/escena/demo.html
// Con ?n=40 pone 40 agentes; con ?vacia, una oficina sin nada.
import { crearEscena } from "./indice.js";

const islas = [
  { id: 1, nombre: "Tiendas", color: "#3B9BFF", orden: 1, visible: true },
  { id: 2, nombre: "Marca personal", color: "#C77DFF", orden: 2, visible: true },
  { id: 3, nombre: "Servicios", color: "#35C98E", orden: 3, visible: true },
  { id: 4, nombre: "Oculta", color: "#ff0000", orden: 4, visible: false },
];
const cl = (id, nombre, isla_id, paga_publicidad = false, tiene_tienda = false, activo = true) => ({
  id, nombre, isla_id, paga_publicidad, tiene_tienda, activo, visible: true, orden: id,
});
const clientes = [
  cl(1, "Pañalera Luna", 1, true, true),
  cl(2, "Casa Roble", 1, true, true),
  cl(3, "Mi Tiendita", 1, false, true),
  cl(4, "Zapatos Alfa", 1, false, true, false),
  cl(5, "Dra. Beta", 2, true),
  cl(6, "Coach Zeta", 2),
  cl(7, "Chef Gamma", 2, false, false, false),
  cl(8, "Taller Delta", 3, true),
  cl(9, "Clínica Omega", 3),
  cl(10, "Estudio Kappa", null),
  cl(11, "No se ve", 4),
];
const grupos = [
  { id: 1, nombre: "Dirección", color: "#F2C14E", orden: 1, visible: true, activo: true },
  { id: 2, nombre: "Contenido", color: "#3B9BFF", orden: 2, visible: true, activo: true },
  { id: 3, nombre: "Publicidad", color: "#FF8A3D", orden: 3, visible: true, activo: true },
  { id: 4, nombre: "Datos", color: "#35C98E", orden: 4, visible: true, activo: true },
  { id: 5, nombre: "Prospección", color: "#C77DFF", orden: 5, visible: true, activo: false },
];
const ag = (id, nombre, puesto, grupo_id, color, extra = {}) => ({
  id, nombre, puesto, grupo_id, motor: "visita", requiere: "", alcance_islas: [], color,
  lider: false, activo: true, visible: true, orden: id, ...extra,
});
const agentes = [
  ag(1, "Dimas", "Coordinador", 1, "#F2C14E", { lider: true }),
  ag(2, "Nora", "Calendario", 2, "#3B9BFF", { lider: true, ocupado: true }),
  ag(3, "Iker", "Diseño", 2, "#5CC8FF", { ocupado: true }),
  ag(4, "Vera", "Guiones", 2, "#7AA2FF", { espera: true }),
  ag(5, "Tomás", "Video", 2, "#4F7BFF", { activo: false }),
  ag(6, "Pau", "Historias", 2, "#88B8FF", { motor: "api" }),
  ag(7, "Ada", "Campañas", 3, "#FF8A3D", { lider: true, requiere: "publicidad", ocupado: true }),
  ag(8, "Rui", "Métricas de anuncios", 3, "#FFA95E", { requiere: "publicidad", motor: "api" }),
  ag(9, "Mila", "Informes", 4, "#35C98E", { lider: true }),
  ag(10, "Odín", "Tiendas", 4, "#5FD9A8", { requiere: "tienda", alcance_islas: [1] }),
  ag(11, "Sol", "Buscar prospectos", 5, "#C77DFF", { alcance_islas: [2, 3] }),
  ag(12, "Leo", "Competencia", 5, "#D59BFF", { motor: "api", alcance_islas: [2, 3] }),
];

const q = new URLSearchParams(location.search);
const n = Number(q.get("n")) || 0;
const colores = ["#3B9BFF", "#FF8A3D", "#35C98E", "#C77DFF", "#F2C14E"];
for (let i = agentes.length + 1; i <= n; i++) {
  agentes.push(ag(i, "Agente " + i, "Extra", 1 + (i % 5), colores[i % 5], { ocupado: i % 4 === 0 }));
}
const oficina = q.has("vacia") ? { islas: [], clientes: [], grupos: [], agentes: [] } : { islas, clientes, grupos, agentes };

const estado = document.getElementById("estado");
const escena = crearEscena(document.getElementById("escena"), {
  alSeleccionar(sel) {
    window.__sel = sel;
    estado.textContent = sel ? `Elegido: ${sel.tipo} ${sel.id}` : "Nada elegido";
  },
});
escena.poner(oficina);
// Para probar a mano o con Playwright desde la consola.
window.__escena = escena;
window.__oficina = oficina;
