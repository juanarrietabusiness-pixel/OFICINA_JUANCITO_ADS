// El mando: una orden se reparte, abre los hilos que tocan una sola vez, y cada hilo entrega con su clave.
import { describe, expect, it } from "vitest";
import { ENV, oficina } from "./ayudas/d1.js";

const fire = (n) => `https://api.anthropic.com/v1/claude_code/routines/trig_${n}/fire`;
const MIN = 60_000;

async function conMando({ destinos = ["cl_dcasa", "cl_rofer", "ag_disenador", "ag_redactor"], respuesta, env } = {}) {
  const o = await oficina(env ? { env } : {});
  o.salieron = [];
  for (const d of destinos) {
    const r = await o.pedir("PUT", `/api/despertar/${d.startsWith("cl_") ? "cliente" : "agente"}/${d}`, { url: fire(d.replace("_", "")), token: "t".repeat(40) });
    expect(r.estado).toBe(200);
  }
  o.traer = async (url, op) => {
    if (respuesta) { const r = await respuesta(url, op); if (r) { if (url.includes("/fire")) o.salieron.push({ a: url }); return r; } }
    const texto = JSON.parse(op.body).text;
    o.salieron.push({ a: url.match(/trig_(\w+)/)[1], texto, pedido_id: texto.match(/pedido_id: (\S+)/)[1], clave: texto.match(/clave: (\S+)/)[1] });
    return Response.json({ claude_code_session_url: `https://claude.ai/code/session_${o.salieron.length}` });
  };
  const llave = async (oficio, nombre) => (await o.pedir("POST", "/api/llaves", { nombre, oficio })).datos.llave;
  o.duet = await llave("mando", "Duet");
  o.hilo = await llave("trabajo", "Hilos");
  o.manda = (instruccion, mas = {}) => o.mcp(o.duet, "mandar", { instruccion, ...mas });
  o.entrega = (n, como, resultado) => o.mcp(o.hilo, "entregar_pedido", { pedido_id: o.salieron[n].pedido_id, clave: o.salieron[n].clave, como, resultado });
  o.pedido = async (id) => (await o.pedir("GET", `/api/mando/${id}`)).datos;
  return o;
}

