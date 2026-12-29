// El camino de una tarea: rutina → cola → una sesión la toma → entrega → tu sí → vuelve → hecha. Y por MCP.
import { describe, expect, it } from "vitest";
import { oficina } from "./ayudas/d1.js";
import { proxima, ocurrencias, describir, instante, validarCuando } from "../compartido/horario.js";

const HORA = 3600_000;
async function conLlave(o, agente_id) {
  return (await o.pedir("POST", "/api/llaves", { agente_id, nombre: "prueba" })).datos.llave;
}

describe("horarios (hora de Panamá)", () => {
  const lunes9 = instante(2026, 11, 28, 9, 0); // lunes 28 dic 2026, 9:00 en Panamá
  it("diaria, semanal y mensual caen donde deben", () => {
    expect(proxima({ tipo: "diaria", hora: "09:00" }, lunes9)).toBe(instante(2026, 11, 29, 9, 0));
    expect(proxima({ tipo: "semanal", hora: "08:30", dias: [3] }, lunes9)).toBe(instante(2026, 11, 30, 8, 30));
    expect(proxima({ tipo: "mensual", hora: "07:00", dia: -1 }, lunes9)).toBe(instante(2026, 11, 31, 7, 0));
    expect(proxima({ tipo: "mensual", hora: "07:00", dia: 31 }, instante(2027, 1, 1))).toBe(instante(2027, 1, 28, 7, 0));
    expect(proxima({ tipo: "laborables", hora: "09:00" }, instante(2027, 0, 1, 10))).toBe(instante(2027, 0, 4, 9, 0));
  });
  it("lista las veces de una semana y se describe en palabras", () => {
    expect(ocurrencias({ tipo: "semanal", hora: "09:00", dias: [1, 3] }, lunes9, lunes9 + 7 * 24 * HORA).length).toBe(2);
    expect(describir({ tipo: "semanal", hora: "09:00", dias: [1, 3] })).toBe("lunes, miércoles a las 09:00");
    expect(() => validarCuando({ tipo: "semanal", hora: "9:00", dias: [1] })).toThrow();
  });
});

describe("tareas programadas", () => {
  it("el reloj deja UNA tarea cuando toca, aunque la oficina haya estado caída días", async () => {
    const o = await oficina();
    const r = await o.pedir("POST", "/api/rutinas", { titulo: "Textos de D'CASA", texto: "Escribe los textos", agente_id: "ag_redactor", cliente_id: "cl_dcasa", cuando: { tipo: "diaria", hora: "09:00" } });
    expect(r.datos.proxima).toBeGreaterThan(o.ahora);
    expect((await o.reloj()).rutinas).toBe(0);
    o.ahora += 5 * 24 * HORA;
    expect((await o.reloj()).rutinas).toBe(1);
    expect((await o.reloj()).rutinas).toBe(0);
    expect((await o.pedir("GET", "/api/tareas?estado=cola")).datos.length).toBe(1);
  });
  it("la rutina de un agente apagado no corre", async () => {
    const o = await oficina();
    await o.pedir("POST", "/api/rutinas", { titulo: "Reel", texto: "Haz un reel", agente_id: "ag_video", cuando: { tipo: "diaria", hora: "09:00" } });
    o.ahora += 24 * HORA;
    expect((await o.reloj()).rutinas).toBe(0);
  });
});

