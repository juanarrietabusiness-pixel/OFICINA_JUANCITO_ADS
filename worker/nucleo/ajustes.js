// Ajustes del espacio: clave → valor JSON. Lo que no está guardado sale con su valor de fábrica.
export async function leerAjuste(ctx, clave, fabrica) {
  const f = await ctx.db.prepare("SELECT valor FROM ajustes WHERE espacio_id = ? AND clave = ?").bind(ctx.espacio, clave).first();
  if (!f) return fabrica;
  try { return { ...fabrica, ...JSON.parse(f.valor) }; } catch { return fabrica; }
}
export async function guardarAjuste(ctx, clave, valor) {
  await ctx.db.prepare("INSERT INTO ajustes (espacio_id, clave, valor) VALUES (?, ?, ?) ON CONFLICT(espacio_id, clave) DO UPDATE SET valor = excluded.valor")
    .bind(ctx.espacio, clave, JSON.stringify(valor)).run();
}
