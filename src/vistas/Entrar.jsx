import { useState } from "react";
import { api } from "../nucleo/api.js";

export default function Entrar({ alEntrar }) {
  const [clave, setClave] = useState(""), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  async function enviar(ev) {
    ev.preventDefault(); setOcupado(true); setError("");
    try { await api("POST", "/api/sesion", { clave }); alEntrar(); } catch (e) { setError(e.message); } finally { setOcupado(false); }
  }
  return (
    <div style={{ display: "grid", placeItems: "center", height: "100dvh", padding: 16 }}>
      <form className="tarj" onSubmit={enviar} style={{ width: "min(380px, 100%)" }}>
        <h1 style={{ fontSize: "var(--fs-xl)" }}>Oficina · Juancito Ads</h1>
        <p className="dim chico">Donde viven los agentes y sus tareas.</p>
        <label className="campo">Clave<input type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} required /></label>
        {error && <div className="aviso" role="alert">{error}</div>}
        <button className="boton pri" disabled={ocupado} aria-busy={ocupado}>{ocupado ? "Entrando…" : "Entrar"}</button>
      </form>
    </div>
  );
}