describe("un agente trabaja por MCP", () => {
  it("mi_turno → tomar → entregar deja la tarea esperando tu sí; con el sí vuelve a su cola y la termina", async () => {
    const o = await oficina();
    const llave = await conLlave(o, "ag_redactor");
    const t = (await o.pedir("POST", "/api/tareas", { titulo: "Textos de enero", texto: "Escribe", agente_id: "ag_redactor", cliente_id: "cl_dcasa" })).datos;
    const turno = await o.mcp(llave, "mi_turno");
    expect(turno.pasos[0].argumentos.tarea_id).toBe(t.id);
    expect(turno.pasos[0].cliente.en_el_calendario).toBe("D'CASA Panamá");
    const tomada = await o.mcp(llave, "tomar_tarea", { tarea_id: t.id });
    expect(tomada.clave).toMatch(/^res_/);
    expect(tomada.pedido_del_dueno).toBe("Escribe");
    // Otra sesión del mismo agente no puede tomarla ni entregarla sin la clave.
    expect((await o.mcp(llave, "tomar_tarea", { tarea_id: t.id })).error).toBe(true);
    expect((await o.mcp(llave, "entregar_tarea", { tarea_id: t.id, clave: "res_falsa", resultado: "x" })).error).toBe(true);
    await o.mcp(llave, "entregar_tarea", { tarea_id: t.id, clave: tomada.clave, resultado: "Quedaron 12 textos en borrador." });
    const ap = (await o.pedir("GET", "/api/aprobaciones")).datos;
    expect(ap.length).toBe(1);
    expect((await o.pedir("GET", "/api/oficina")).datos.esperan_tu_si).toBe(1);
    expect((await o.mcp(llave, "mi_turno")).pasos).toEqual([]);
    const d = await o.pedir("POST", `/api/aprobaciones/${ap[0].id}/decidir`, { decision: "si", nota: "Dale" });
    expect(d.datos.despertar.desperto).toBe(false);
    expect((await o.pedir("POST", `/api/aprobaciones/${ap[0].id}/decidir`, { decision: "no" })).estado).toBe(409);
    const turno2 = await o.mcp(llave, "mi_turno");
    expect(turno2.pasos[0].ya_tiene_el_si).toContain("Dale");
    const t2 = await o.mcp(llave, "tomar_tarea", { tarea_id: t.id });
    await o.mcp(llave, "entregar_tarea", { tarea_id: t.id, clave: t2.clave, resultado: "Programado." });
    expect((await o.pedir("GET", "/api/tareas?estado=hecha")).datos[0].resultado).toBe("Programado.");
  });
  it("un «no» cancela la tarea; un agente no ve las de otro ni las herramientas del dueño", async () => {
    const o = await oficina();
    const [redactor, calidad] = [await conLlave(o, "ag_redactor"), await conLlave(o, "ag_calidad")];
    const t = (await o.pedir("POST", "/api/tareas", { titulo: "A", agente_id: "ag_redactor" })).datos;
    expect((await o.mcp(calidad, "mi_turno")).pasos).toEqual([]);
    expect((await o.mcp(calidad, "tomar_tarea", { tarea_id: t.id })).error).toBe(true);
    expect((await o.mcp(calidad, "crear_tarea", { agente: "REDACTOR", titulo: "x", texto: "y" })).error).toBe(true);
    const k = await o.mcp(redactor, "tomar_tarea", { tarea_id: t.id });
    await o.mcp(redactor, "entregar_tarea", { tarea_id: t.id, clave: k.clave, resultado: "listo" });
    const ap = (await o.pedir("GET", "/api/aprobaciones")).datos[0];
    await o.pedir("POST", `/api/aprobaciones/${ap.id}/decidir`, { decision: "no", nota: "No va" });
    expect((await o.pedir("GET", "/api/tareas?estado=cancelada")).datos.length).toBe(1);
  });
  it("una reserva vencida devuelve la tarea a la cola; un agente apagado no recibe turno", async () => {
    const o = await oficina();
    const llave = await conLlave(o, "ag_redactor");
    const t = (await o.pedir("POST", "/api/tareas", { titulo: "A", agente_id: "ag_redactor" })).datos;
    await o.mcp(llave, "tomar_tarea", { tarea_id: t.id });
    o.ahora += 5 * HORA;
    expect((await o.reloj()).tareas).toBe(1);
    expect((await o.mcp(llave, "mi_turno")).pasos.length).toBe(1);
    const a = (await o.pedir("GET", "/api/oficina")).datos.agentes.find((x) => x.id === "ag_redactor");
    await o.pedir("PATCH", "/api/agentes/ag_redactor", { activo: false, version: a.version });
    expect((await o.mcp(llave, "mi_turno")).nota).toContain("apagado");
  });
  it("la llave del dueño maneja la oficina; una llave revocada o inventada no entra", async () => {
    const o = await oficina();
    const dueno = (await o.pedir("POST", "/api/llaves", { nombre: "Mi Claude" })).datos;
    const v = await o.mcp(dueno.llave, "ver_oficina");
    expect(v.grupos.length).toBe(5);
    const c = await o.mcp(dueno.llave, "crear_tarea", { agente: "redactor", titulo: "Textos", texto: "Escribe", cliente: "MIDA PTY" });
    expect(c.tarea_id).toMatch(/^ta_/);
    await o.mcp(dueno.llave, "mover_cliente", { cliente: "Feria del Lente", isla: "Tiendas con sistema" });
    expect((await o.pedir("GET", "/api/oficina")).datos.clientes.find((x) => x.id === "cl_feria").isla_id).toBe("is_tiendas");
    expect((await o.mcp(dueno.llave, "crear_tarea", { agente: "REDACTOR", titulo: "x", texto: "y", colado: 1 })).error).toBe(true);
    await o.pedir("DELETE", `/api/llaves/${dueno.id}`);
    expect((await o.mcp(dueno.llave, "ver_oficina")).estado).toBe(401);
    expect((await o.mcp("ofi_" + "a".repeat(40), "ver_oficina")).estado).toBe(401);
    // La llave en la dirección, para los conectores que no dejan poner cabeceras.
    const l2 = await conLlave(o, "ag_calidad");
    const r = await o.pedir("POST", `/mcp/k/${l2}`, { jsonrpc: "2.0", id: 1, method: "tools/list" }, { cookie: "" });
    expect(r.datos.result.tools.map((x) => x.name)).toContain("mi_turno");
    expect(r.datos.result.tools.map((x) => x.name)).not.toContain("crear_tarea");
  });
});

describe("las tareas programadas de fábrica", () => {
  it("nacen en pausa; al activarla recibe su próxima hora desde ahora y no corre lo atrasado", async () => {
    const o = await oficina();
    const todas = (await o.pedir("GET", "/api/rutinas")).datos;
    expect(todas.length).toBe(18);
    expect(todas.every((r) => r.pausada)).toBe(true);
    o.ahora += 20 * 24 * HORA; // menos de lo que dura la sesión
    expect((await o.reloj()).rutinas).toBe(0);
    const parte = todas.find((r) => r.id === "ru_parte");
    await o.pedir("PATCH", "/api/rutinas/ru_parte", { pausada: false, version: parte.version });
    expect((await o.reloj()).rutinas).toBe(0);
    expect((await o.pedir("GET", "/api/rutinas")).datos.find((r) => r.id === "ru_parte").proxima).toBeGreaterThan(o.ahora);
    o.ahora += 24 * HORA;
    expect((await o.reloj()).rutinas).toBe(1);
  });
});
