// Distingue un TOQUE de un arrastre, con ratón o con dedo. Un toque es: un solo puntero, que se mueve
// 6 px o menos y se suelta pronto. Lo demás (girar, desplazar, pellizcar) no selecciona nada.
const TOPE_PX = 6;
const TOPE_MS = 800;

/**
 * @param elemento donde se escucha (la raíz de la escena)
 * @param alTocar (objetivo, x, y): `objetivo` es el elemento DOM sobre el que se EMPEZÓ a pulsar
 * @returns función que quita los listeners
 */
export function escucharToques(elemento, alTocar) {
  const vivos = new Map(); // pointerId → dónde empezó
  let anulado = false; // hubo un segundo dedo: es un gesto, no un toque

  const baja = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (vivos.size) anulado = true;
    vivos.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), objetivo: e.target, movido: false });
  };
  const mueve = (e) => {
    const p = vivos.get(e.pointerId);
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > TOPE_PX) p.movido = true;
  };
  const sube = (e) => {
    const p = vivos.get(e.pointerId);
    if (!p) return;
    vivos.delete(e.pointerId);
    const toque =
      !anulado &&
      !p.movido &&
      Math.hypot(e.clientX - p.x, e.clientY - p.y) <= TOPE_PX &&
      performance.now() - p.t <= TOPE_MS;
    if (!vivos.size) anulado = false;
    if (toque) alTocar(p.objetivo, e.clientX, e.clientY);
  };
  const cancela = (e) => {
    vivos.delete(e.pointerId);
    if (!vivos.size) anulado = false;
  };

  elemento.addEventListener("pointerdown", baja);
  elemento.addEventListener("pointermove", mueve);
  elemento.addEventListener("pointerup", sube);
  elemento.addEventListener("pointercancel", cancela);
  return () => {
    elemento.removeEventListener("pointerdown", baja);
    elemento.removeEventListener("pointermove", mueve);
    elemento.removeEventListener("pointerup", sube);
    elemento.removeEventListener("pointercancel", cancela);
  };
}
