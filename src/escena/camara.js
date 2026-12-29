// La cámara y sus controles: órbita con ratón o dedo, con topes (no pasa bajo el suelo ni se pierde lejos)
// y un encuadre que mete la oficina entera según el tamaño del contenedor.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const CAMPO = 36; // grados, en vertical
const rad = THREE.MathUtils.degToRad;

/**
 * @param elemento el que recibe los gestos (la raíz de la escena: así un arrastre que empieza sobre una
 *                 etiqueta también gira la cámara)
 * @param sinInercia true con «reducir movimiento»
 */
export function crearCamara(elemento, sinInercia) {
  const camara = new THREE.PerspectiveCamera(CAMPO, 1, 0.5, 4000);
  const controles = new OrbitControls(camara, elemento);
  controles.enableDamping = !sinInercia;
  controles.dampingFactor = 0.09;
  controles.minPolarAngle = 0.12;
  controles.maxPolarAngle = Math.PI * 0.455; // nunca a ras ni por debajo del suelo
  controles.screenSpacePanning = false; // desplazar = moverse sobre el suelo
  controles.zoomToCursor = true;
  controles.minDistance = 5;

  let tocada = false; // en cuanto la persona mueve la cámara, ya no se reencuadra sola
  let radio = 10;
  let contorno = [{ x: 0, z: 0, r: 10, alto: 3 }]; // círculos {x, z, r, alto} que deben caber en pantalla
  let ancho = 1;
  let alto = 1;
  controles.addEventListener("start", () => {
    tocada = true;
  });
  // El punto de mira no se sale de la oficina.
  controles.addEventListener("change", () => {
    const t = controles.target;
    const lejos = Math.hypot(t.x, t.z);
    if (lejos > radio) t.multiplyScalar(radio / lejos);
    t.y = 0;
  });

  const punto = new THREE.Vector3();
  function colocar(d, elevacion, azimut) {
    camara.position.set(
      Math.sin(azimut) * Math.cos(elevacion) * d,
      Math.sin(elevacion) * d,
      Math.cos(azimut) * Math.cos(elevacion) * d,
    );
    camara.lookAt(0, 0, 0);
    camara.updateMatrixWorld();
  }

  // ¿Cabe la oficina (cada círculo del contorno, y lo que levanta del suelo) dejando sitio a los rótulos?
  function cabe() {
    const mx = 1 - (2 * (ancho < 560 ? 34 : 40)) / ancho;
    const arriba = 1 - (2 * 46) / alto;
    const abajo = -1 + (2 * 22) / alto;
    for (const c of contorno) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        for (const y of [0, c.alto]) {
          punto.set(c.x + Math.cos(a) * c.r, y, c.z + Math.sin(a) * c.r).project(camara);
          if (Math.abs(punto.x) > mx || punto.y > arriba || punto.y < abajo) return false;
        }
      }
    }
    return true;
  }

  // La distancia más corta desde la que cabe todo, mirando con esa elevación y ese giro (por bisección).
  function distancia(elevacion, azimut) {
    let cerca = radio * 0.4;
    let lejos = radio * 12;
    for (let i = 0; i < 20; i++) {
      const d = (cerca + lejos) / 2;
      colocar(d, elevacion, azimut);
      if (cabe()) lejos = d;
      else cerca = d;
    }
    return lejos;
  }

  // Desde dónde se mira al empezar: más desde arriba cuanto más alto es el contenedor (un teléfono de pie),
  // y con el giro que deja la oficina más grande (con 4 islas, por ejemplo, en diagonal caben mejor).
  function vista() {
    const seno = THREE.MathUtils.clamp((0.95 * alto) / ancho, Math.sin(rad(36)), Math.sin(rad(62)));
    const elevacion = Math.asin(seno);
    let mejor = { elevacion, azimut: rad(-18), d: distancia(elevacion, rad(-18)) };
    for (const paso of [15, -15, 30, -30, 45, -45]) {
      const azimut = rad(-18 + paso);
      const d = distancia(elevacion, azimut);
      if (d < mejor.d * 0.96) mejor = { elevacion, azimut, d };
    }
    return mejor;
  }

  // Recalcula el encuadre y los topes. Solo MUEVE la cámara si la persona no la ha tocado.
  function ajustar() {
    camara.updateProjectionMatrix();
    const donde = camara.position.clone();
    const giro = camara.quaternion.clone();
    const { elevacion, azimut, d } = vista();
    controles.maxDistance = d * 1.6;
    camara.far = d * 12;
    camara.updateProjectionMatrix();
    if (tocada) {
      camara.position.copy(donde);
      camara.quaternion.copy(giro);
      camara.updateMatrixWorld();
    } else {
      controles.target.set(0, 0, 0);
      colocar(d, elevacion, azimut);
    }
    controles.update();
    return d;
  }

  return {
    camara,
    controles,
    /** Tamaño nuevo del contenedor. */
    medir(w, h) {
      ancho = Math.max(1, w);
      alto = Math.max(1, h);
      camara.aspect = ancho / alto;
      ajustar();
    },
    /** La oficina cambió de tamaño (más islas, más agentes). Devuelve la distancia de encuadre. */
    abarcar(r, circulos) {
      radio = Math.max(6, r);
      contorno = circulos?.length ? circulos : [{ x: 0, z: 0, r: radio, alto: 3 }];
      return ajustar();
    },
    /** Píxeles que ocupa en pantalla una unidad del suelo en el punto de mira (para ocultar etiquetas). */
    pixelesPorUnidad() {
      const d = camara.position.distanceTo(controles.target);
      return alto / (2 * d * Math.tan(rad(CAMPO) / 2));
    },
    actualizar: () => controles.update(),
    destruir: () => controles.dispose(),
  };
}