describe("repartir una orden", () => {
  it("«crea el contenido de D'CASA» abre UN hilo con la tarea del cliente", async () => {
    const o = await conMando();
    const r = await o.manda("Crea el contenido de D'CASA de esta semana");
    expect(o.salieron.map((s) => s.a)).toEqual(["cldcasa"]);
    expect(r.pedidos).toMatchObject([{ agente: "REPARTIDOR", cliente: "D'CASA Panamá", estado: "En curso", enlace: "https://claude.ai/code/session_1" }]);
    expect(o.salieron[0].texto).toContain("Crea el contenido de D'CASA de esta semana");
    expect(o.salieron[0].texto).toContain("el dueño, por «Duet»");
  });
  it("si la orden es de una función, va a la tarea de ese agente; dicho por nombre, también", async () => {
    const o = await conMando();
    await o.manda("Hazme un carrusel de Rofer");
    await o.manda("Algo para el lunes", { agente: "redactor", cliente: "D'CASA" });
    await o.manda("@REDACTOR prepara lo de Rofer");
    expect(o.salieron.map((s) => s.a)).toEqual(["agdisenador", "agredactor", "agredactor"]);
  });
  it("sin la tarea del agente usa la del cliente, diciéndole de qué trabaja", async () => {
    const o = await conMando({ destinos: ["cl_rofer"] });
    await o.manda("Hazme un carrusel de Rofer");
    expect(o.salieron[0].a).toBe("clrofer");
    expect(o.salieron[0].texto).toContain("Trabajas como DISEÑADOR");
  });
  it("varios clientes y varios agentes: un hilo por pareja; el que no tiene enlace lo dice", async () => {
    const o = await conMando();
    const r = await o.manda("Contenido de la semana", { cliente: "D'CASA, Rofer, MIDA" });
    expect(o.salieron.map((s) => s.a).sort()).toEqual(["cldcasa", "clrofer"]);
    expect(r.pedidos.length).toBe(3);
    expect(r.pedidos.find((p) => p.cliente.startsWith("MIDA")).hilo).toContain("enlace y su llave de disparo");
    await o.manda("Lo del mes", { cliente: "Rofer", agente: "DISEÑADOR, REDACTOR" });
    expect(o.salieron.length).toBe(4);
  });
  it("si no queda claro, pregunta con las opciones y no abre nada; corregida, entra enseguida", async () => {
    const o = await conMando();
    expect((await o.manda("Hazme el contenido")).no_se_hizo).toMatch(/qué cliente.*D'CASA/);
    expect((await o.manda("X", { cliente: "Pepe" })).no_se_hizo).toContain("«Pepe»");
    expect((await o.manda("X de Rofer", { agente: "VIDEO" })).no_se_hizo).toContain("apagados");
    expect((await o.manda("X de Rofer", { agente: "NADIE" })).no_se_hizo).toContain("No hay un agente");
    expect(o.salieron.length).toBe(0);
    await o.manda("Hazme el contenido", { cliente: "Rofer" });
    expect(o.salieron.length).toBe(1);
  });
  it("solo_plan enseña el reparto sin abrir ni guardar nada", async () => {
    const o = await conMando();
    expect((await o.manda("Un carrusel de Rofer", { solo_plan: true })).pasos).toMatchObject([{ agente: "DISEÑADOR", cliente: "Rofer Service" }]);
    expect(o.salieron.length).toBe(0);
    expect((await o.pedir("GET", "/api/mando")).datos.pedidos).toEqual([]);
  });
  it("con la IA encendida reparte por pasos: el segundo espera al primero", async () => {
    const plan = { pasos: [{ agente: "REDACTOR", cliente: "Rofer Service", parte: "Escribe los textos", tras: null }, { agente: "DISEÑADOR", cliente: "Rofer Service", parte: "Diseña con esos textos", tras: 0 }], pregunta: null };
    const o = await conMando({ env: { ...ENV, META_API_KEY: "k" }, respuesta: async (url) => (url.includes("/fire") ? null : Response.json({ content: [{ type: "text", text: JSON.stringify(plan) }] })) });
    await o.pedir("PUT", "/api/ia", { encendido: true, proveedor: "meta", modelo: "muse-ember-1.1", tope_llamadas_dia: 50 });
    const r = await o.manda("Escribe y diseña tres piezas de Rofer");
    expect(o.salieron.map((s) => s.a)).toEqual(["agredactor"]);
    expect(r.pedidos.map((p) => p.estado).sort()).toEqual(["En curso", "Espera al paso anterior"]);
    await o.entrega(0, "hecho", "Textos listos: A, B, C.");
    o.ahora += MIN; await o.reloj();
    expect(o.salieron.map((s) => s.a)).toEqual(["agredactor", "agdisenador"]);
    expect(o.salieron[1].texto).toContain("Textos listos: A, B, C.");
  });
  it("si la IA contesta algo que no cuadra, reparte por palabras", async () => {
    const o = await conMando({ env: { ...ENV, META_API_KEY: "k" }, respuesta: async (url) => (url.includes("/fire") ? null : Response.json({ content: [{ type: "text", text: '{"pasos":[{"agente":"HACKER","cliente":"Otro"}]}' }] })) });
    await o.pedir("PUT", "/api/ia", { encendido: true, proveedor: "meta", modelo: "muse-ember-1.1", tope_llamadas_dia: 50 });
    await o.manda("Un carrusel de Rofer");
    expect(o.salieron.map((s) => s.a)).toEqual(["agdisenador"]);
  });
});

describe("disparar una sola vez", () => {
  it("la misma orden repetida, seguida o a la vez, no abre otro hilo; con marca, tampoco horas después", async () => {
    const o = await conMando();
    await Promise.all([o.manda("Contenido de Rofer"), o.manda("Contenido de Rofer")]);
    expect((await o.manda("Contenido de Rofer")).nota).toContain("ya se mandó");
    expect(o.salieron.length).toBe(1);
    await o.manda("Otra de Rofer", { marca: "lunes" });
    o.ahora += 5 * 3600_000;
    await o.manda("Otra de Rofer, dicha distinto", { marca: "lunes" });
    expect(o.salieron.length).toBe(2);
    await o.manda("Contenido de Rofer");
    expect(o.salieron.length).toBe(3);
  });
  it("si Claude lo rechaza o no contesta, queda dicho y el reloj no lo repite", async () => {
    for (const [respuesta, texto] of [[async () => Response.json({}, { status: 400 }), "en pausa"], [async () => { throw new Error("tiempo"); }, "compruébalo"]]) {
      let veces = 0;
      const o = await conMando({ respuesta: async () => { veces++; return respuesta(); } });
      expect((await o.manda("Contenido de Rofer")).pedidos[0].hilo).toContain(texto);
      o.ahora += 5 * MIN; await o.reloj(); await o.reloj();
      expect(veces).toBe(1);
    }
  });
  it("el freno corta: no abre más hilos que el tope", async () => {
    const o = await conMando();
    await o.pedir("PUT", "/api/mando/freno", { tope_hora: 2, tope_dia: 5 });
    for (const n of ["uno", "dos", "tres"]) await o.manda(`Contenido de Rofer ${n}`);
    expect(o.salieron.length).toBe(2);
    expect((await o.manda("Contenido de Rofer cuatro")).no_se_hizo).toContain("tope de 2");
    expect((await o.pedir("PUT", "/api/mando/freno", { tope_hora: 500, tope_dia: 5 })).estado).toBe(400);
  });
  it("con el mando apagado en Ajustes no sale nada", async () => {
    const o = await conMando();
    await o.pedir("PATCH", "/api/despertar/reglas/mando", { despierta: false });
    expect((await o.manda("Contenido de Rofer")).no_se_hizo).toContain("apagado");
    expect(o.salieron.length).toBe(0);
  });
});

describe("el hilo devuelve el trabajo", () => {
  it("ver_pedido con su clave, avisar y entregar; quien mandó lo lee rotulado", async () => {
    const o = await conMando();
    const { pedidos: [{ pedido_id }] } = await o.manda("Contenido de Rofer");
    const { clave } = o.salieron[0];
    expect(await o.mcp(o.hilo, "ver_pedido", { pedido_id, clave })).toMatchObject({ pedido_del_dueno: "Contenido de Rofer", tiene_el_si: expect.stringMatching(/^No/) });
    await o.mcp(o.hilo, "avisar_avance", { pedido_id, clave, texto: "Voy por la mitad" });
    await o.entrega(0, "hecho", "Dos piezas en borrador.");
    const v = await o.mcp(o.duet, "ver_pedido", { pedido_id });
    expect(v).toMatchObject({ estado: "Hecha", texto_del_agente: "Dos piezas en borrador." });
    expect(v.conversacion.map((m) => m.texto_del_agente)).toEqual(["Voy por la mitad", "Dos piezas en borrador."]);
  });
  it("sin la clave buena no se ve ni se entrega, y no se entrega dos veces", async () => {
    const o = await conMando();
    const { pedidos: [{ pedido_id }] } = await o.manda("Contenido de Rofer");
    expect((await o.mcp(o.hilo, "ver_pedido", { pedido_id })).no_se_hizo).toContain("clave");
    expect((await o.mcp(o.hilo, "ver_pedido", { pedido_id, clave: "res_x" })).error).toBe(true);
    expect((await o.mcp(o.hilo, "entregar_pedido", { pedido_id, clave: "res_x", como: "hecho", resultado: "R" })).error).toBe(true);
    expect((await o.entrega(0, "listo", "R")).no_se_hizo).toContain("hecho, pregunta, no_pude");
    await o.entrega(0, "hecho", "R");
    expect((await o.entrega(0, "hecho", "Otra vez")).error).toBe(true);
    expect((await o.pedido(pedido_id)).resultado).toBe("R");
  });
  it("si el dueño escribió mientras trabajaba, no puede entregar sin leerlo", async () => {
    const o = await conMando();
    const { pedidos: [{ pedido_id }] } = await o.manda("Contenido de Rofer");
    await o.mcp(o.duet, "seguir_pedido", { pedido_id, mensaje: "Que sea en azul" });
    expect(o.salieron.length).toBe(1);
    expect((await o.entrega(0, "hecho", "Listo")).escribio_el_dueno).toMatchObject([{ dice_el_dueno: "Que sea en azul" }]);
    expect((await o.pedido(pedido_id)).estado).toBe("curso");
    await o.entrega(0, "hecho", "Listo, en azul");
    expect((await o.pedido(pedido_id)).estado).toBe("hecha");
  });
  it("una pregunta se contesta con otro hilo que lleva lo hablado; el de antes ya no entrega", async () => {
    const o = await conMando();
    const { pedidos: [{ pedido_id }] } = await o.manda("Contenido de Rofer");
    await o.entrega(0, "pregunta", "¿Qué producto?");
    expect((await o.pedido(pedido_id)).estado).toBe("pregunta");
    await o.mcp(o.duet, "seguir_pedido", { pedido_id, mensaje: "Las lavadoras" });
    expect(o.salieron.length).toBe(2);
    expect(o.salieron[1].texto).toMatch(/¿Qué producto\?[\s\S]*DUEÑO: Las lavadoras/);
    expect((await o.entrega(0, "hecho", "Viejo")).error).toBe(true);
    expect((await o.entrega(1, "hecho", "Nuevo")).error).toBe(false);
  });
  it("un hilo que no entrega en 24 horas queda fallido, sin repetirse, y puede entregar tarde", async () => {
    const o = await conMando();
    const { pedidos: [{ pedido_id }] } = await o.manda("Contenido de Rofer");
    o.ahora += 25 * 3600_000; await o.reloj();
    expect(await o.pedido(pedido_id)).toMatchObject({ estado: "fallida", error: expect.stringContaining("24 horas") });
    expect(o.salieron.length).toBe(1);
    await o.entrega(0, "hecho", "Tarde pero listo");
    expect(await o.pedido(pedido_id)).toMatchObject({ estado: "hecha", error: "" });
  });
  it("con espera_el_si queda un borrador; con el sí de la persona se abre un hilo que ya lo sabe", async () => {
    const o = await conMando();
    const { pedidos: [{ pedido_id }] } = await o.manda("Contenido de Rofer", { espera_el_si: true });
    await o.entrega(0, "hecho", "Borrador");
    expect((await o.pedido(pedido_id)).estado).toBe("espera_ok");
    const [ap] = (await o.pedir("GET", "/api/aprobaciones")).datos;
    await o.pedir("POST", `/api/aprobaciones/${ap.id}/decidir`, { decision: "si", nota: "el lunes" });
    o.ahora += MIN; await o.reloj();
    expect(o.salieron.length).toBe(2);
    expect((await o.mcp(o.hilo, "ver_pedido", { pedido_id, clave: o.salieron[1].clave })).tiene_el_si).toMatch(/^Sí.*el lunes/);
    await o.entrega(1, "hecho", "Programado");
    expect((await o.pedido(pedido_id)).estado).toBe("hecha");
  });
});

describe("quién puede mandar", () => {
  it("cada llave ve lo suyo: ninguna aprueba, y la de trabajo no manda", async () => {
    const o = await conMando();
    const ve = async (l) => (await o.pedir("POST", "/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }, { authorization: `Bearer ${l}` })).datos.result.tools.map((t) => t.name).sort();
    expect(await ve(o.duet)).toEqual(["avisar_avance", "chatear_con_agente", "decir", "entregar_pedido", "leer_sala", "mandar", "seguir_pedido", "ver_chat", "ver_oficina", "ver_pedido", "ver_pedidos"]);
    expect(await ve(o.hilo)).toEqual(["avisar_avance", "entregar_pedido", "ver_pedido"]);
    expect((await o.mcp(o.hilo, "mandar", { instruccion: "Contenido de Rofer" })).error).not.toBe(false);
    expect((await o.pedir("POST", "/api/llaves", { nombre: "X", oficio: "jefe" })).estado).toBe(400);
    expect(o.salieron.length).toBe(0);
  });
  it("por API sin MCP: manda y consulta con la llave de mando; con otra, no", async () => {
    const o = await conMando();
    const con = (l) => ({ authorization: `Bearer ${l}`, cookie: "" });
    const r = await o.pedir("POST", "/api/mando/externo", { instruccion: "Contenido de Rofer" }, con(o.duet));
    expect([r.estado, r.datos.pedidos[0].disparo]).toEqual([200, "abierto"]);
    expect((await o.pedir("GET", `/api/mando/externo/${r.datos.pedidos[0].id}`, undefined, con(o.duet))).datos.estado).toBe("curso");
    for (const l of [o.hilo, "nada", ""]) expect((await o.pedir("POST", "/api/mando/externo", { instruccion: "Contenido de Rofer dos" }, con(l))).estado).toBe(401);
    expect(o.salieron.length).toBe(1);
  });
  it("ver_pedidos dice cuándo empezó y terminó cada uno, y el último avance solo de los abiertos", async () => {
    const o = await conMando();
    await o.manda("Contenido de Rofer");
    const avisa = (texto) => o.mcp(o.hilo, "avisar_avance", { pedido_id: o.salieron[0].pedido_id, clave: o.salieron[0].clave, texto });
    await avisa("Llevo 2 de 6");
    await avisa("Llevo 4 de 6");
    const uno = async () => (await o.mcp(o.duet, "ver_pedidos")).pedidos[0];
    const antes = await uno();
    expect(antes.creado).toMatch(/\d+\/\d+ \d\d:\d\d$/);
    expect([antes.terminado, antes.avance_texto_del_agente]).toEqual([undefined, "Llevo 4 de 6"]);
    await o.entrega(0, "hecho", "Quedaron seis");
    const luego = await uno();
    expect(luego.terminado).toMatch(/\d+\/\d+ \d\d:\d\d$/);
    expect(luego.avance_texto_del_agente).toBe(undefined);
  });
  it("los pedidos de otro espacio no se ven", async () => {
    const o = await conMando();
    const { pedidos: [{ pedido_id }] } = await o.manda("Contenido de Rofer");
    o.db._db.exec("UPDATE tareas SET espacio_id = 'otro'");
    expect((await o.mcp(o.duet, "ver_pedidos")).pedidos).toEqual([]);
    expect((await o.mcp(o.duet, "ver_pedido", { pedido_id })).error).toBe(true);
    expect((await o.entrega(0, "hecho", "R")).error).toBe(true);
  });
});

describe("la hora y la sala", () => {
  it("una tarea programada de la oficina abre su hilo al llegar su hora", async () => {
    const o = await conMando();
    await o.pedir("POST", "/api/rutinas", { agente_id: "ag_redactor", titulo: "Textos de Rofer", texto: "Escribe la semana", cliente_id: "cl_rofer", cuando: { tipo: "diaria", hora: "11:00" } }).then((r) => expect(r.estado, JSON.stringify(r.datos)).toBe(200));
    o.ahora += 24 * 3600_000; await o.reloj(); await o.reloj();
    expect(o.salieron.map((s) => s.a)).toEqual(["agredactor"]);
    expect(o.salieron[0].texto).toContain("una automatización que puso el dueño");
  });
  it("«Hazlo ahora» en el panel lleva el pedido a su propio hilo", async () => {
    const o = await conMando({ destinos: ["ag_estratega"] });
    const t = (await o.pedir("POST", "/api/tareas", { titulo: "Post", texto: "Un post azul", agente_id: "ag_estratega" })).datos;
    expect([t.disparo, o.salieron.length]).toEqual(["", 0]); // va por rondas: sola no sale
    expect((await o.pedir("POST", `/api/tareas/${t.id}/ahora`)).datos).toMatchObject({ desperto: true, enlace: expect.stringContaining("claude.ai") });
    expect(o.salieron[0].texto).toContain("Un post azul");
  });
  it("a quien nombran en la sala le sale en su turno hasta que contesta; no abre hilos", async () => {
    const o = await conMando();
    const redactor = (await o.pedir("POST", "/api/llaves", { nombre: "R", agente_id: "ag_redactor" })).datos.llave;
    const { id } = await o.mcp(o.duet, "decir", { texto: "@REDACTOR ¿cómo vas?" });
    expect((await o.mcp(redactor, "mi_turno")).te_nombraron).toMatchObject([{ id, quien: "Duet", texto_del_agente: "@REDACTOR ¿cómo vas?" }]);
    await o.mcp(redactor, "decir", { texto: "Bien", responde_a: id });
    expect((await o.mcp(redactor, "mi_turno")).te_nombraron).toBeUndefined();
    expect((await o.mcp(o.duet, "leer_sala")).mensajes.map((m) => m.quien)).toEqual(["Duet", "REDACTOR"]);
    expect(o.salieron.length).toBe(0);
  });
});
