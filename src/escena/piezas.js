// Las piezas de la SEDE, hechas de primitivas: la plataforma de un grupo y el escritorio con su persona.
import * as THREE from "three";
import { GRIS, azar, colorSeguro, malla, mezclar } from "./fabrica.js";

export const Y_PLAZA = 0.12; // la cara de arriba de la plaza
export const Y_SEDE = 0.4; // donde pisan los escritorios
const NOCHE = "#0b1220";
const PIELES = ["#f1c9a5", "#e0ac86", "#c98d62", "#a0694a", "#7a4c33"];
const PELOS = ["#1c1b22", "#3a2a1e", "#5b3a22", "#8a5a2b", "#c9a15a", "#2b2f3a"];

/** La zona de un grupo: un zócalo con su color y una losa oscura encima. */
export function plataformaGrupo(f, g) {
  const apagado = g.dato.activo === false;
  const color = apagado ? GRIS : colorSeguro(g.dato.color);
  const grupo = new THREE.Group();
  const alto = Y_SEDE - Y_PLAZA - 0.04;
  grupo.add(
    malla(f.caja(g.ancho, alto, g.fondo), f.mat(mezclar(color, NOCHE, apagado ? 0.45 : 0.12)), 0, Y_PLAZA + alto / 2, 0),
    malla(
      f.caja(g.ancho - 0.28, 0.04, g.fondo - 0.28),
      f.mat(mezclar(color, NOCHE, apagado ? 0.8 : 0.7)),
      0,
      Y_SEDE - 0.02,
      0,
      { sombra: false },
    ),
  );
  return grupo;
}

/**
 * Un escritorio con su persona. Mira hacia +z (hacia la cámara de partida).
 * @param agente el dato del agente (color, lider, motor, ocupado, espera)
 * @param encendido false si el agente o su grupo están apagados: gris, sin luz, pantalla apagada
 * @returns {{grupo:THREE.Group, animables:Array, alto:number}} `alto` = por dónde va su etiqueta
 */
export function escritorio(f, agente, encendido) {
  const grupo = new THREE.Group();
  const animables = [];
  const lider = !!agente.lider;
  const ancho = lider ? 1.95 : 1.55;
  const ropa = encendido ? colorSeguro(agente.color) : GRIS;
  const piel = encendido ? PIELES[azar(agente.id, PIELES.length)] : "#8a8f99";
  const pelo = encendido ? PELOS[azar(agente.id, PELOS.length, 1)] : "#33373f";

  // La mesa: tablero y dos costados.
  const tablero = f.mat(encendido ? "#b4bed0" : "#59606c");
  const costado = f.mat(encendido ? "#6c778c" : "#40454f");
  grupo.add(
    malla(f.caja(ancho, 0.07, 0.86), tablero, 0, 0.74, 0),
    malla(f.caja(0.06, 0.7, 0.78), costado, -(ancho / 2 - 0.09), 0.35, 0),
    malla(f.caja(0.06, 0.7, 0.78), costado, ancho / 2 - 0.09, 0.35, 0),
  );

  // La pantalla: toda la losa luce cuando está encendida (así se lee desde cualquier lado).
  const ocupado = encendido && !!agente.ocupado;
  const pantalla = !encendido
    ? f.mat("#1a1e27")
    : ocupado
      ? f.mat("#16324a", "#8fd8ff", 1.15)
      : f.mat("#13243a", "#3f78aa", 0.55);
  grupo.add(
    malla(f.caja(0.09, 0.16, 0.09), costado, 0, 0.85, 0.12),
    malla(f.caja(0.66, 0.42, 0.05), pantalla, 0, 1.12, 0.12),
  );

  // La silla y la persona, detrás de la mesa.
  const zp = -0.64;
  grupo.add(malla(f.caja(0.52, 0.62, 0.08), f.mat(encendido ? "#283349" : "#2c3038"), 0, 0.72, zp - 0.3));
  grupo.add(
    malla(f.cilindro(0.19, 0.27, 0.64, 16), f.mat(ropa), 0, 0.76, zp),
    malla(f.esfera(0.19), f.mat(piel), 0, 1.28, zp),
    malla(f.casquete(0.205), f.mat(pelo), 0, 1.3, zp),
  );
  const manos = [-0.17, 0.17].map((x) => malla(f.esfera(0.06), f.mat(piel), x, 0.83, -0.2));
  grupo.add(...manos);
  if (ocupado) animables.push({ tipo: "teclear", objetos: manos, y: 0.83, fase: azar(agente.id, 100) / 10 });

  // Quien lidera: mesa más ancha y un aro dorado en el suelo.
  if (lider) {
    const aro = malla(
      f.aro(1.3, 0.045),
      encendido ? f.mat("#f2c14e", "#f2c14e", 0.7) : f.mat("#6a6658"),
      0,
      0.04,
      -0.25,
      { sombra: false, recibe: false },
    );
    aro.rotation.x = Math.PI / 2;
    grupo.add(aro);
  }

  // Motor por API: un cubo luminoso con antena sobre la mesa.
  if (agente.motor === "api") {
    const x = ancho / 2 - 0.3;
    const luz = encendido ? f.mat("#1f6f66", "#5ef2d6", 1.2) : f.mat("#3b4048");
    const cubo = malla(f.caja(0.2, 0.2, 0.2), luz, x, 0.885, -0.05);
    grupo.add(
      cubo,
      malla(f.cilindro(0.012, 0.012, 0.5, 6), costado, x, 1.23, -0.05),
      malla(f.esfera(0.045), luz, x, 1.5, -0.05),
    );
    if (encendido) animables.push({ tipo: "girar", objetos: [cubo] });
  }

  // Espera tu sí: una gema ámbar sobre la cabeza.
  let alto = 1.72;
  if (agente.espera) {
    const gema = malla(f.gema(0.14), f.mat("#b9770a", "#ffb020", 1.3), 0, 1.86, zp, { recibe: false });
    grupo.add(gema);
    animables.push({ tipo: "flotar", objetos: [gema], y: 1.86, fase: azar(agente.id, 100) / 10 });
    alto = 2.16;
  }
  return { grupo, animables, alto };
}

/** Mueve lo que se mueve. `t` en segundos. Si se pide menos movimiento, no se llama. */
export function animar(animables, t) {
  for (const a of animables) {
    if (a.tipo === "teclear") {
      a.objetos[0].position.y = a.y + Math.max(0, Math.sin(t * 11 + a.fase)) * 0.05;
      a.objetos[1].position.y = a.y + Math.max(0, Math.sin(t * 11 + a.fase + 2.1)) * 0.05;
    } else if (a.tipo === "flotar") {
      a.objetos[0].position.y = a.y + Math.sin(t * 2.2 + a.fase) * 0.07;
      a.objetos[0].rotation.y = t * 1.4 + a.fase;
    } else if (a.tipo === "girar") {
      a.objetos[0].rotation.y = t * 0.9;
    }
  }
}
