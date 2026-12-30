// Los dos motores: con la IA de pago se conversa; el trabajo va siempre a la suscripción de Claude.
import { describe, expect, it } from "vitest";
import { oficina } from "./ayudas/d1.js";

const FIRE = "https://api.anthropic.com/v1/claude_code/routines/trig_abc/fire", HILO = "https://claude.ai/code/session_01A";
const LLAVE = "llave-de-prueba-0123456789";
const contesta = { anthropic: (t) => ({ content: [{ type: "text", text: t }], usage: { input_tokens: 9, output_tokens: 2 } }), meta: (t) => ({ content: [{ type: "text", text: t }] }) };
const estiloOpenAI = (t) => ({ choices: [{ message: { content: t }, finish_reason: "stop" }], usage: { prompt_tokens: 9, completion_tokens: 2 } });

async function conIA(dice = '{"respuesta":"Hola, Juan.","tarea":null}', proveedores = ["anthropic"]) {
  const o = await oficina();
  Object.assign(o, { ia: [], hilos: [], dice });
  for (const p of proveedores) expect((await o.pedir("PUT", `/api/ia/llave/${p}`, { llave: `${LLAVE}-${p}` })).estado).toBe(200);
  await o.pedir("PUT", "/api/despertar/agente/ag_disenador", { url: FIRE, token: "t".repeat(40) });
  o.traer = async (url, op) => {
    const cuerpo = JSON.parse(op.body);
    if (url === FIRE) { o.hilos.push(cuerpo.text); return Response.json({ claude_code_session_url: HILO }); }
    o.ia.push({ url, cuerpo, cabeceras: op.headers });
    const p = url.includes("anthropic") ? "anthropic" : url.includes("meta") ? "meta" : "";
    return Response.json((contesta[p] || estiloOpenAI)(o.dice));
  };
  o.db._db.exec("UPDATE agentes SET activo = 1");
  let n = 0;
  o.di = async (texto, ag = "ag_disenador", mas = {}) => (await o.pedir("POST", `/api/chat/${ag}`, { envio: `envio-de-prueba-${++n}`, texto, ...mas })).datos;
  o.dueno = (await o.pedir("POST", "/api/llaves", { nombre: "Mi Claude" })).datos.llave;
  return o;
}
const agente = async (o, id) => (await o.pedir("GET", "/api/oficina")).datos.agentes.find((a) => a.id === id);
const ajustar = async (o, id, d) => o.pedir("PATCH", `/api/agentes/${id}`, { ...d, version: (await agente(o, id)).version });

