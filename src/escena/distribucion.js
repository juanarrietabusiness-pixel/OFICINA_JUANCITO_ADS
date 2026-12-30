// Cálculo PURO de posiciones de la oficina: recibe los datos y devuelve dónde va cada cosa (x, z en el suelo).
// Sin three ni DOM: se prueba con vitest (tests/distribucion.test.js).
//
//   sede (centro): una plataforma rectangular por grupo, con sus escritorios en rejilla
//   anillo: una isla redonda por isla visible, y al final el muelle «Sin isla» si hace falta
//   puentes: de la plaza de la sede al borde de cada isla

export const M = {
  pasoX: 2.7, // de escritorio a escritorio, a lo ancho
  pasoZ: 2.9, // y a lo hondo
  borde: 0.8, // margen de la plataforma de un grupo alrededor de sus escritorios
  entreGrupos: 1.6,
  plaza: 1.2, // lo que sobresale la plaza bajo la sede
  pasoCliente: 0.92, // escala de la espiral de clientes dentro de una isla
  radioIslaMin: 2.6,
  entreIslas: 1.6,
  aireSede: 3.2, // hueco entre la plaza y las islas (lo que mide el puente como mínimo)
};

const num = (v, d = 100) => (Number.isFinite(Number(v)) ? Number(v) : d);
const porOrden = (a, b) =>
  num(a.orden) - num(b.orden) || String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
const visibles = (lista) => (Array.isArray(lista) ? lista : []).filter((x) => x && x.visible !== false).sort(porOrden);

/** Columnas de la rejilla de escritorios de un grupo: 2 o 3, y 4 solo cuando el grupo es muy grande. */
export function columnasPara(n) {
  if (n <= 1) return 1;
  if (n <= 4) return 2;
  if (n <= 18) return 3;
  return 4;
}

/** Tamaño de la plataforma de un grupo y el sitio (local, respecto a su centro) de cada escritorio. */
export function rejilla(n) {
  const cols = columnasPara(n);
  const filas = Math.max(1, Math.ceil(n / cols));
  const sitios = [];
  for (let i = 0; i < n; i++) {
    const f = Math.floor(i / cols);
    const enFila = f === filas - 1 ? n - f * cols : cols; // la última fila, centrada
    const c = i % cols;
    sitios.push({ x: (c - (enFila - 1) / 2) * M.pasoX, z: (f - (filas - 1) / 2) * M.pasoZ });
  }
  return { cols, filas, sitios, ancho: cols * M.pasoX + M.borde, fondo: filas * M.pasoZ + M.borde };
}

// Reparte las plataformas de los grupos en filas («estantes») buscando un conjunto más o menos cuadrado.
function distribuirSede(grupos, agentes) {
  const cajas = grupos.map((g) => {
    const suyos = agentes
      .filter((a) => a.grupo_id === g.id)
      .sort((a, b) => Number(!!b.lider) - Number(!!a.lider) || porOrden(a, b)); // quien lidera, delante
    return { g, suyos, r: rejilla(suyos.length) };
  });
  if (!cajas.length) return { grupos: [], radio: 0 };

  const area = cajas.reduce((s, c) => s + (c.r.ancho + M.entreGrupos) * (c.r.fondo + M.entreGrupos), 0);
  const tope = Math.max(...cajas.map((c) => c.r.ancho), Math.sqrt(area) * 1.3);
  const filas = [];
  let fila = { cajas: [], ancho: 0, fondo: 0 };
  for (const c of cajas) {
    const nuevo = fila.ancho + (fila.cajas.length ? M.entreGrupos : 0) + c.r.ancho;
    if (fila.cajas.length && nuevo > tope + 1e-9) {
      filas.push(fila);
      fila = { cajas: [], ancho: 0, fondo: 0 };
    }
    fila.ancho += (fila.cajas.length ? M.entreGrupos : 0) + c.r.ancho;
    fila.fondo = Math.max(fila.fondo, c.r.fondo);
    fila.cajas.push(c);
  }
  filas.push(fila);

  const fondoTotal = filas.reduce((s, f) => s + f.fondo, 0) + M.entreGrupos * (filas.length - 1);
  const salida = [];
  let z = -fondoTotal / 2;
  let radio = 0;
  for (const f of filas) {
    let x = -f.ancho / 2;
    for (const c of f.cajas) {
      const cx = x + c.r.ancho / 2;
      const cz = z + f.fondo / 2;
      salida.push({
        id: c.g.id,
        dato: c.g,
        x: cx,
        z: cz,
        ancho: c.r.ancho,
        fondo: c.r.fondo,
        agentes: c.suyos.map((a, i) => ({ id: a.id, dato: a, x: cx + c.r.sitios[i].x, z: cz + c.r.sitios[i].z })),
      });
      radio = Math.max(radio, Math.hypot(Math.abs(cx) + c.r.ancho / 2, Math.abs(cz) + c.r.fondo / 2));
      x += c.r.ancho + M.entreGrupos;
    }
    z += f.fondo + M.entreGrupos;
  }
  return { grupos: salida, radio };
}

