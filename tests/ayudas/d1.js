// Una D1 de mentira sobre node:sqlite, con la misma forma que usa el código: prepare().bind().first()/all()/run() y batch().
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// vite no conoce «node:sqlite» como módulo propio de Node: se pide por require.
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");

export function crearD1() {
  const db = new DatabaseSync(":memory:");
  const dir = join(import.meta.dirname, "../../migraciones");
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(join(dir, f), "utf8"));
  const prep = (sql, args = []) => ({
    bind: (...a) => prep(sql, a.map((x) => (x === undefined ? null : typeof x === "boolean" ? Number(x) : x))),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return { prepare: (sql) => prep(sql), batch: async (lista) => { const out = []; for (const s of lista) out.push(await s.run()); return out; }, _db: db };
}
export const ENV = { SECRETO_SESION: "secreto-de-prueba-largo-de-verdad-123", CLAVE_ADMIN: "clave-de-prueba-1", ESPACIO: "agencia" };

/** Una oficina de prueba: llama a la app como lo haría el navegador, con sesión. */
export async function oficina({ ahora = Date.UTC(2026, 11, 29, 15, 0), env = ENV, traer } = {}) {
  const { atender, reloj } = await import("../../worker/app.js");
  const db = crearD1();
  const o = { db, ahora, env, traer: traer || (async () => { throw new Error("la prueba no debe salir a la red"); }), cookie: "" };
  const pedir = async (metodo, ruta, cuerpo, cabeceras = {}) => {
    const req = new Request("https://oficina.test" + ruta, { method: metodo, headers: { cookie: o.cookie, "content-type": "application/json", ...cabeceras }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    const r = await atender({ db, env: o.env, ahora: o.ahora, traer: o.traer }, req);
    const datos = r.status === 202 ? null : await r.json();
    return { estado: r.status, datos, r };
  };
  const dentro = await pedir("POST", "/api/sesion", { clave: env.CLAVE_ADMIN });
  o.cookie = dentro.r.headers.get("set-cookie").split(";")[0];
  o.pedir = pedir;
  o.reloj = () => reloj({ db, env: o.env, ahora: o.ahora, traer: o.traer });
  o.mcp = async (llave, nombre, args = {}) => {
    const r = await pedir("POST", "/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: nombre, arguments: args } }, { authorization: `Bearer ${llave}`, cookie: "" });
    if (r.estado !== 200) return { estado: r.estado, ...r.datos };
    return { error: r.datos.result.isError, ...JSON.parse(r.datos.result.content[0].text) };
  };
  return o;
}