describe("chatear", () => {
  it("contesta ahí mismo, recuerda lo hablado y no abre ningún hilo", async () => {
    const o = await conIA();
    await o.di("¿Cómo vas?");
    const r = await o.di("¿Y ahora?");
    expect(r.aviso).toBe("");
    expect(r.mensajes.slice(-2)).toMatchObject([{ de: "dueno", estado: "contestado" }, { de: "agente", texto: "Hola, Juan.", pedidos: [] }]);
    expect(JSON.stringify(o.ia[1].cuerpo)).toContain("DISEÑADOR: Hola, Juan.");
    expect(o.hilos.length).toBe(0);
  });
  it("si en la charla pides el trabajo, sale por la suscripción de Claude con el cliente, y lo entregado vuelve al chat", async () => {
    const o = await conIA('{"respuesta":"Lo mando ya.","tarea":{"pedido":"Tres posts azules de Rofer","cliente":"Rofer Service"}}');
    const r = await o.di("Dale, hazlos");
    expect(o.hilos.length).toBe(1);
    expect(o.hilos[0]).toContain("Tres posts azules de Rofer");
    expect(o.hilos[0]).toContain("Dale, hazlos");
    expect(o.hilos[0]).toContain("Cliente: Rofer");
    expect(r.mensajes[1]).toMatchObject({ de: "agente", texto: "Lo mando ya.", estado: "abierto", pedidos: [{ agente: "DISEÑADOR", enlace: HILO }] });
    const [, pedido_id] = o.hilos[0].match(/pedido_id: (\S+)/), [, clave] = o.hilos[0].match(/clave: (\S+)/);
    await o.mcp(o.dueno, "entregar_pedido", { pedido_id, clave, como: "hecho", resultado: "Listos." });
    expect((await o.pedir("GET", "/api/chat/ag_disenador")).datos.mensajes[2]).toMatchObject({ de: "agente", texto: "Listos." });
  });
  it("una respuesta que no es JSON es charla: no manda nada", async () => {
    const o = await conIA("Claro que sí, tarea hecha.");
    expect((await o.di("Hola")).mensajes[1].texto).toBe("Claro que sí, tarea hecha.");
    expect(o.hilos.length).toBe(0);
  });
  it("sin IA encendida, sin llave o pasado el tope lo dice, y no llama a nadie", async () => {
    const o = await conIA(undefined, []);
    expect((await o.di("Hola")).mensajes[0]).toMatchObject({ estado: "no_salio", detalle: expect.stringContaining("API y tokens") });
    await o.pedir("PUT", "/api/ia/llave/anthropic", { llave: LLAVE });
    await o.pedir("PUT", "/api/ia", { tope_llamadas_dia: 1 });
    await o.di("Uno");
    expect((await o.di("Dos")).mensajes.at(-1).detalle).toContain("tope");
    await ajustar(o, "ag_disenador", { chat_proveedor: "xai" });
    expect((await o.pedir("GET", "/api/chat/ag_disenador")).datos.aviso).toContain("Grok");
    expect(o.ia.length).toBe(1);
  });
});

describe("con qué IA chatea cada agente", () => {
  it("cada uno con su proveedor, su modelo y su esfuerzo; lo vacío es lo general", async () => {
    const o = await conIA("Hola", ["anthropic", "openai", "xai", "meta"]);
    await o.pedir("PUT", "/api/ia", { modelo: "claude-sonnet-5-6", esfuerzo: "low" });
    await ajustar(o, "ag_redactor", { chat_proveedor: "openai", chat_modelo: "gpt-6-luna", chat_esfuerzo: "max" });
    await ajustar(o, "ag_video", { chat_proveedor: "xai" });
    await ajustar(o, "ag_anuncios", { chat_proveedor: "meta", chat_esfuerzo: "high" });
    for (const a of ["ag_disenador", "ag_redactor", "ag_video", "ag_anuncios"]) await o.di("Hola", a);
    expect(o.ia.map((x) => x.url)).toEqual(["https://api.anthropic.com/v1/messages", "https://api.openai.com/v1/chat/completions", "https://api.x.ai/v1/chat/completions", "https://api.meta.ai/v1/messages"]);
    expect(o.ia[0]).toMatchObject({ cuerpo: { model: "claude-sonnet-5-6", output_config: { effort: "low" } }, cabeceras: { "x-api-key": `${LLAVE}-anthropic` } });
    expect(o.ia[1]).toMatchObject({ cuerpo: { model: "gpt-6-luna", reasoning_effort: "xhigh" }, cabeceras: { authorization: `Bearer ${LLAVE}-openai` } });
    expect(o.ia[2].cuerpo).toMatchObject({ model: "grok-4.7", reasoning_effort: "low" });
    expect(o.ia[3].cuerpo).toMatchObject({ model: "muse-ember-1.1", output_config: { effort: "high" } });
    expect((await ajustar(o, "ag_video", { chat_modelo: "un modelo raro" })).estado).toBe(400);
  });
  it("la llave se guarda cifrada, no sale por el panel ni por MCP, y se puede quitar", async () => {
    const o = await conIA();
    const visto = JSON.stringify([(await o.pedir("GET", "/api/ia")).datos, await o.mcp(o.dueno, "ver_ia"), o.db._db.prepare("SELECT * FROM llaves_ia").all()]);
    expect(visto).not.toContain(LLAVE);
    expect((await o.pedir("PUT", "/api/ia/llave/otro", { llave: LLAVE })).estado).toBe(400);
    expect((await o.pedir("PUT", "/api/ia/llave/xai", { llave: "corta" })).estado).toBe(400);
    expect((await o.pedir("DELETE", "/api/ia/llave/anthropic")).datos.tiene_llave).toBe(false);
  });
});

