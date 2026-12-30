// La distribución de la oficina es cálculo puro: aquí se prueba sin three ni navegador.
import { describe, expect, it } from "vitest";
import { M, columnasPara, distribuir, radioIsla, rejilla } from "../src/escena/distribucion.js";
import { calcularResaltado } from "../src/escena/seleccion.js";

const isla = (id, extra = {}) => ({ id, nombre: "Isla " + id, color: "#3B9BFF", orden: id, visible: true, ...extra });
const cliente = (id, isla_id, extra = {}) => ({
  id, nombre: "Cliente " + id, isla_id, paga_publicidad: false, tiene_tienda: false, activo: true, visible: true, orden: id, ...extra,
});
const grupo = (id, extra = {}) => ({ id, nombre: "Grupo " + id, color: "#35C98E", orden: id, visible: true, activo: true, ...extra });
const agente = (id, grupo_id, extra = {}) => ({
  id, nombre: "Agente " + id, puesto: "", grupo_id, requiere: "", alcance_islas: [], color: "#FF8A3D",
  lider: false, activo: true, visible: true, orden: id, ...extra,
});
const varios = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
const escritorios = (d) => d.grupos.flatMap((g) => g.agentes);

// Dos escritorios no se pisan: el más ancho (el de quien lidera) mide 1,95 y con silla ocupa ~1,9 de fondo.
function sinSolapes(d) {
  const e = escritorios(d);
  for (let i = 0; i < e.length; i++) {
    for (let j = i + 1; j < e.length; j++) {
      const dx = Math.abs(e[i].x - e[j].x);
      const dz = Math.abs(e[i].z - e[j].z);
      if (dx < 2.0 && dz < 2.0) return `se pisan ${e[i].id} y ${e[j].id}`;
    }
  }
  return "";
}

describe("la sede", () => {
  it("una oficina vacía no rompe y da un radio para encuadrar", () => {
    for (const o of [undefined, null, {}, { islas: [], clientes: [], grupos: [], agentes: [] }]) {
      const d = distribuir(o);
      expect(d.grupos).toEqual([]);
      expect(d.islas).toEqual([]);
      expect(d.puentes).toEqual([]);
      expect(d.radioTotal).toBeGreaterThan(0);
    }
  });

  it("la rejilla va de 2 a 3 columnas y crece sola", () => {
    expect(columnasPara(1)).toBe(1);
    expect(columnasPara(2)).toBe(2);
    expect(columnasPara(4)).toBe(2);
    expect(columnasPara(5)).toBe(3);
    expect(columnasPara(12)).toBe(3);
    expect(rejilla(7).filas).toBe(3);
    expect(rejilla(7).sitios).toHaveLength(7);
    expect(rejilla(0).sitios).toHaveLength(0);
  });

  it.each([12, 40])("con %i agentes repartidos en 5 grupos no se pisan los escritorios", (n) => {
    const d = distribuir({ grupos: varios(5, grupo), agentes: varios(n, (i) => agente(i, 1 + (i % 5))) });
    expect(escritorios(d)).toHaveLength(n);
    expect(sinSolapes(d)).toBe("");
  });

  it.each([12, 40])("con %i agentes en UN solo grupo tampoco, y caben en su plataforma", (n) => {
    const d = distribuir({ grupos: [grupo(1)], agentes: varios(n, (i) => agente(i, 1)) });
    expect(sinSolapes(d)).toBe("");
    const g = d.grupos[0];
    for (const a of g.agentes) {
      expect(Math.abs(a.x - g.x)).toBeLessThanOrEqual(g.ancho / 2 - 1);
      expect(Math.abs(a.z - g.z)).toBeLessThanOrEqual(g.fondo / 2 - 1);
    }
  });

  it("las plataformas de los grupos no se montan unas sobre otras", () => {
    const tallas = [1, 3, 9, 14, 2, 6, 0];
    let id = 0;
    const agentes = tallas.flatMap((n, g) => varios(n, () => agente(++id, g + 1)));
    const d = distribuir({ grupos: varios(tallas.length, grupo), agentes });
    expect(d.grupos).toHaveLength(tallas.length);
    for (let i = 0; i < d.grupos.length; i++) {
      for (let j = i + 1; j < d.grupos.length; j++) {
        const a = d.grupos[i];
        const b = d.grupos[j];
        const separadas = Math.abs(a.x - b.x) >= (a.ancho + b.ancho) / 2 + M.entreGrupos - 1e-6
          || Math.abs(a.z - b.z) >= (a.fondo + b.fondo) / 2 + M.entreGrupos - 1e-6;
        expect(separadas, `grupos ${a.id} y ${b.id}`).toBe(true);
      }
    }
    expect(sinSolapes(d)).toBe("");
  });

  it("los grupos ocultos no salen, ni sus agentes; tampoco un agente oculto o sin grupo", () => {
    const d = distribuir({
      grupos: [grupo(1), grupo(2, { visible: false })],
      agentes: [agente(1, 1), agente(2, 2), agente(3, 1, { visible: false }), agente(4, 99)],
    });
    expect(d.grupos.map((g) => g.id)).toEqual([1]);
    expect(escritorios(d).map((a) => a.id)).toEqual([1]);
  });

  it("un agente desactivado no se dibuja, ni un grupo desactivado con los suyos", () => {
    const d = distribuir({ grupos: [grupo(1), grupo(2, { activo: false })], agentes: [agente(1, 1), agente(2, 1, { activo: false }), agente(3, 2)] });
    expect(d.grupos.map((g) => g.id)).toEqual([1]);
    expect(escritorios(d).map((a) => a.id)).toEqual([1]);
  });

  it("respeta el orden y pone delante a quien lidera", () => {
    const d = distribuir({
      grupos: [grupo(1, { orden: 2 }), grupo(2, { orden: 1 })],
      agentes: [agente(1, 1), agente(2, 1, { lider: true }), agente(3, 1)],
    });
    expect(d.grupos.map((g) => g.id)).toEqual([2, 1]);
    expect(d.grupos[1].agentes.map((a) => a.id)).toEqual([2, 1, 3]);
  });
});

