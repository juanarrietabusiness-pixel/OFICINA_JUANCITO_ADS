// El chat con un agente: qué viaja en el disparo, qué se guarda y qué pasa cuando no sale.
import { describe, expect, it } from "vitest";
import { oficina, ENV } from "./ayudas/d1.js";
import { clienteNombrado } from "../compartido/campos.js";

const FIRE = "https://api.anthropic.com/v1/claude_code/routines/trig_abc123/fire";
const HILO = "https://claude.ai/code/session_01ABC";
const envio = (n) => `envio-de-prueba-${n}`;
const responde = (cuerpo, estado = 200) => async () => Response.json(cuerpo, { status: estado });

async function conChat(respuesta = responde({ type: "routine_fire", claude_code_session_url: HILO })) {
  const o = await oficina();
  const salieron = [];
  await o.pedir("PUT", "/api/despertar/agente/ag_disenador", { url: FIRE, token: "t".repeat(40) });
  o.traer = async (url, op) => { salieron.push(JSON.parse(op.body).text); return respuesta(url, op); };
  o.escribir = (n, datos, ag = "ag_disenador") => o.pedir("POST", `/api/chat/${ag}`, { envio: envio(n), ...datos });
  return { o, salieron };
}

describe("el chat con un agente de sesión", () => {
  it("dispara con el cliente y el pedido, y guarda el enlace del hilo; el pedido no espera otra vez en la cola", async () => {
    const { o, salieron } = await conChat();
    const r = await o.escribir(1, { texto: "Hazme el contenido de D'CASA", cliente_id: "cl_dcasa" });
    expect(salieron.length).toBe(1);
    expect(salieron[0]).toContain("Cliente: D'CASA Panamá");
    expect(salieron[0]).toContain("Hazme el contenido de D'CASA");
    expect(r.datos.mensajes).toMatchObject([{ de: "dueno", estado: "abierto", enlace: HILO, cliente_nombre: "D'CASA Panamá" }]);
    const [t, ...mas] = (await o.pedir("GET", "/api/tareas")).datos;
    expect([t.estado, t.disparo, t.enlace, mas.length]).toEqual(["curso", "abierto", HILO, 0]);
  });
  it("lo que entrega el hilo vuelve al chat", async () => {
    const { o, salieron } = await conChat();
    await o.escribir(1, { texto: "Hazme el contenido de D'CASA", cliente_id: "cl_dcasa" });
    const llave = (await o.pedir("POST", "/api/llaves", { nombre: "Hilos", oficio: "trabajo" })).datos.llave;
    const [, pedido_id] = salieron[0].match(/pedido_id: (\S+)/), [, clave] = salieron[0].match(/clave: (\S+)/);
    expect((await o.mcp(llave, "entregar_pedido", { pedido_id, clave, como: "hecho", resultado: "Tres piezas en borrador." })).error).toBe(false);
    expect((await o.pedir("GET", "/api/chat/ag_disenador")).datos.mensajes[1]).toMatchObject({ de: "agente", texto: "Tres piezas en borrador.", enlace: HILO });
  });
  it("el mismo envío dos veces abre UN hilo; dos pedidos distintos seguidos abren dos", async () => {
    const { o, salieron } = await conChat();
    await Promise.all([o.escribir(1, { texto: "A" }), o.escribir(1, { texto: "A" })]);
    expect(salieron.length).toBe(1);
    await o.escribir(2, { texto: "B" });
    expect(salieron.length).toBe(2);
  });
  it("si Claude lo rechaza o no contesta, el mensaje queda con su motivo y no se reintenta", async () => {
    const pausa = await conChat(responde({}, 400));
    expect((await pausa.o.escribir(1, { texto: "A" })).datos.mensajes[0]).toMatchObject({ estado: "no_salio", detalle: expect.stringContaining("en pausa") });
    expect(pausa.salieron.length).toBe(1);
    const mudo = await conChat(async () => { throw new Error("tiempo"); });
    expect((await mudo.o.escribir(1, { texto: "A" })).datos.mensajes[0].estado).toBe("duda");
    expect(mudo.salieron.length).toBe(1);
  });
  it("un error de Claude por dentro, o un envío cortado a medias, queda «no se sabe si salió»", async () => {
    const { o } = await conChat(responde({}, 503));
    expect((await o.escribir(1, { texto: "A" })).datos.mensajes[0].estado).toBe("duda");
    o.db._db.exec("UPDATE mensajes SET estado = 'enviando'");
    expect((await o.pedir("GET", "/api/chat/ag_disenador")).datos.mensajes[0].estado).toBe("enviando");
    o.ahora += 3 * 60_000;
    expect((await o.pedir("GET", "/api/chat/ag_disenador")).datos.mensajes[0].estado).toBe("duda");
  });
  it("un enlace que no es de claude.ai no se guarda", async () => {
    for (const malo of ["javascript:alert(1)", "https://claude.ai.otro.com/x", 7]) {
      const { o } = await conChat(responde({ claude_code_session_url: malo }));
      expect((await o.escribir(1, { texto: "A" })).datos.mensajes[0]).toMatchObject({ estado: "abierto", enlace: "" });
    }
  });
  it("avisa antes de escribir: sin llave de disparo, apagado o con la regla apagada; y no dispara", async () => {
    const { o, salieron } = await conChat();
    expect((await o.pedir("GET", "/api/chat/ag_disenador")).datos.aviso).toBe("");
    expect((await o.pedir("GET", "/api/chat/ag_redactor")).datos.aviso).toContain("llave de disparo");
    await o.pedir("PATCH", "/api/despertar/reglas/chat", { despierta: false });
    expect((await o.escribir(1, { texto: "A" })).datos.mensajes[0].detalle).toContain("apagado en Ajustes");
    await o.pedir("PATCH", "/api/despertar/reglas/chat", { despierta: true });
    await o.pedir("PATCH", "/api/agentes/ag_disenador", { activo: false, version: 1 });
    expect((await o.pedir("GET", "/api/chat/ag_disenador")).datos.aviso).toContain("apagados");
    expect(salieron.length).toBe(0);
  });
  it("rechaza un cliente que no atiende, un mensaje vacío, uno largo y uno sin sesión", async () => {
    const { o, salieron } = await conChat();
    await o.pedir("PATCH", "/api/agentes/ag_disenador", { requiere: "tienda", version: 1 });
    expect((await o.escribir(1, { texto: "A", cliente_id: "cl_rofer" })).datos.error).toContain("no atiende");
    expect((await o.escribir(2, { texto: "  " })).estado).toBe(400);
    expect((await o.escribir(3, { texto: "x".repeat(3001) })).datos.error).toContain("sobran 1");
    expect((await o.pedir("POST", "/api/chat/ag_disenador", { texto: "A" })).estado).toBe(400);
    expect((await o.pedir("GET", "/api/chat/ag_disenador", undefined, { cookie: "" })).estado).toBe(401);
    expect(salieron.length).toBe(0);
  });
  it("no se ve ni se escribe en el chat de otro espacio", async () => {
    const { o } = await conChat();
    await o.escribir(1, { texto: "A" });
    o.db._db.exec("UPDATE mensajes SET espacio_id = 'otro'");
    expect((await o.pedir("GET", "/api/chat/ag_disenador")).datos.mensajes).toEqual([]);
  });
});

