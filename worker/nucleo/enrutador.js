// Un enrutador mínimo. Cada módulo declara sus rutas: { metodo, ruta: "/api/islas/:id", publica?, hacer(ctx, req) }.
import { Rechazo } from "./respuesta.js";

export function compilar(rutas) {
  return rutas.map((r) => {
    const nombres = [];
    const patron = r.ruta.replace(/:([a-z_]+)/g, (_, n) => (nombres.push(n), "([^/]+)"));
    return { ...r, exp: new RegExp(`^${patron}$`), nombres };
  });
}
export function buscar(tabla, metodo, camino) {
  let otroMetodo = false;
  for (const r of tabla) {
    const m = r.exp.exec(camino);
    if (!m) continue;
    if (r.metodo !== metodo) { otroMetodo = true; continue; }
    const p = {};
    r.nombres.forEach((n, i) => (p[n] = decodeURIComponent(m[i + 1])));
    return { ruta: r, p };
  }
  if (otroMetodo) throw new Rechazo(405, "Esa dirección existe, pero no admite esa acción.");
  return null;
}