describe("el anillo de islas", () => {
  const sede = { grupos: varios(3, grupo), agentes: varios(8, (i) => agente(i, 1 + (i % 3))) };

  it("con 0 islas no hay anillo ni puentes", () => {
    const d = distribuir({ ...sede, islas: [], clientes: [] });
    expect(d.islas).toHaveLength(0);
    expect(d.puentes).toHaveLength(0);
    expect(d.radioTotal).toBeGreaterThanOrEqual(d.radioPlaza);
  });

  it.each([1, 6])("con %i islas: fuera de la sede, sin tocarse y con un puente cada una", (n) => {
    const clientes = varios(n * 4, (i) => cliente(i, 1 + (i % n)));
    const d = distribuir({ ...sede, islas: varios(n, (i) => isla(i)), clientes });
    expect(d.islas).toHaveLength(n);
    expect(d.puentes).toHaveLength(n);
    for (const e of d.islas) {
      expect(Math.hypot(e.x, e.z) - e.radio).toBeGreaterThanOrEqual(d.radioPlaza + 1);
      expect(Math.hypot(e.x, e.z) + e.radio).toBeLessThanOrEqual(d.radioTotal + 1e-6);
      for (const c of e.clientes) expect(Math.hypot(c.x - e.x, c.z - e.z)).toBeLessThanOrEqual(e.radio - 0.5);
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = d.islas[i];
        const b = d.islas[j];
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(a.radio + b.radio + 1);
      }
    }
    for (const p of d.puentes) expect(Math.hypot(p.hasta.x - p.desde.x, p.hasta.z - p.desde.z)).toBeGreaterThan(1);
  });

  it("los edificios de una isla con 30 clientes no se pisan", () => {
    const d = distribuir({ islas: [isla(1)], clientes: varios(30, (i) => cliente(i, 1)) });
    const c = d.islas[0].clientes;
    expect(d.islas[0].radio).toBe(radioIsla(30));
    for (let i = 0; i < c.length; i++) {
      for (let j = i + 1; j < c.length; j++) {
        expect(Math.hypot(c[i].x - c[j].x, c[i].z - c[j].z)).toBeGreaterThan(1.15); // un edificio mide 0,88
      }
    }
  });

  it("los clientes sin isla van al muelle «Sin isla», y solo si hay alguno", () => {
    const con = distribuir({ islas: [isla(1)], clientes: [cliente(1, 1), cliente(2, null), cliente(3, 77)] });
    expect(con.islas).toHaveLength(2);
    expect(con.islas[1].sinIsla).toBe(true);
    expect(con.islas[1].clientes.map((c) => c.id)).toEqual([2, 3]);
    const sin = distribuir({ islas: [isla(1)], clientes: [cliente(1, 1)] });
    expect(sin.islas.some((e) => e.sinIsla)).toBe(false);
  });

  it("una isla oculta no sale, ni sus clientes (tampoco van al muelle); un cliente oculto, tampoco", () => {
    const d = distribuir({
      islas: [isla(1), isla(2, { visible: false })],
      clientes: [cliente(1, 1), cliente(2, 2), cliente(3, 1, { visible: false })],
    });
    expect(d.islas.map((e) => e.id)).toEqual([1]);
    expect(d.islas[0].clientes.map((c) => c.id)).toEqual([1]);
  });
});

describe("qué se resalta al elegir", () => {
  const oficina = {
    islas: [isla(1), isla(2)],
    clientes: [cliente(1, 1, { paga_publicidad: true }), cliente(2, 1), cliente(3, 2), cliente(4, null), cliente(5, 2, { activo: false })],
    grupos: [grupo(1)],
    agentes: [agente(1, 1), agente(2, 1, { requiere: "publicidad" }), agente(3, 1, { alcance_islas: [2] })],
  };

  it("un agente enlaza con los clientes que atiende", () => {
    const todos = calcularResaltado(oficina, { tipo: "agente", id: 1 });
    expect(todos.enlaces.map((e) => e.a)).toEqual(["cliente:1", "cliente:2", "cliente:3", "cliente:4"]);
    expect(todos.claves.has("muelle")).toBe(true);
    const pauta = calcularResaltado(oficina, { tipo: "agente", id: 2 });
    expect(pauta.enlaces).toEqual([{ de: "agente:2", a: "cliente:1" }]);
    expect(pauta.claves.has("isla:1")).toBe(true);
    expect(pauta.claves.has("isla:2")).toBe(false);
  });

  it("un cliente o una isla enlazan con los agentes que los atienden", () => {
    const c = calcularResaltado(oficina, { tipo: "cliente", id: 3 });
    expect(c.enlaces.map((e) => e.de)).toEqual(["agente:1", "agente:3"]);
    const i = calcularResaltado(oficina, { tipo: "isla", id: 1 });
    expect(i.enlaces).toEqual([{ de: "agente:1", a: "isla:1" }, { de: "agente:2", a: "isla:1" }]);
    expect(i.claves.has("cliente:2")).toBe(true);
  });

  it("sin selección no hay nada", () => {
    expect(calcularResaltado(oficina, null).claves.size).toBe(0);
  });
});
