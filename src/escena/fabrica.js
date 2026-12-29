// La fábrica de una construcción: geometrías y materiales COMPARTIDOS (una caja de 0,8 se crea una vez) y
// apuntados para poder liberarlos todos de golpe al reconstruir. Así `poner()` no deja fugas.
import * as THREE from "three";

export const FONDO = "#070B14";
export const GRIS = "#4a5261"; // lo apagado
const cFondo = new THREE.Color(FONDO);

/** Mezcla dos colores (t = 0 → a, 1 → b) y devuelve '#rrggbb'. */
export function mezclar(a, b, t) {
  return "#" + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}

/** Un color de los datos puede venir vacío o mal escrito: nunca debe romper la escena. */
export function colorSeguro(c, defecto = "#3B9BFF") {
  return typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c.trim()) ? c.trim() : defecto;
}

/** Número estable 0..n-1 a partir de un id (para variar pelo, piel o altura sin azar de verdad). */
export function azar(id, n, sal = 0) {
  const s = String(id) + ":" + sal;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % n;
}

export function crearFabrica() {
  const geos = new Map();
  const mats = new Map();
  const tenues = new Map(); // material → su versión atenuada
  const sueltos = new Set();

  const geo = (clave, crear) => {
    let g = geos.get(clave);
    if (!g) geos.set(clave, (g = crear()));
    return g;
  };

  const f = {
    caja: (w, h, d) => geo(`c:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d)),
    cilindro: (rArriba, rAbajo, h, lados = 20) =>
      geo(`y:${rArriba}:${rAbajo}:${h}:${lados}`, () => new THREE.CylinderGeometry(rArriba, rAbajo, h, lados)),
    esfera: (r) => geo(`e:${r}`, () => new THREE.SphereGeometry(r, 18, 12)),
    casquete: (r) => geo(`k:${r}`, () => new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    aro: (r, tubo) => geo(`a:${r}:${tubo}`, () => new THREE.TorusGeometry(r, tubo, 8, 48)),
    gema: (r) => geo(`g:${r}`, () => new THREE.OctahedronGeometry(r)),

    /** Material mate. `luz` = color que emite (pantallas, marcas); sin él, no brilla. */
    mat(color, luz = null, fuerza = 1) {
      const clave = `${color}|${luz}|${fuerza}`;
      let m = mats.get(clave);
      if (!m) {
        m = new THREE.MeshLambertMaterial({ color });
        if (luz) {
          m.emissive = new THREE.Color(luz);
          m.emissiveIntensity = fuerza;
        }
        mats.set(clave, m);
      }
      return m;
    },

    /** La versión atenuada de un material (para lo que no toca la selección). Se crea una vez. */
    atenuado(m) {
      let t = tenues.get(m);
      if (!t) {
        t = m.clone();
        t.color.lerp(cFondo, 0.66);
        if (t.emissive) t.emissive.multiplyScalar(0.18);
        tenues.set(m, t);
      }
      return t;
    },

    /** Apunta algo creado a mano (geometría o material) para liberarlo con lo demás. */
    apuntar(x) {
      sueltos.add(x);
      return x;
    },

    liberar() {
      for (const g of geos.values()) g.dispose();
      for (const m of mats.values()) m.dispose();
      for (const m of tenues.values()) m.dispose();
      for (const x of sueltos) x.dispose();
      geos.clear();
      mats.clear();
      tenues.clear();
      sueltos.clear();
    },

    /** Para pruebas: cuántas cosas hay vivas. */
    cuenta: () => geos.size + mats.size + tenues.size + sueltos.size,
  };
  return f;
}

/** Una malla colocada, con sombras. */
export function malla(geometria, material, x = 0, y = 0, z = 0, { sombra = true, recibe = true } = {}) {
  const m = new THREE.Mesh(geometria, material);
  m.position.set(x, y, z);
  m.castShadow = sombra;
  m.receiveShadow = recibe;
  return m;
}
