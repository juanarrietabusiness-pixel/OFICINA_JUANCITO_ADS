// Islas, grupos, agentes y clientes: todo se crea, se oculta, se apaga y se mueve como dato.
import { describe, expect, it } from "vitest";
import { oficina } from "./ayudas/d1.js";
import { atiende } from "../compartido/campos.js";

describe("la oficina de fábrica", () => {
  it("trae 3 islas, 10 clientes, 5 grupos y 13 agentes, 7 encendidos", async () => {
    const o = await oficina();
    const { datos } = await o.pedir("GET", "/api/oficina");
    expect([datos.islas.length, datos.clientes.length, datos.grupos.length, datos.agentes.length]).toEqual([3, 10, 5, 13]);
    expect(datos.agentes.filter((a) => a.activo).map((a) => a.nombre).sort()).toEqual(["CALIDAD", "DISEÑADOR", "ESTRATEGA", "PROGRAMACIÓN", "REDACTOR", "REPARTIDOR", "SUPERVISOR"]);
  });
  it("sin sesión no se entra, y con mala clave tampoco", async () => {
    const o = await oficina();
    expect((await o.pedir("GET", "/api/oficina", undefined, { cookie: "" })).estado).toBe(401);
    expect((await o.pedir("POST", "/api/sesion", { clave: "otra" }, { cookie: "" })).estado).toBe(401);
    expect((await o.pedir("POST", "/api/islas", { nombre: "X" }, { origin: "https://otro.sitio" })).estado).toBe(403);
  });
});

describe("agentes", () => {
  it("se crea uno nuevo sin tocar código, se apaga y se oculta", async () => {
    const o = await oficina();
    const n = await o.pedir("POST", "/api/agentes", { nombre: "PROSPECTOS", grupo_id: "gr_conocimiento", puesto: "Busca clientes", alcance_islas: ["is_servicios", "is_marca"] });
    expect(n.estado).toBe(200);
    expect(n.datos.alcance_islas).toEqual(["is_servicios", "is_marca"]);
    const c = await o.pedir("PATCH", `/api/agentes/${n.datos.id}`, { activo: false, visible: false, version: n.datos.version });
    expect([c.datos.activo, c.datos.visible]).toEqual([false, false]);
  });
  it("dos cambios a la vez no se pisan: el segundo recibe 409", async () => {
    const o = await oficina();
    const a = (await o.pedir("GET", "/api/oficina")).datos.agentes[0];
    expect((await o.pedir("PATCH", `/api/agentes/${a.id}`, { puesto: "uno", version: a.version })).estado).toBe(200);
    expect((await o.pedir("PATCH", `/api/agentes/${a.id}`, { puesto: "dos", version: a.version })).estado).toBe(409);
  });
  it("rechaza un dato desconocido, un grupo que no existe y un nombre vacío", async () => {
    const o = await oficina();
    expect((await o.pedir("POST", "/api/agentes", { nombre: "X", grupo_id: "gr_contenido", sueldo: 3 })).estado).toBe(400);
    expect((await o.pedir("POST", "/api/agentes", { nombre: "X", grupo_id: "gr_noexiste1" })).estado).toBe(400);
    expect((await o.pedir("POST", "/api/agentes", { nombre: " ", grupo_id: "gr_contenido" })).estado).toBe(400);
  });
  it("no se borra un agente con tareas programadas; sin ellas, sí", async () => {
    const o = await oficina();
    await o.pedir("POST", "/api/rutinas", { titulo: "Textos", texto: "Escribe", agente_id: "ag_redactor", cuando: { tipo: "diaria", hora: "09:00" } });
    expect((await o.pedir("DELETE", "/api/agentes/ag_redactor")).estado).toBe(409);
    expect((await o.pedir("DELETE", "/api/agentes/ag_video")).estado).toBe(200);
  });
});

describe("islas y clientes", () => {
  it("mover un cliente de isla cambia quién lo atiende", async () => {
    const o = await oficina();
    const f = (await o.pedir("GET", "/api/oficina")).datos;
    const feria = f.clientes.find((c) => c.id === "cl_feria"), tienda = f.agentes.find((a) => a.id === "ag_tienda");
    expect(atiende(tienda, feria)).toBe(false);
    const m = await o.pedir("PATCH", "/api/clientes/cl_feria", { isla_id: "is_tiendas", tiene_tienda: true, version: feria.version });
    expect(atiende(tienda, m.datos)).toBe(true);
  });
  it("borrar una isla deja a sus clientes sin isla, no los borra", async () => {
    const o = await oficina();
    expect((await o.pedir("DELETE", "/api/islas/is_marca")).estado).toBe(200);
    const f = (await o.pedir("GET", "/api/oficina")).datos;
    expect(f.clientes.length).toBe(10);
    expect(f.clientes.filter((c) => c.isla_id === null).length).toBe(3);
  });
  it("un grupo con agentes no se borra; se deshabilita", async () => {
    const o = await oficina();
    expect((await o.pedir("DELETE", "/api/grupos/gr_contenido")).estado).toBe(409);
    const g = (await o.pedir("GET", "/api/oficina")).datos.grupos.find((x) => x.id === "gr_contenido");
    expect((await o.pedir("PATCH", "/api/grupos/gr_contenido", { activo: false, version: g.version })).datos.activo).toBe(false);
  });
  it("anuncios solo atiende a quien paga publicidad, de cualquier isla", () => {
    const anuncios = { requiere: "publicidad", alcance_islas: [] };
    expect(atiende(anuncios, { activo: true, paga_publicidad: true, isla_id: "is_marca" })).toBe(true);
    expect(atiende(anuncios, { activo: true, paga_publicidad: false, isla_id: "is_tiendas" })).toBe(false);
  });
});