describe("el chat con un agente por API", () => {
  it("contesta ahí mismo y recuerda lo hablado; apagada la IA, dice por qué", async () => {
    const o = await oficina({ env: { ...ENV, META_API_KEY: "k" } });
    const vistos = [];
    o.traer = async (_u, op) => { vistos.push(JSON.parse(op.body).messages[0].content); return Response.json({ content: [{ type: "text", text: "Todo en orden." }] }); };
    const di = (n, texto) => o.pedir("POST", "/api/chat/ag_supervisor", { envio: envio(n), texto });
    expect((await di(1, "¿Cómo va?")).datos.mensajes[0]).toMatchObject({ estado: "no_salio", detalle: expect.stringContaining("apagada") });
    await o.pedir("PUT", "/api/ia", { encendido: true, proveedor: "meta", modelo: "muse-ember-1.1", tope_llamadas_dia: 5 });
    await di(2, "¿Y ahora?");
    const r = await di(3, "Repite eso");
    expect(r.datos.mensajes.slice(-2)).toMatchObject([{ de: "dueno", estado: "contestado" }, { de: "agente", texto: "Todo en orden." }]);
    expect(vistos[1]).toContain("SUPERVISOR: Todo en orden.");
  });
});

describe("reconocer al cliente en lo que se escribe", () => {
  const cl = [{ id: 1, nombre: "D'CASA Panamá" }, { id: 2, nombre: "Rofer Service" }, { id: 3, nombre: "MIDA PTY" }, { id: 4, nombre: "Ingeniería KMT" }];
  it("con o sin apóstrofo, tilde o apellido; si hay duda, ninguno", () => {
    const de = (t) => clienteNombrado(t, cl)?.id ?? null;
    expect(["hazme el contenido de D’CASA", "algo para dcasa.", "un post de rofer", "INGENIERIA KMT ya"].map(de)).toEqual([1, 1, 2, 4]);
    expect(["una medida nueva", "la casa grande", "rofer y dcasa", ""].map(de)).toEqual([null, null, null, null]);
  });
});