describe("todo por MCP", () => {
  it("chatear_con_agente contesta y, si toca trabajar, trae la tarea con su enlace", async () => {
    const o = await conIA();
    expect(await o.mcp(o.dueno, "chatear_con_agente", { agente: "diseñador", mensaje: "¿Qué opinas?" })).toMatchObject({ error: false, texto_del_agente: "Hola, Juan." });
    o.dice = '{"respuesta":"Va.","tarea":{"pedido":"Un post","cliente":"Rofer Service"}}';
    expect((await o.mcp(o.dueno, "chatear_con_agente", { agente: "DISEÑADOR", mensaje: "Hazlo" })).tarea).toMatchObject([{ agente: "DISEÑADOR", enlace: HILO }]);
    expect((await o.mcp(o.dueno, "ver_chat", { agente: "DISEÑADOR" })).mensajes.length).toBe(4);
  });
  it("configurar_agente y configurar_ia cambian solo lo dicho, y no aceptan llaves", async () => {
    const o = await conIA();
    expect(await o.mcp(o.dueno, "configurar_agente", { agente: "VIDEO", ia_del_chat: "xai", esfuerzo_del_chat: "high", modo: "ronda", jefe: "ANUNCIOS" })).toMatchObject({ error: false, chatea_con: { ia: "Grok (xAI)", modelo: "grok-4.7", esfuerzo: "high" }, jefe: "ANUNCIOS" });
    expect(await agente(o, "ag_video")).toMatchObject({ modo: "ronda", jefe_id: "ag_anuncios", nombre: "VIDEO", activo: true });
    expect((await o.mcp(o.dueno, "configurar_agente", { agente: "ANUNCIOS", jefe: "VIDEO" })).no_se_hizo).toContain("propio equipo");
    expect((await o.mcp(o.dueno, "configurar_ia", { ia: "openai", tope_llamadas_dia: 7 })).falta_la_llave).toContain("API y tokens");
    expect((await o.mcp(o.dueno, "configurar_ia", { llave: "x" })).no_se_hizo).toContain("No conozco este argumento");
  });
  it("una automatización se crea, se cambia, corre y se borra por MCP", async () => {
    const o = await conIA();
    expect((await o.mcp(o.dueno, "ver_automatizaciones")).automatizaciones).toEqual([]);
    expect((await o.mcp(o.dueno, "guardar_automatizacion", { titulo: "Posts" })).no_se_hizo).toContain("que_se_pide");
    const c = await o.mcp(o.dueno, "guardar_automatizacion", { titulo: "Posts", que_se_pide: "Tres posts", agente: "DISEÑADOR", cliente: "Rofer", frecuencia: "semanal", dias: "miércoles, Viernes", hora: "09:30" });
    expect(c.automatizacion ?? c.no_se_hizo).toMatchObject({ agente: "DISEÑADOR", cuando: "miércoles, viernes a las 09:30", espera_el_si: true });
    expect((await o.mcp(o.dueno, "guardar_automatizacion", { cual: "posts", hora: "10:00" })).automatizacion).toMatchObject({ que_se_pide: "Tres posts", cuando: "miércoles, viernes a las 10:00" });
    o.ahora += 24 * 3600_000 + 1;
    await o.reloj();
    expect(o.hilos.length).toBe(1);
    expect((await o.mcp(o.dueno, "borrar_automatizacion", { cual: "Posts" })).error).toBe(false);
  });
});
