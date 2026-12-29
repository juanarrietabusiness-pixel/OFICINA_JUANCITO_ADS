// Quién hizo qué en la oficina.
import { useEffect, useState } from "react";
import { fechaTexto } from "../../../compartido/horario.js";
import { api } from "../../nucleo/api.js";

export default function Bitacora({ oficina }) {
  const [lista, setLista] = useState(null), [error, setError] = useState("");
  const traer = async () => { try { setLista(await api("GET", "/api/bitacora")); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); }, []);
  const quien = (q) => q === "dueno" ? "Tú" : q === "dueno-mcp" ? "Tu Claude" : q === "motor-api" ? "IA por API" : q.startsWith("agente:") ? oficina.agentes.find((a) => a.id === q.slice(7))?.nombre || "Un agente" : "La oficina";
  if (error) return <div className="aviso" role="alert">{error} <button type="button" className="boton chico" onClick={traer}>Reintentar</button></div>;
  if (!lista) return <p className="dim">Trayendo…</p>;
  return (
    <div className="tarj">
      <h3>Lo último que pasó</h3>
      {!lista.length && <p className="dim chico">Todavía nada.</p>}
      {lista.map((b) => <p key={b.id} className="chico"><b>{quien(b.quien)}</b> · <span className="dim">{fechaTexto(b.cuando)}</span><br />{b.texto}</p>)}
    </div>
  );
}
