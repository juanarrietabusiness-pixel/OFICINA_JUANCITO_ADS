// Piezas pequeñas que usa todo el panel.
import { useEffect, useId, useRef, useState } from "react";

export function Interruptor({ valor, alCambiar, children, deshabilitado }) {
  return (
    <button type="button" role="switch" aria-checked={!!valor} className="interruptor" disabled={deshabilitado} onClick={() => alCambiar(!valor)}>
      <span>{children}</span><span className="riel" aria-hidden="true" />
    </button>
  );
}
/** Un botón que hace algo en el servidor: se ocupa, y si falla dice por qué. */
export function BotonAccion({ hacer, children, clase = "", ocupado = "Un momento…", alError, ...resto }) {
  const [e, setE] = useState("idle");
  return (
    <button type="button" className={`boton ${clase}`} aria-busy={e === "ocupado"} disabled={e === "ocupado" || resto.disabled}
      onClick={async () => { setE("ocupado"); try { await hacer(); } catch (err) { alError ? alError(err) : window.dispatchEvent(new CustomEvent("oficina:aviso", { detail: err.message })); } finally { setE("idle"); } }}>
      {e === "ocupado" ? ocupado : children}
    </button>
  );
}
export function Dialogo({ titulo, alCerrar, children, pie }) {
  const ref = useRef(null), idT = useId();
  useEffect(() => {
    const antes = document.activeElement;
    ref.current?.querySelector("input, textarea, select, button")?.focus();
    const tecla = (ev) => { if (ev.key === "Escape") alCerrar(); };
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("keydown", tecla); antes?.focus?.(); };
  }, []);
  return (
    <div className="velo" onMouseDown={(ev) => { if (ev.target === ev.currentTarget) alCerrar(); }}>
      <div className="dialogo" role="dialog" aria-modal="true" aria-labelledby={idT} ref={ref}>
        <header><h2 id={idT}>{titulo}</h2><button type="button" className="boton plano" aria-label="Cerrar" onClick={alCerrar}>✕</button></header>
        <div className="medio">{children}</div>
        {pie && <footer>{pie}</footer>}
      </div>
    </div>
  );
}
/** Pide un segundo toque antes de algo que no se deshace. */
export function BotonSeguro({ hacer, children, pregunta = "¿Seguro? Toca otra vez", clase = "rojo" }) {
  const [arma, setArma] = useState(false);
  useEffect(() => { if (!arma) return; const t = setTimeout(() => setArma(false), 4000); return () => clearTimeout(t); }, [arma]);
  return arma
    ? <BotonAccion clase={clase} hacer={async () => { await hacer(); setArma(false); }}>{pregunta}</BotonAccion>
    : <button type="button" className={`boton ${clase}`} onClick={() => setArma(true)}>{children}</button>;
}
export function Copiar({ texto, children = "Copiar" }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className="boton chico" onClick={async () => { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 2000); }}>{ok ? "Copiado ✓" : children}</button>;
}
export function Avisos() {
  const [texto, setTexto] = useState("");
  useEffect(() => {
    let t;
    const oir = (ev) => { setTexto(ev.detail); clearTimeout(t); t = setTimeout(() => setTexto(""), 7000); };
    window.addEventListener("oficina:aviso", oir);
    return () => window.removeEventListener("oficina:aviso", oir);
  }, []);
  return <div role="status" aria-live="polite" style={{ position: "fixed", left: 16, right: 16, bottom: 76, zIndex: 60, display: "grid", placeItems: "center", pointerEvents: "none" }}>
    {texto && <div className="aviso" style={{ boxShadow: "var(--sombra)", maxWidth: 520 }}>{texto}</div>}
  </div>;
}
export const avisar = (texto) => window.dispatchEvent(new CustomEvent("oficina:aviso", { detail: texto }));
