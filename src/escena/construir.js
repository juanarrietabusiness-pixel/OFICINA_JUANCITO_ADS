// Arma la oficina entera a partir de los datos: llama a distribucion.js (dónde) y a las piezas (qué).
// Devuelve el «modelo»: la raíz que se cuelga de la escena, un índice 'tipo:id' → dónde está cada cosa
// (para la selección y los arcos), lo que se anima y las etiquetas.
import * as THREE from "three";
import { distribuir } from "./distribucion.js";
import { crearEtiqueta } from "./etiquetas.js";
import { colorSeguro } from "./fabrica.js";
import { Y_SEDE, escritorio, plataformaGrupo } from "./piezas.js";
import { Y_ISLA, cliente, isla, muelle, plaza, puente, suelo } from "./piezasIslas.js";

export const clave = (tipo, id) => `${tipo}:${id}`;

// Todo lo que cuelga de `obj` queda marcado con su clave (para atenuar) y `obj` con su selección (para el clic).
function marcar(obj, tipo, id) {
  const k = id == null ? tipo : clave(tipo, id);
  if (id != null) obj.userData.sel = { tipo, id };
  obj.traverse((o) => {
    o.userData.clave = k;
  });
  return k;
}

export function construir(oficina, f) {
  const d = distribuir(oficina);
  const raiz = new THREE.Group();
  const indice = new Map();
  const animables = [];
  const etiquetas = [];
  const rotulo = (padre, x, y, z, datos) => {
    const e = crearEtiqueta(datos);
    e.position.set(x, y, z);
    padre.add(e);
    etiquetas.push(e);
    return e.element;
  };

  raiz.add(suelo(f, d.radioTotal));
  if (d.grupos.length) raiz.add(plaza(f, d.radioPlaza));
  for (const p of d.puentes) raiz.add(puente(f, p));

  // La sede: una plataforma por grupo y, dentro, un escritorio por agente.
  for (const g of d.grupos) {
    const grupoActivo = g.dato.activo !== false;
    const color = colorSeguro(g.dato.color);
    const plataforma = plataformaGrupo(f, g);
    plataforma.position.set(g.x, 0, g.z);
    const k = marcar(plataforma, "grupo", g.id);
    const el = rotulo(plataforma, 0, 0.16, g.fondo / 2 + 0.05, {
      tipo: "grupo",
      id: g.id,
      texto: g.dato.nombre,
      color,
      apagado: !grupoActivo,
      titulo: grupoActivo ? "" : "Grupo apagado",
    });
    raiz.add(plataforma);
    indice.set(k, {
      tipo: "grupo",
      id: g.id,
      el,
      color,
      ancla: new THREE.Vector3(g.x, Y_SEDE + 0.1, g.z),
      base: new THREE.Vector3(g.x, Y_SEDE + 0.03, g.z),
      radio: 0,
    });

    for (const a of g.agentes) {
      const encendido = grupoActivo && a.dato.activo !== false;
      const pieza = escritorio(f, a.dato, encendido);
      pieza.grupo.position.set(a.x, Y_SEDE, a.z);
      const ka = marcar(pieza.grupo, "agente", a.id);
      const marcas = [];
      if (a.dato.lider) marcas.push({ clase: "esc-m-lider", titulo: "Lidera su grupo" });
      if (a.dato.motor === "api") marcas.push({ clase: "esc-m-api", titulo: "Trabaja con IA por API" });
      if (a.dato.espera) marcas.push({ clase: "esc-m-espera", titulo: "Espera tu sí" });
      const ela = rotulo(pieza.grupo, 0, pieza.alto, -0.64, {
        tipo: "agente",
        id: a.id,
        texto: a.dato.nombre,
        color: colorSeguro(a.dato.color),
        marcas,
        apagado: !encendido,
        titulo: [a.dato.puesto, encendido ? "" : "Apagado"].filter(Boolean).join(" · "),
      });
      raiz.add(pieza.grupo);
      animables.push(...pieza.animables);
      indice.set(ka, {
        tipo: "agente",
        id: a.id,
        el: ela,
        color: colorSeguro(a.dato.color),
        ancla: new THREE.Vector3(a.x, Y_SEDE + 1.4, a.z + 0.12), // sobre su pantalla
        base: new THREE.Vector3(a.x, Y_SEDE + 0.04, a.z - 0.25),
        radio: 1.5,
      });
    }
  }

  // El anillo: las islas (y el muelle «Sin isla»), con un edificio por cliente.
  for (const e of d.islas) {
    const color = e.sinIsla ? "#8793a8" : colorSeguro(e.dato.color);
    const base = e.sinIsla ? muelle(f, e) : isla(f, e);
    base.position.set(e.x, 0, e.z);
    const k = marcar(base, e.sinIsla ? "muelle" : "isla", e.id);
    // El rótulo flota sobre el centro de la isla, por encima de los de sus clientes (así no se corta en un
    // teléfono, donde las islas de los lados quedan pegadas al borde).
    const el = rotulo(base, 0, Y_ISLA + 2.75, 0, {
      tipo: e.sinIsla ? "muelle" : "isla",
      id: e.sinIsla ? null : e.id,
      texto: e.sinIsla ? "Sin isla" : e.dato.nombre,
      color,
    });
    raiz.add(base);
    indice.set(k, {
      tipo: e.sinIsla ? "muelle" : "isla",
      id: e.id,
      el,
      color,
      ancla: new THREE.Vector3(e.x, Y_ISLA + 0.1, e.z),
      base: new THREE.Vector3(e.x, 0.06, e.z),
      radio: e.radio + 0.35,
    });

    for (const c of e.clientes) {
      const pieza = cliente(f, c.dato, color);
      pieza.grupo.position.set(c.x, Y_ISLA, c.z);
      const kc = marcar(pieza.grupo, "cliente", c.id);
      const marcas = [];
      if (c.dato.paga_publicidad) marcas.push({ clase: "esc-m-publicidad", titulo: "Paga publicidad" });
      if (c.dato.tiene_tienda) marcas.push({ clase: "esc-m-tienda", titulo: "Tiene sistema de tienda" });
      const elc = rotulo(pieza.grupo, 0, pieza.alto + 0.18, 0, {
        tipo: "cliente",
        id: c.id,
        texto: c.dato.nombre,
        color,
        marcas,
        apagado: c.dato.activo === false,
        titulo: c.dato.activo === false ? "Cliente inactivo" : "",
      });
      raiz.add(pieza.grupo);
      indice.set(kc, {
        tipo: "cliente",
        id: c.id,
        el: elc,
        color,
        ancla: new THREE.Vector3(c.x, Y_ISLA + pieza.alto + 0.05, c.z),
        base: new THREE.Vector3(c.x, Y_ISLA + 0.04, c.z),
        radio: 0.72,
      });
    }
  }

  // Lo que la cámara debe meter en pantalla: la plaza y cada isla (con el alto de sus rótulos).
  const contorno = d.islas.map((e) => ({ x: e.x, z: e.z, r: e.radio, alto: Y_ISLA + 3.2 }));
  if (d.grupos.length) contorno.push({ x: 0, z: 0, r: d.radioPlaza, alto: 2.8 });
  return { raiz, indice, animables, etiquetas, radioTotal: d.radioTotal, contorno };
}
