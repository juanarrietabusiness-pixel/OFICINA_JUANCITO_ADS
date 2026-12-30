// Los jefes delegan en su equipo; y quien va por rondas junta sus tareas y las toma en la misma sesión.
import { describe, expect, it } from "vitest";
import { oficina } from "./ayudas/d1.js";
import { equipoDe } from "../compartido/campos.js";

const DIA = 24 * 3600_000;
async function conEquipo(destinos = ["ag_disenador", "ag_redactor", "ag_anuncios", "ag_estratega", "cl_rofer"]) {
  const o = await oficina();
  o.hilos = [];
  for (const d of destinos) await o.pedir("PUT", `/api/despertar/${d.startsWith("cl_") ? "cliente" : "agente"}/${d}`, { url: `https://api.anthropic.com/v1/claude_code/routines/trig_${d.replace("_", "")}/fire`, token: "t".repeat(40) });
  o.traer = async (url) => { o.hilos.push(url.match(/trig_(\w+)/)[1]); return Response.json({ claude_code_session_url: `https://claude.ai/code/session_${o.hilos.length}` }); };
  o.dueno = (await o.pedir("POST", "/api/llaves", { nombre: "Mi Claude" })).datos.llave;
  o.manda = (instruccion, mas = {}) => o.mcp(o.dueno, "mandar", { instruccion, ...mas });
  return o;
}
describe("los jefes delegan", () => {
  it("el Supervisor pasa cada cosa a quien le toca, y queda dicho quién delegó", async () => {
    const o = await conEquipo();
    const r = await o.manda("Hazme un carrusel de Rofer", { agente: "SUPERVISOR" });
    expect(r.pedidos).toMatchObject([{ agente: "DISEÑADOR", lo_delego: "SUPERVISOR" }]);
    expect(o.hilos).toEqual(["agdisenador"]);
  });
  it("el Estratega delega en su equipo; lo que es de otro equipo no se lo quita: lo hace él, en su ronda", async () => {
    const o = await conEquipo();
    expect((await o.manda("Un carrusel de Rofer", { agente: "ESTRATEGA" })).pedidos[0]).toMatchObject({ agente: "DISEÑADOR", lo_delego: "ESTRATEGA" });
    const r = await o.manda("Piensa el mes de Rofer", { agente: "ESTRATEGA" });
    expect(r.pedidos[0]).toMatchObject({ agente: "ESTRATEGA", hilo: expect.stringContaining("ronda") });
    expect(o.hilos.length).toBe(1);
  });
  it("una orden general al Supervisor sobre un cliente va a la tarea de ese cliente", async () => {
    const o = await conEquipo();
    await o.manda("Encárgate de lo de Rofer de esta semana", { agente: "SUPERVISOR" });
    expect(o.hilos).toEqual(["clrofer"]);
  });
  it("no se puede ser jefe de su jefe; al borrar un jefe, su equipo sube un escalón; un círculo no cuelga", async () => {
    const o = await conEquipo([]);
    const ver = async (id) => (await o.pedir("GET", "/api/oficina")).datos.agentes.find((a) => a.id === id);
    expect((await o.pedir("PATCH", "/api/agentes/ag_supervisor", { jefe_id: "ag_redactor", version: (await ver("ag_supervisor")).version })).datos.error).toContain("propio equipo");
    expect((await o.pedir("DELETE", "/api/agentes/ag_estratega")).estado).toBe(200);
    expect((await ver("ag_redactor")).jefe_id).toBe("ag_supervisor");
    expect(equipoDe("a", [{ id: "a", jefe_id: "b" }, { id: "b", jefe_id: "a" }]).map((x) => x.id)).toEqual(["b"]);
  });
});
describe("las rondas", () => {
  it("junta lo pedido sin abrir hilos; la ronda lo toma con lo de siempre y lo entrega con su clave", async () => {
    const o = await conEquipo();
    await o.manda("Piensa el mes de Rofer", { agente: "ESTRATEGA" });
    const r = await o.mcp(o.dueno, "tomar_ronda", { agente: "ESTRATEGA" });
    expect(r.error).toBe(false);
    expect(r.pedidos).toMatchObject([{ pedido_del_dueno: "Piensa el mes de Rofer", cliente: { nombre: expect.stringContaining("Rofer") } }, { titulo: "Ronda de ESTRATEGA" }]);
    for (const p of r.pedidos) expect((await o.mcp(o.dueno, "entregar_pedido", { pedido_id: p.pedido_id, clave: p.clave, como: "hecho", resultado: "Listo." })).error).toBe(false);
    expect((await o.mcp(o.dueno, "tomar_ronda", { agente: "ESTRATEGA" })).pedidos).toEqual([]); // el mismo día no repite
    o.ahora += 3 * DIA;
    expect((await o.mcp(o.dueno, "tomar_ronda", { agente: "ESTRATEGA" })).pedidos.length).toBe(1);
    expect(o.hilos).toEqual([]);
  });
  it("con «ahora» abre su hilo; pedir cambios vuelve a la ronda, salvo que pidas un hilo nuevo", async () => {
    const o = await conEquipo();
    const { pedidos: [p] } = await o.manda("Piensa el mes de Rofer", { agente: "ESTRATEGA", ahora: true });
    expect(o.hilos).toEqual(["agestratega"]);
    o.db._db.exec("UPDATE tareas SET estado = 'hecha', reserva_huella = NULL");
    expect((await o.mcp(o.dueno, "seguir_pedido", { pedido_id: p.pedido_id, mensaje: "Más corto" })).nota).toContain("rondas");
    expect(o.hilos.length).toBe(1);
    await o.mcp(o.dueno, "seguir_pedido", { pedido_id: p.pedido_id, mensaje: "Ya", nuevo_hilo: true });
    expect(o.hilos.length).toBe(2);
  });
  it("apagado, o si trabaja al momento, no hay ronda; y una llave de mando no puede tomarla", async () => {
    const o = await conEquipo();
    expect((await o.mcp(o.dueno, "tomar_ronda", { agente: "DISEÑADOR" })).no_se_hizo).toContain("no va por rondas");
    await o.mcp(o.dueno, "encender_agente", { agente: "ESTRATEGA", encendido: false });
    expect((await o.mcp(o.dueno, "tomar_ronda", { agente: "ESTRATEGA" })).no_se_hizo).toContain("apagados");
    expect((await o.mcp(o.dueno, "ver_oficina")).desactivados).toContain("ESTRATEGA");
    const duet = (await o.pedir("POST", "/api/llaves", { nombre: "Duet", oficio: "mando" })).datos.llave;
    expect((await o.mcp(duet, "tomar_ronda", { agente: "ESTRATEGA" })).error).toBe(true);
  });
  it("una tarea para un agente «al momento» abre su hilo al crearla; con fecha, cuando llega", async () => {
    const o = await conEquipo();
    expect((await o.mcp(o.dueno, "crear_tarea", { agente: "REDACTOR", titulo: "Textos", texto: "x" })).enlace).toContain("claude.ai");
    const t = (await o.pedir("POST", "/api/tareas", { titulo: "Luego", agente_id: "ag_redactor", para: o.ahora + DIA })).datos;
    expect(t.estado).toBe("programada");
    o.ahora += DIA + 1;
    await o.reloj(); await o.reloj();
    expect(o.hilos).toEqual(["agredactor", "agredactor"]);
  });
});
