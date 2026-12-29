// La selección: qué se resalta (cálculo puro, con la regla única `atiende`) y cómo se pinta
// (atenuar lo demás, arcos luminosos del escritorio al cliente y un aro bajo lo elegido).
import * as THREE from "three";
import { atiende } from "../../compartido/campos.js";
import { clave } from "./construir.js";

/**
 * Qué queda encendido con esta selección. Puro: no toca three.
 * @returns {{claves:Set<string>, enlaces:Array<{de:string, a:string}>}} claves 'tipo:id' (o 'muelle')
 */
export function calcularResaltado(oficina, sel) {
  const claves = new Set();
  const enlaces = [];
  if (!sel || !oficina) return { claves, enlaces };
  const agentes = oficina.agentes || [];
  const clientes = oficina.clientes || [];
  const islas = new Set((oficina.islas || []).map((i) => i.id));
  const sitioDe = (c) => (c.isla_id != null && islas.has(c.isla_id) ? clave("isla", c.isla_id) : "muelle");
  const conCliente = (a, c) => {
    claves.add(clave("cliente", c.id));
    claves.add(sitioDe(c));
    return { de: clave("agente", a.id), a: clave("cliente", c.id) };
  };
  claves.add(clave(sel.tipo, sel.id));

  if (sel.tipo === "agente") {
    const a = agentes.find((x) => x.id === sel.id);
    if (a) {
      claves.add(clave("grupo", a.grupo_id));
      for (const c of clientes) if (atiende(a, c)) enlaces.push(conCliente(a, c));
    }
  } else if (sel.tipo === "cliente") {
    const c = clientes.find((x) => x.id === sel.id);
    if (c) {
      claves.add(sitioDe(c));
      for (const a of agentes) {
        if (!atiende(a, c)) continue;
        claves.add(clave("agente", a.id));
        enlaces.push({ de: clave("agente", a.id), a: clave("cliente", c.id) });
      }
    }
  } else if (sel.tipo === "isla") {
    const suyos = clientes.filter((c) => c.isla_id === sel.id);
    for (const c of suyos) claves.add(clave("cliente", c.id));
    for (const a of agentes) {
      if (!suyos.some((c) => atiende(a, c))) continue;
      claves.add(clave("agente", a.id));
      enlaces.push({ de: clave("agente", a.id), a: clave("isla", sel.id) }); // un arco por agente, a la isla
    }
  } else if (sel.tipo === "grupo") {
    for (const a of agentes) {
      if (a.grupo_id !== sel.id) continue;
      claves.add(clave("agente", a.id));
      for (const c of clientes) if (atiende(a, c)) conCliente(a, c); // sin arcos: serían demasiados
    }
  }
  return { claves, enlaces };
}

/** Pinta la selección sobre un modelo. Sus arcos y su aro son suyos: los libera al cambiar. */
export function crearResaltador(escena) {
  const capa = new THREE.Group();
  capa.name = "seleccion";
  escena.add(capa);
  const propios = [];

  function vaciar() {
    for (const x of propios) x.dispose();
    propios.length = 0;
    capa.clear();
  }
  const apuntar = (x) => (propios.push(x), x);

  function arco(desde, hasta, color) {
    const medio = desde.clone().add(hasta).multiplyScalar(0.5);
    medio.y = Math.max(desde.y, hasta.y) + 1.6 + desde.distanceTo(hasta) * 0.22;
    const curva = new THREE.QuadraticBezierCurve3(desde, medio, hasta);
    const geo = apuntar(new THREE.TubeGeometry(curva, 28, 0.05, 6));
    const mat = apuntar(
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, fog: false, toneMapped: false }),
    );
    return new THREE.Mesh(geo, mat);
  }

  /**
   * @param modelo lo que devolvió construir()
   * @param f la fábrica de ese modelo (da la versión atenuada de cada material)
   */
  function aplicar(modelo, f, oficina, sel) {
    vaciar();
    if (!modelo) return;
    const { claves, enlaces } = calcularResaltado(oficina, sel);
    const hay = !!sel;

    // Atenuar lo que no toca. Lo que no tiene clave (suelo, plaza, puentes) se queda como está.
    modelo.raiz.traverse((o) => {
      if (!o.isMesh || !o.userData.clave) return;
      const base = (o.userData.matBase ||= o.material);
      o.material = !hay || claves.has(o.userData.clave) ? base : f.atenuado(base);
    });
    for (const [k, e] of modelo.indice) {
      e.el.classList.toggle("esc-atenuada", hay && !claves.has(k));
      e.el.classList.toggle("esc-resaltada", hay && claves.has(k));
      e.el.classList.toggle("esc-elegida", hay && k === clave(sel.tipo, sel.id));
    }
    if (!hay) return;

    for (const en of enlaces) {
      const de = modelo.indice.get(en.de);
      const a = modelo.indice.get(en.a);
      if (!de || !a) continue; // uno de los dos no se dibuja (oculto)
      const color = new THREE.Color(de.color).lerp(new THREE.Color("#ffffff"), 0.35);
      capa.add(arco(de.ancla, a.ancla, color));
    }

    const elegido = modelo.indice.get(clave(sel.tipo, sel.id));
    if (elegido && elegido.radio > 0) {
      const aro = new THREE.Mesh(
        apuntar(new THREE.TorusGeometry(elegido.radio, 0.05, 8, 64)),
        apuntar(new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false, toneMapped: false })),
      );
      aro.rotation.x = Math.PI / 2;
      aro.position.copy(elegido.base);
      capa.add(aro);
    }
  }

  return {
    aplicar,
    destruir() {
      vaciar();
      capa.removeFromParent();
    },
  };
}
