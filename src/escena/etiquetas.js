// Etiquetas de texto (HTML sobre la escena, con CSS2DRenderer). Cada una es un <button>: al pulsarla
// selecciona su elemento (lo decide indice.js mirando data-tipo y data-id). El texto va con textContent:
// un nombre de los datos nunca se interpreta como HTML.
import { CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";

/**
 * @param o.tipo 'agente' | 'grupo' | 'isla' | 'cliente' | 'muelle'
 * @param o.id id del elemento (el muelle no tiene: su etiqueta no selecciona nada)
 * @param o.texto el nombre
 * @param o.color color del punto o de la raya (opcional)
 * @param o.marcas lista de {clase, titulo}: puntitos tras el nombre (publicidad, tienda, API, lidera…)
 * @param o.apagado se pinta más tenue
 */
export function crearEtiqueta({ tipo, id = null, texto, color = null, marcas = [], apagado = false, titulo = "" }) {
  const el = document.createElement(id == null ? "span" : "button");
  if (id != null) {
    el.type = "button";
    el.dataset.id = String(id);
  }
  el.dataset.tipo = tipo;
  el.className = `esc-etq esc-etq-${tipo}${apagado ? " esc-apagada" : ""}`;
  if (color) el.style.setProperty("--esc-color", color);
  if (titulo) el.title = titulo;

  if (color && tipo !== "agente" && tipo !== "cliente") {
    const punto = document.createElement("i");
    punto.className = "esc-punto";
    punto.setAttribute("aria-hidden", "true");
    el.appendChild(punto);
  }
  const nombre = document.createElement("span");
  nombre.textContent = String(texto ?? "");
  el.appendChild(nombre);
  for (const m of marcas) {
    const i = document.createElement("i");
    i.className = `esc-marca ${m.clase}`;
    i.title = m.titulo;
    i.setAttribute("role", "img");
    i.setAttribute("aria-label", m.titulo);
    el.appendChild(i);
  }

  const objeto = new CSS2DObject(el);
  objeto.center.set(0.5, 1); // el punto 3D queda en el centro del borde de abajo
  return objeto;
}

/** Quita del DOM las etiquetas de una construcción (CSS2DObject no lo hace si se suelta a su padre). */
export function quitarEtiquetas(lista) {
  for (const o of lista) {
    o.removeFromParent();
    o.element.remove();
  }
  lista.length = 0;
}

// Quién gana cuando dos etiquetas se pisan: lo elegido; luego lo que la selección resalta (los clientes de
// un agente importan más que el rótulo de su isla); los rótulos de isla y grupo; los agentes; los clientes.
function prioridad(el) {
  const c = el.classList;
  if (c.contains("esc-elegida")) return 0;
  const rotulo = c.contains("esc-etq-isla") || c.contains("esc-etq-grupo") || c.contains("esc-etq-muelle");
  if (c.contains("esc-resaltada") && !rotulo) return 1;
  if (rotulo) return 2;
  return c.contains("esc-etq-agente") ? 3 : 4;
}

/** Esconde (sin quitar) las etiquetas que quedarían encima de otra más importante. */
export function despejar(capa) {
  const vivas = [];
  for (const el of capa.querySelectorAll(".esc-etq")) {
    const r = el.getBoundingClientRect(); // una escondida con visibility sigue midiendo; con display, no
    if (!r.width) el.classList.remove("esc-tapada");
    else vivas.push({ el, r, p: prioridad(el) });
  }
  vivas.sort((a, b) => a.p - b.p); // estable: a igual prioridad manda el orden del DOM (no parpadea)
  const puestas = [];
  for (const v of vivas) {
    const pisa = puestas.some(
      (o) => v.r.left < o.right + 3 && v.r.right > o.left - 3 && v.r.top < o.bottom + 2 && v.r.bottom > o.top - 2,
    );
    v.el.classList.toggle("esc-tapada", pisa);
    if (!pisa) puestas.push(v.r);
  }
}
