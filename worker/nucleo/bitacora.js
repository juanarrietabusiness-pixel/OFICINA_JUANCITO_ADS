// Quién hizo qué. En el calendario todos los Claudes firman igual; aquí se sabe qué agente fue.
export async function anotar(ctx, tipo, texto, ref = "") {
  await ctx.db
    .prepare("INSERT INTO bitacora (espacio_id, cuando, quien, tipo, ref, texto) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(ctx.espacio, ctx.ahora, ctx.quien || "oficina", tipo, ref, String(texto).slice(0, 500)).run();
}
export async function ultimas(ctx, { ref = "", tope = 50 } = {}) {
  const q = ref
    ? ctx.db.prepare("SELECT * FROM bitacora WHERE espacio_id = ? AND ref = ? ORDER BY id DESC LIMIT ?").bind(ctx.espacio, ref, tope)
    : ctx.db.prepare("SELECT * FROM bitacora WHERE espacio_id = ? ORDER BY id DESC LIMIT ?").bind(ctx.espacio, tope);
  return (await q.all()).results;
}
