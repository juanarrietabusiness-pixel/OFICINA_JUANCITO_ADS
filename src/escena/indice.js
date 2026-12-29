// La escena 3D de la oficina. Se dibuja ENTERA desde los datos, con piezas de three.js hechas a mano.
//
//   const escena = crearEscena(div, { alSeleccionar: (sel) => … });   // sel = {tipo, id} | null
//   escena.poner(oficina);          // cada vez que cambian los datos (reconstruye y libera lo anterior)
//   escena.seleccionar({ tipo: "agente", id: 3 });   // o null; NO llama a alSeleccionar
//   escena.destruir();
//
// Dónde está cada cosa: distribucion.js (posiciones, puro) · piezas*.js (mallas) · construir.js (lo arma) ·
// seleccion.js (resaltar) · camara.js · punteros.js (toque o arrastre) · etiquetas.js · fabrica.js (memoria).
import * as THREE from "three";
import { CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import "./escena.css";
import { crearCamara } from "./camara.js";
import { clave, construir } from "./construir.js";
import { despejar, quitarEtiquetas } from "./etiquetas.js";
import { FONDO, crearFabrica } from "./fabrica.js";
import { animar } from "./piezas.js";
import { escucharToques } from "./punteros.js";
import { crearResaltador } from "./seleccion.js";

const VACIA = { islas: [], clientes: [], grupos: [], agentes: [] };
const nada = { poner() {}, seleccionar() {}, destruir() {} };

export function crearEscena(contenedor, { alSeleccionar } = {}) {
  const raiz = document.createElement("div");
  raiz.className = "esc-raiz";
  contenedor.appendChild(raiz);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch {
    // Sin WebGL (equipo viejo o bloqueado): se dice, y el panel sigue funcionando.
    const aviso = document.createElement("p");
    aviso.className = "esc-aviso";
    aviso.setAttribute("role", "status");
    aviso.textContent = "Este navegador no puede dibujar la oficina en 3D. El resto del panel funciona igual.";
    raiz.appendChild(aviso);
    return { ...nada, destruir: () => raiz.remove() };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute("role", "img");
  renderer.domElement.setAttribute("aria-label", "La oficina en 3D: la sede con los agentes y las islas de clientes");
  raiz.appendChild(renderer.domElement);

  const rotulos = new CSS2DRenderer();
  rotulos.domElement.className = "esc-capa";
  raiz.appendChild(rotulos.domElement);

  const escena = new THREE.Scene();
  escena.background = new THREE.Color(FONDO);
  escena.fog = new THREE.Fog(FONDO, 60, 240);
  escena.add(new THREE.HemisphereLight("#c6d6ff", "#0c1222", 1.25));
  const sol = new THREE.DirectionalLight("#ffffff", 2.1);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.04;
  sol.shadow.radius = 4;
  escena.add(sol, sol.target);

  const menosMovimiento = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const quieto = () => !!menosMovimiento?.matches;
  const cam = crearCamara(raiz, quieto());
  const resaltador = crearResaltador(escena);
  const rayo = new THREE.Raycaster();

  let oficina = VACIA;
  let fabrica = null;
  let modelo = null;
  let sel = null;
  let destruida = false;
  let cuadro = 0;
  let revuelto = true; // algo movió las etiquetas: hay que volver a mirar cuáles se pisan
  let ultimoDespeje = 0;
  cam.controles.addEventListener("change", () => {
    revuelto = true;
  });

  const existe = (s) => !!s && !!modelo && modelo.indice.has(clave(s.tipo, s.id));
  const pintarSeleccion = () => {
    resaltador.aplicar(modelo, fabrica, oficina, sel);
    revuelto = true;
  };

  function desmontar() {
    if (!modelo) return;
    resaltador.aplicar(null);
    quitarEtiquetas(modelo.etiquetas);
    escena.remove(modelo.raiz);
    fabrica.liberar();
    modelo = null;
    fabrica = null;
  }

  function poner(nueva) {
    if (destruida) return;
    oficina = { ...VACIA, ...(nueva || {}) };
    desmontar();
    fabrica = crearFabrica();
    modelo = construir(oficina, fabrica);
    escena.add(modelo.raiz);

    // La luz y la niebla, a la medida de la oficina.
    const r = modelo.radioTotal;
    sol.position.set(r * 0.55, r * 1.5, r * 0.75);
    const s = sol.shadow.camera;
    s.left = s.bottom = -r * 1.1;
    s.right = s.top = r * 1.1;
    s.near = 0.5;
    s.far = r * 4;
    s.updateProjectionMatrix();
    const d = cam.abarcar(r, modelo.contorno);
    escena.fog.near = d * 1.15;
    escena.fog.far = d * 3.4;

    if (!existe(sel)) sel = null; // lo elegido ya no está: se suelta sin avisar (quien manda los datos lo sabe)
    pintarSeleccion();
  }

  function seleccionar(nueva) {
    if (destruida) return;
    sel = nueva && existe(nueva) ? { tipo: nueva.tipo, id: nueva.id } : null;
    pintarSeleccion();
  }

  function elegir(nueva) {
    const igual = (nueva?.tipo ?? null) === (sel?.tipo ?? null) && (nueva?.id ?? null) === (sel?.id ?? null);
    seleccionar(nueva);
    if (!igual || nueva) alSeleccionar?.(sel);
  }

  // Un toque: sobre una etiqueta elige lo suyo; sobre la escena, lo que haya bajo el dedo; en vacío, nada.
  function selDeEtiqueta(objetivo) {
    const el = objetivo instanceof Element ? objetivo.closest(".esc-etq") : null;
    if (!el) return undefined;
    const id = el.dataset.id;
    if (id == null || !modelo) return null;
    const e = [...modelo.indice.values()].find((x) => x.el === el);
    return e ? { tipo: e.tipo, id: e.id } : null;
  }
  const soltarToques = escucharToques(raiz, (objetivo, x, y) => {
    if (!modelo) return;
    const deEtiqueta = selDeEtiqueta(objetivo);
    if (deEtiqueta !== undefined) return elegir(deEtiqueta);
    const caja = renderer.domElement.getBoundingClientRect();
    const punto = new THREE.Vector2(((x - caja.left) / caja.width) * 2 - 1, -((y - caja.top) / caja.height) * 2 + 1);
    rayo.setFromCamera(punto, cam.camara);
    let o = rayo.intersectObject(modelo.raiz, true)[0]?.object || null;
    while (o && !o.userData.sel) o = o.parent;
    elegir(o ? o.userData.sel : null);
  });
  // Con teclado (Tab + Intro) las etiquetas son botones: el clic sin puntero también elige.
  const alClic = (e) => {
    if (e.detail !== 0) return;
    const s = selDeEtiqueta(e.target);
    if (s) elegir(s);
  };
  raiz.addEventListener("click", alClic);

  // Tamaño.
  function medir() {
    const w = raiz.clientWidth;
    const h = raiz.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    rotulos.setSize(w, h);
    cam.medir(w, h);
    revuelto = true;
  }
  const observador = new ResizeObserver(medir);
  observador.observe(raiz);
  medir();

  // El bucle: se para con la pestaña oculta.
  const reloj = new THREE.Clock();
  function pintar() {
    cuadro = 0;
    if (destruida || document.hidden) return;
    cuadro = requestAnimationFrame(pintar);
    cam.actualizar();
    if (modelo && !quieto()) animar(modelo.animables, reloj.getElapsedTime());
    const px = cam.pixelesPorUnidad();
    raiz.classList.toggle("esc-sin-clientes", px < 22);
    raiz.classList.toggle("esc-sin-agentes", px < 15);
    renderer.render(escena, cam.camara);
    rotulos.render(escena, cam.camara);
    const ahora = performance.now();
    if (revuelto && ahora - ultimoDespeje > 120) {
      revuelto = false;
      ultimoDespeje = ahora;
      despejar(rotulos.domElement);
    }
  }
  const alVolver = () => {
    if (!document.hidden && !cuadro) pintar();
  };
  document.addEventListener("visibilitychange", alVolver);
  pintar();

  function destruir() {
    if (destruida) return;
    destruida = true;
    cancelAnimationFrame(cuadro);
    document.removeEventListener("visibilitychange", alVolver);
    raiz.removeEventListener("click", alClic);
    observador.disconnect();
    soltarToques();
    desmontar();
    resaltador.destruir();
    cam.destruir();
    sol.shadow.map?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    raiz.remove();
  }

  return { poner, seleccionar, destruir };
}
