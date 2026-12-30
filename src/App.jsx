// El armazón: entra, trae la foto de la oficina y reparte entre las vistas.
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { api } from "./nucleo/api.js";
import { Avisos } from "./nucleo/piezas.jsx";
import Entrar from "./vistas/Entrar.jsx";

const VISTAS = [
  { id: "oficina", nombre: "Oficina", icono: "⬡", Vista: lazy(() => import("./vistas/Oficina.jsx")) },
  { id: "mando", nombre: "Mando", icono: "➤", Vista: lazy(() => import("./vistas/Mando.jsx")) },
  { id: "tareas", nombre: "Tareas", icono: "☑", Vista: lazy(() => import("./vistas/Tareas.jsx")) },
  { id: "programadas", nombre: "Automatizaciones", icono: "◷", Vista: lazy(() => import("./vistas/Programadas.jsx")) },
  { id: "aprobaciones", nombre: "Tu sí", icono: "✓", Vista: lazy(() => import("./vistas/Aprobaciones.jsx")) },
  { id: "ajustes", nombre: "Ajustes", icono: "⚙", Vista: lazy(() => import("./vistas/Ajustes.jsx")) },
];
const vistaDeLaDireccion = () => VISTAS.find((v) => v.id === location.pathname.slice(1))?.id || "oficina";

/** Lo desactivado no se ve en ninguna parte: `agentes` y `grupos` son solo lo vivo. En `todos` queda lo demás, para poner
 *  nombre a lo que ya hicieron y para volver a activarlo en Ajustes → Agentes. */
function soloLoVivo(o) {
  const grupos = o.grupos.filter((g) => g.activo), ids = new Set(grupos.map((g) => g.id));
  return { ...o, grupos, agentes: o.agentes.filter((a) => a.activo && ids.has(a.grupo_id)), todos: { grupos: o.grupos, agentes: o.agentes } };
}
export default function App() {
  const [dentro, setDentro] = useState(null);
  const [vista, setVista] = useState(vistaDeLaDireccion);
  const [oficina, setOficina] = useState(null);
  const [error, setError] = useState(""), [parte, setParte] = useState(null); // la sección de Ajustes a la que se va

  const recargar = useCallback(async () => {
    try { setOficina(soloLoVivo(await api("GET", "/api/oficina"))); setError(""); }
    catch (e) { if (e.estado === 401) setDentro(false); else setError(e.message); }
  }, []);
  useEffect(() => { api("GET", "/api/sesion").then((s) => setDentro(s.dentro)).catch(() => setDentro(false)); }, []);
  useEffect(() => {
    if (!dentro) return;
    recargar();
    const t = setInterval(() => { if (!document.hidden) recargar(); }, 20_000);
    return () => clearInterval(t);
  }, [dentro, recargar]);
  useEffect(() => { const oir = () => setVista(vistaDeLaDireccion()); window.addEventListener("popstate", oir); return () => window.removeEventListener("popstate", oir); }, []);
  const ir = (id, seccion = null) => { setParte(seccion); history.pushState(null, "", id === "oficina" ? "/" : `/${id}`); setVista(id); };

  if (dentro === null) return <div className="pagina dim">Abriendo la oficina…</div>;
  if (!dentro) return <Entrar alEntrar={() => setDentro(true)} />;
  const actual = VISTAS.find((v) => v.id === vista);
  const botones = VISTAS.map((v) => (
    <button key={v.id} type="button" aria-current={v.id === vista ? "page" : undefined} onClick={() => ir(v.id)}>
      <span aria-hidden="true">{v.icono}</span><span>{v.nombre}</span>
      {v.id === "aprobaciones" && oficina?.esperan_tu_si > 0 && <span className="cuenta" aria-label={`${oficina.esperan_tu_si} esperan tu sí`}>{oficina.esperan_tu_si}</span>}
    </button>));
  return (
    <div className="app">
      <header className="cabecera"><span className="marca">Oficina · Juancito Ads</span><nav className="nav" aria-label="Secciones">{botones}</nav></header>
      <main className="cuerpo">
        {error && <div className="pagina"><div className="aviso" role="alert">{error} <button type="button" className="boton chico" onClick={recargar}>Reintentar</button></div></div>}
        {oficina ? <Suspense fallback={<div className="pagina dim">Cargando…</div>}><actual.Vista oficina={oficina} recargar={recargar} ir={ir} parte={parte} /></Suspense> : !error && <div className="pagina dim">Trayendo la oficina…</div>}
      </main>
      <nav className="nav-abajo" aria-label="Secciones">{botones}</nav>
      <Avisos />
    </div>
  );
}