/** Radio de una isla según cuántos clientes lleva encima. */
export function radioIsla(n) {
  return Math.max(M.radioIslaMin, M.pasoCliente * Math.sqrt(Math.max(n, 1)) + 1.25);
}

// Clientes dentro de una isla: en espiral de girasol (reparto parejo, crece solo). Uno solo va al centro.
function sitiosClientes(n) {
  if (n === 1) return [{ x: 0, z: 0 }];
  const aureo = Math.PI * (3 - Math.sqrt(5));
  const sitios = [];
  for (let i = 0; i < n; i++) {
    const r = M.pasoCliente * Math.sqrt(i + 0.6);
    const a = i * aureo + Math.PI / 2;
    sitios.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
  }
  return sitios;
}

function distribuirAnillo(oficina, radioPlaza) {
  const islas = visibles(oficina.islas);
  const todas = new Set((oficina.islas || []).filter(Boolean).map((i) => i.id));
  const clientes = visibles(oficina.clientes);
  const entradas = islas.map((i) => ({ id: i.id, dato: i, sinIsla: false, suyos: clientes.filter((c) => c.isla_id === i.id) }));
  // «Sin isla»: los que no tienen isla o apuntan a una que ya no existe. Los de una isla OCULTA no se dibujan.
  const sueltos = clientes.filter((c) => c.isla_id == null || !todas.has(c.isla_id));
  if (sueltos.length) entradas.push({ id: null, dato: null, sinIsla: true, suyos: sueltos });
  const n = entradas.length;
  if (!n) return { islas: [], puentes: [], radioAnillo: 0, radioTotal: radioPlaza };

  for (const e of entradas) e.radio = radioIsla(e.suyos.length);
  const rmax = Math.max(...entradas.map((e) => e.radio));
  const porSede = radioPlaza + M.aireSede + rmax;
  const porVecinas = n >= 2 ? (rmax + M.entreIslas / 2) / Math.sin(Math.PI / n) : 0;
  const R = Math.max(porSede, porVecinas);

  const salida = [];
  const puentes = [];
  entradas.forEach((e, i) => {
    const angulo = (n === 1 ? 0 : Math.PI) + (i * 2 * Math.PI) / n; // una sola, a la derecha; dos, a los lados
    const ux = Math.cos(angulo);
    const uz = Math.sin(angulo);
    const x = ux * R;
    const z = uz * R;
    const sitios = sitiosClientes(e.suyos.length);
    salida.push({
      id: e.id,
      dato: e.dato,
      sinIsla: e.sinIsla,
      angulo,
      x,
      z,
      radio: e.radio,
      clientes: e.suyos.map((c, k) => ({ id: c.id, dato: c, x: x + sitios[k].x, z: z + sitios[k].z })),
    });
    puentes.push({
      islaId: e.id,
      desde: { x: ux * (radioPlaza - 0.15), z: uz * (radioPlaza - 0.15) },
      hasta: { x: ux * (R - e.radio + 0.15), z: uz * (R - e.radio + 0.15) },
    });
  });
  return { islas: salida, puentes, radioAnillo: R, radioTotal: R + rmax };
}

/**
 * La oficina entera, en posiciones. Lo oculto (visible === false) no sale, ni lo que cuelga de ello.
 * @returns {{grupos:Array, islas:Array, puentes:Array, radioSede:number, radioPlaza:number, radioAnillo:number, radioTotal:number}}
 */
export function distribuir(oficina = {}) {
  const o = oficina || {};
  const vivos = (l) => visibles(l).filter((x) => x.activo !== false); // lo desactivado no se dibuja
  const grupos = vivos(o.grupos);
  const ids = new Set(grupos.map((g) => g.id));
  const agentes = vivos(o.agentes).filter((a) => ids.has(a.grupo_id));
  const sede = distribuirSede(grupos, agentes);
  const radioPlaza = sede.grupos.length ? sede.radio + M.plaza : 0;
  const anillo = distribuirAnillo(o, radioPlaza);
  return {
    grupos: sede.grupos,
    radioSede: sede.radio,
    radioPlaza,
    islas: anillo.islas,
    puentes: sede.grupos.length ? anillo.puentes : [],
    radioAnillo: anillo.radioAnillo,
    radioTotal: Math.max(anillo.radioTotal, radioPlaza, 6),
  };
}
