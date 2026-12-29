// Cuándo se despierta una sesión de Claude y cuándo se espera. Y la IA por API.
import { describe, expect, it } from "vitest";
import { oficina, ENV } from "./ayudas/d1.js";
import { decidir } from "../worker/modulos/despertar/logica.js";

const HORA = 3600_000;
const URL_OK = "https://api.anthropic.com/v1/claude_code/routines/trig_abc123/fire";
const TOKEN = "sk-ant-oat01-" + "x".repeat(40);

async function conDespertador(o, agente = "ag_redactor") {
  const llamadas = [];
  o.traer = async (url, opciones) => { llamadas.push({ url, opciones }); return new Response("{}", { status: 200 }); };
  expect((await o.pedir("PUT", `/api/despertar/agente/${agente}`, { url: URL_OK, token: TOKEN })).estado).toBe(200);
  return llamadas;
}
async function entregada(o, extra = {}) {
  const llave = (await o.pedir("POST", "/api/llaves", { agente_id: "ag_redactor", nombre: "p" })).datos.llave;
  const t = (await o.pedir("POST", "/api/tareas", { titulo: "Textos", agente_id: "ag_redactor", ...extra })).datos;
  const k = await o.mcp(llave, "tomar_tarea", { tarea_id: t.id });
  await o.mcp(llave, "entregar_tarea", { tarea_id: t.id, clave: k.clave, resultado: "borrador" });
  return { llave, t, ap: (await o.pedir("GET", "/api/aprobaciones")).datos[0] };
}

describe("la decisión de despertar, pura", () => {
  const base = { regla: { despierta: 1, solo_si_urge: 0 }, urge: false, trabaja: true, motor: "visita", tieneDespertador: true, sesionViva: false };
  it("despierta solo si todo se cumple, y dice por qué no", () => {
    expect(decidir(base).despertar).toBe(true);
    expect(decidir({ ...base, regla: { despierta: 0 } }).despertar).toBe(false);
    expect(decidir({ ...base, regla: { despierta: 1, solo_si_urge: 1 } }).porque).toContain("prisa");
    expect(decidir({ ...base, sesionViva: true }).porque).toContain("sesión");
    expect(decidir({ ...base, motor: "api" }).despertar).toBe(false);
    expect(decidir({ ...base, trabaja: false }).despertar).toBe(false);
    expect(decidir({ ...base, tieneDespertador: false }).despertar).toBe(false);
  });
});

