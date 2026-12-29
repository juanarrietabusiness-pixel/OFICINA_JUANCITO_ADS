// Las piezas de FUERA de la sede: el suelo, la plaza, las islas, el muelle «Sin isla», los clientes y los puentes.
import * as THREE from "three";
import { GRIS, azar, colorSeguro, malla, mezclar } from "./fabrica.js";
import { Y_PLAZA } from "./piezas.js";

export const Y_ISLA = 0.44; // donde pisan los edificios de los clientes
const NOCHE = "#0b1220";

/** El suelo: un disco grande que recibe sombra y una rejilla sutil. */
export function suelo(f, radio) {
  const grupo = new THREE.Group();
  const r = Math.max(radio * 6, 80);
  const disco = malla(
    f.apuntar(new THREE.CircleGeometry(r, 64)),
    f.mat("#0a111e"),
    0,
    0,
    0,
    { sombra: false },
  );
  disco.rotation.x = -Math.PI / 2;
  const paso = 4;
  const lado = Math.ceil((radio * 3) / paso) * paso * 2;
  const rejilla = new THREE.GridHelper(lado, lado / paso, "#1b2a47", "#121c31");
  rejilla.position.y = 0.012;
  rejilla.material.transparent = true;
  rejilla.material.opacity = 0.7;
  f.apuntar(rejilla.geometry);
  f.apuntar(rejilla.material);
  grupo.add(disco, rejilla);
  return grupo;
}

/** La plaza redonda sobre la que se apoya la sede. */
export function plaza(f, radio) {
  return malla(f.cilindro(radio, radio + 0.12, Y_PLAZA, 64), f.mat("#141d30"), 0, Y_PLAZA / 2, 0);
}

/** Una isla de clientes: zócalo redondo con su color y una losa oscura encima. */
export function isla(f, e) {
  const color = colorSeguro(e.dato.color);
  const grupo = new THREE.Group();
  grupo.add(
    malla(f.cilindro(e.radio, e.radio * 0.95, Y_ISLA - 0.04, 56), f.mat(mezclar(color, NOCHE, 0.1)), 0, (Y_ISLA - 0.04) / 2, 0),
    malla(f.cilindro(e.radio - 0.24, e.radio - 0.24, 0.04, 56), f.mat(mezclar(color, NOCHE, 0.7)), 0, Y_ISLA - 0.02, 0, {
      sombra: false,
    }),
  );
  return grupo;
}

/** El muelle «Sin isla»: una tarima cuadrada gris sobre cuatro postes. */
export function muelle(f, e) {
  const grupo = new THREE.Group();
  const lado = e.radio * 1.7;
  grupo.add(
    malla(f.caja(lado, 0.12, lado), f.mat("#5a6373"), 0, Y_ISLA - 0.1, 0),
    malla(f.caja(lado - 0.3, 0.04, lado - 0.3), f.mat("#2c3442"), 0, Y_ISLA - 0.02, 0, { sombra: false }),
  );
  const p = lado / 2 - 0.2;
  for (const [x, z] of [[-p, -p], [p, -p], [-p, p], [p, p]]) {
    grupo.add(malla(f.cilindro(0.12, 0.12, Y_ISLA + 0.3, 10), f.mat("#3b4352"), x, (Y_ISLA + 0.3) / 2 - 0.02, z));
  }
  return grupo;
}

/**
 * Un cliente: un edificio pequeño. Un cartel naranja en la azotea si paga publicidad, un toldo
 * aguamarina delante si tiene tienda. Gris y sin marcas luminosas si no está activo.
 * @returns {{grupo:THREE.Group, alto:number}} `alto` = la altura de su azotea (para arcos y etiqueta)
 */
export function cliente(f, c, colorIsla) {
  const activo = c.activo !== false;
  const base = activo ? mezclar(colorSeguro(colorIsla, "#8793a8"), "#ffffff", 0.28) : GRIS;
  const h = 0.95 + azar(c.id, 5) * 0.16;
  const grupo = new THREE.Group();
  grupo.add(
    malla(f.caja(0.78, h, 0.78), f.mat(base), 0, h / 2, 0),
    malla(f.caja(0.88, 0.08, 0.88), f.mat(mezclar(base, NOCHE, 0.45)), 0, h + 0.04, 0),
    malla(f.caja(0.2, 0.34, 0.03), f.mat(mezclar(base, NOCHE, 0.7)), 0, 0.17, 0.395, { sombra: false }),
  );
  let alto = h + 0.08;
  if (c.tiene_tienda) {
    const toldo = activo ? f.mat("#2fbfa5", "#2fd3b5", 0.35) : f.mat("#5d6570");
    grupo.add(malla(f.caja(0.88, 0.07, 0.3), toldo, 0, 0.5, 0.52));
  }
  if (c.paga_publicidad) {
    const cartel = activo ? f.mat("#e8792e", "#ff8a3d", 0.55) : f.mat("#6b6660");
    grupo.add(
      malla(f.cilindro(0.025, 0.025, 0.34, 6), f.mat("#3b4352"), 0, alto + 0.17, 0),
      malla(f.caja(0.56, 0.3, 0.05), cartel, 0, alto + 0.45, 0),
    );
    alto += 0.6;
  }
  return { grupo, alto };
}

/** Una pasarela con dos barandillas, de `desde` a `hasta` (puntos {x, z} del suelo). */
export function puente(f, p) {
  const dx = p.hasta.x - p.desde.x;
  const dz = p.hasta.z - p.desde.z;
  const largo = Math.round(Math.hypot(dx, dz) * 100) / 100;
  const grupo = new THREE.Group();
  if (largo < 0.05) return grupo;
  const baranda = f.mat("#40507a");
  grupo.add(
    malla(f.caja(largo, 0.1, 1.1), f.mat("#263352"), 0, 0.13, 0),
    malla(f.caja(largo, 0.1, 0.06), baranda, 0, 0.26, 0.52, { sombra: false }),
    malla(f.caja(largo, 0.1, 0.06), baranda, 0, 0.26, -0.52, { sombra: false }),
  );
  grupo.position.set((p.desde.x + p.hasta.x) / 2, 0, (p.desde.z + p.hasta.z) / 2);
  grupo.rotation.y = -Math.atan2(dz, dx);
  return grupo;
}
