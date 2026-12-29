// Lo que mantiene el código trabajable por muchas manos a la vez: fronteras entre módulos y ningún archivo monolito.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";

const RAIZ = resolve(import.meta.dirname, "..");
const TOPE_LINEAS = 300;
function archivos(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (!["node_modules", "dist", ".git", ".wrangler"].includes(n)) archivos(p, out); }
    else if (/\.(js|jsx|css)$/.test(n)) out.push(p);
  }
  return out;
}
const importes = (p) => [...readFileSync(p, "utf8").matchAll(/from\s+"(\.[^"]+)"/g)].map((m) => relative(RAIZ, resolve(dirname(p), m[1])));

describe("fronteras", () => {
  const todos = ["worker", "src", "compartido"].flatMap((d) => archivos(join(RAIZ, d)));
  it("ningún archivo pasa de 300 líneas", () => {
    const largos = todos.map((p) => [relative(RAIZ, p), readFileSync(p, "utf8").split("\n").length]).filter(([, n]) => n > TOPE_LINEAS);
    expect(largos).toEqual([]);
  });
  it("un módulo del servidor solo importa de otro módulo su logica.js", () => {
    const malos = [];
    for (const p of archivos(join(RAIZ, "worker/modulos"))) {
      if (p.endsWith("worker/modulos/indice.js")) continue; // el registro: su trabajo es juntarlos
      const mio = relative(RAIZ, p).split("/")[2];
      for (const i of importes(p)) {
        const partes = i.split("/");
        if (partes[0] === "worker" && partes[1] === "modulos" && partes.length > 3 && partes[2] !== mio && partes[3] !== "logica.js") malos.push(`${relative(RAIZ, p)} → ${i}`);
      }
    }
    expect(malos).toEqual([]);
  });
  it("el núcleo y lo compartido no importan módulos, y solo index.js conoce Cloudflare", () => {
    const malos = [];
    for (const p of [...archivos(join(RAIZ, "worker/nucleo")), ...archivos(join(RAIZ, "compartido"))])
      for (const i of importes(p)) if (i.startsWith("worker/modulos")) malos.push(`${relative(RAIZ, p)} → ${i}`);
    for (const p of archivos(join(RAIZ, "worker"))) {
      if (p.endsWith("worker/index.js")) continue;
      if (/env\.(DB|ASSETS)\b/.test(readFileSync(p, "utf8"))) malos.push(`${relative(RAIZ, p)} usa env.DB o env.ASSETS`);
    }
    expect(malos).toEqual([]);
  });
  it("toda consulta que lista lleva tope", () => {
    const sin = [];
    for (const p of archivos(join(RAIZ, "worker"))) {
      const s = readFileSync(p, "utf8");
      for (const m of s.matchAll(/prepare\(\s*([`"])([\s\S]*?)\1\s*\)([\s\S]{0,400}?)\.(all|first|run)\(/g)) {
        if (m[4] === "all" && /^\s*SELECT/i.test(m[2]) && !/LIMIT/i.test(m[2])) sin.push(`${relative(RAIZ, p)}: ${m[2].slice(0, 60)}`);
      }
    }
    expect(sin).toEqual([]);
  });
});