describe("despertar de verdad", () => {
  it("un sí sin prisa NO despierta; un sí con fecha límite antes de la próxima visita, SÍ", async () => {
    const o = await oficina();
    const llamadas = await conDespertador(o);
    const a = await entregada(o);
    const d1 = await o.pedir("POST", `/api/aprobaciones/${a.ap.id}/decidir`, { decision: "si" });
    expect(d1.datos.despertar.desperto).toBe(false);
    expect(llamadas.length).toBe(0);

    const o2 = await oficina();
    const ll2 = await conDespertador(o2);
    const b = await entregada(o2, { limite: o2.ahora + 2 * HORA });
    const d2 = await o2.pedir("POST", `/api/aprobaciones/${b.ap.id}/decidir`, { decision: "si" });
    expect(d2.datos.despertar.desperto).toBe(true);
    expect(ll2.length).toBe(1);
    expect(ll2[0].url).toBe(URL_OK);
    expect(ll2[0].opciones.headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(ll2[0].opciones.body).not.toContain("Textos"); // el disparo no lleva datos
  });
  it("con fecha límite DESPUÉS de la próxima visita programada, espera", async () => {
    const o = await oficina();
    const llamadas = await conDespertador(o);
    await o.pedir("POST", "/api/rutinas", { titulo: "Visita", texto: "x", agente_id: "ag_redactor", cuando: { tipo: "diaria", hora: "09:00" } });
    const a = await entregada(o, { limite: o.ahora + 3 * 24 * HORA });
    const d = await o.pedir("POST", `/api/aprobaciones/${a.ap.id}/decidir`, { decision: "si" });
    expect(d.datos.despertar.porque).toContain("próxima visita");
    expect(llamadas.length).toBe(0);
  });
  it("no despierta dos veces en diez minutos, ni encima de una sesión que trabaja, ni si la regla está apagada", async () => {
    const o = await oficina();
    const llamadas = await conDespertador(o);
    expect((await o.pedir("POST", "/api/despertar/agente/ag_redactor/ahora")).datos.desperto).toBe(true);
    expect((await o.pedir("POST", "/api/despertar/agente/ag_redactor/ahora")).datos.desperto).toBe(false);
    o.ahora += 11 * 60_000;
    const llave = (await o.pedir("POST", "/api/llaves", { agente_id: "ag_redactor", nombre: "p" })).datos.llave;
    const t = (await o.pedir("POST", "/api/tareas", { titulo: "T", agente_id: "ag_redactor" })).datos;
    await o.mcp(llave, "tomar_tarea", { tarea_id: t.id });
    expect((await o.pedir("POST", "/api/despertar/agente/ag_redactor/ahora")).datos.porque).toContain("sesión");
    expect(llamadas.length).toBe(1);
    await o.pedir("PATCH", "/api/despertar/reglas/ahora", { despierta: false });
    expect((await o.pedir("POST", `/api/tareas/${t.id}/ahora`)).datos.porque).toContain("no despierta");
  });
  it("si Claude rechaza el disparo lo dice en palabras y no reintenta; la llave nunca sale por la API", async () => {
    const o = await oficina();
    let n = 0;
    o.traer = async () => { n++; return new Response("{}", { status: 401 }); };
    await o.pedir("PUT", "/api/despertar/agente/ag_redactor", { url: URL_OK, token: TOKEN });
    const r = await o.pedir("POST", "/api/despertar/agente/ag_redactor/ahora");
    expect(r.datos.porque).toContain("ya no vale");
    expect(n).toBe(1);
    expect(JSON.stringify((await o.pedir("GET", "/api/despertar")).datos)).not.toContain("sk-ant");
    expect(JSON.stringify(o.db._db.prepare("SELECT * FROM despertadores").all())).not.toContain(TOKEN);
    expect((await o.pedir("PUT", "/api/despertar/agente/ag_redactor", { url: "https://otro.sitio/fire", token: TOKEN })).estado).toBe(400);
  });
  it("una señal de otro sistema crea la tarea y despierta según su regla; sin su llave no entra", async () => {
    const o = await oficina({ env: { ...ENV, SENAL_TOKEN: "senal-de-prueba-larga-0123456789" } });
    const llamadas = await conDespertador(o, "ag_programacion");
    expect((await o.pedir("POST", "/api/senales", { tipo: "fallo_publicacion" }, { cookie: "", authorization: "Bearer mala" })).estado).toBe(401);
    const r = await o.pedir("POST", "/api/senales", { tipo: "fallo_publicacion", cliente: "MIDA PTY", texto: "Instagram rechazó el video" }, { cookie: "", authorization: "Bearer senal-de-prueba-larga-0123456789" });
    expect(r.datos.despertar.desperto).toBe(true);
    expect(llamadas.length).toBe(1);
    const t = (await o.pedir("GET", "/api/tareas?agente=ag_programacion")).datos[0];
    expect([t.prioridad, t.cliente_id, t.por]).toEqual(["alta", "cl_mida", "senal"]);
  });
});

describe("la IA por API", () => {
  const meta = (texto) => async (url, op) => {
    expect(url).toBe("https://api.meta.ai/v1/messages");
    expect(op.headers.authorization).toBe("Bearer llave-meta");
    return Response.json({ content: [{ type: "thinking", thinking: "…" }, { type: "text", text: texto }], usage: { input_tokens: 100, output_tokens: 20 } });
  };
  it("apagada no corre; encendida, el supervisor deja su parte esperando tu sí y con el sí queda hecho", async () => {
    const o = await oficina({ env: { ...ENV, META_API_KEY: "llave-meta" } });
    o.traer = meta("Parte: todo en orden.");
    const t = (await o.pedir("POST", "/api/tareas", { titulo: "Parte diario", texto: "Resume", agente_id: "ag_supervisor" })).datos;
    await o.reloj();
    expect((await o.pedir("GET", "/api/tareas?estado=fallida")).datos[0].error).toContain("apagada");
    await o.pedir("POST", `/api/tareas/${t.id}/reintentar`);
    expect((await o.pedir("PUT", "/api/ia", { encendido: true, proveedor: "meta", modelo: "muse-ember-1.1", tope_llamadas_dia: 1 })).datos.tiene_llave).toBe(true);
    expect((await o.reloj()).motores).toBe(1);
    const ap = (await o.pedir("GET", "/api/aprobaciones")).datos[0];
    expect(ap.borrador).toBe("Parte: todo en orden.");
    await o.pedir("POST", `/api/aprobaciones/${ap.id}/decidir`, { decision: "si" });
    expect((await o.pedir("GET", "/api/tareas?estado=hecha")).datos.length).toBe(1);
    // El tope del día: la segunda llamada no sale.
    await o.pedir("POST", "/api/tareas", { titulo: "Otro", agente_id: "ag_supervisor" });
    await o.reloj();
    expect((await o.pedir("GET", "/api/tareas?estado=fallida")).datos[0].error).toContain("tope");
  });
  it("pedir_al_agente contesta al momento por MCP, rotulado como texto del agente", async () => {
    const o = await oficina({ env: { ...ENV, META_API_KEY: "llave-meta" } });
    o.traer = meta("Hay 2 tareas en cola.");
    await o.pedir("PUT", "/api/ia", { encendido: true, proveedor: "meta", modelo: "muse-ember-1.1", tope_llamadas_dia: 5 });
    const dueno = (await o.pedir("POST", "/api/llaves", { nombre: "Mi Claude" })).datos.llave;
    const r = await o.mcp(dueno, "pedir_al_agente", { agente: "SUPERVISOR", pedido: "¿Cómo va la oficina?" });
    expect(r.texto_del_agente).toBe("Hay 2 tareas en cola.");
  });
  it("el prompt para Claude en Chrome trae la instrucción fija y una llave nueva, que entra por MCP", async () => {
    const o = await oficina();
    const g = (await o.pedir("POST", "/api/guia/agente/ag_redactor")).datos;
    expect(g.prompt).toContain("Oficina · REDACTOR");
    expect(g.prompt).toContain("mi_turno");
    const llave = /\/mcp\/k\/(ofi_[a-z0-9]{40})/.exec(g.url_mcp)[1];
    expect((await o.mcp(llave, "quien_soy")).nombre).toBe("REDACTOR");
  });
});
