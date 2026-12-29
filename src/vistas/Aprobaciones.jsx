// Lo que espera tu sí. Solo una persona decide aquí: ningún agente aprueba.
import { useEffect, useState } from "react";
import { fechaTexto } from "../../compartido/horario.js";
import { api } from "../nucleo/api.js";
import { BotonAccion, avisar } from "../nucleo/piezas.jsx";

const RIESGO = { bajo: "", medio: "oro", alto: "rojo" };

function Tarjeta({ ap, agente, alDecidir }) {
  const [nota, setNota] = useState(""), [urgente, setUrgente] = useState(false);
  const decidir = (decision) => alDecidir(ap, { decision, nota, urgente });
  return (
    <article className="tarj">
      <div className="entre"><div><h3>{ap.titulo}</h3><p className="chico dim">{agente?.nombre || "(agente borrado)"} · {fechaTexto(ap.creada)}</p></div>
        <div className="fila">{ap.estado === "despues" && <span className="et">lo dejaste para después</span>}<span className={`et ${RIESGO[ap.riesgo]}`}>riesgo {ap.riesgo}</span></div></div>
      <p className="mini dim">Lo que escribió el agente. Es su reporte: compruébalo antes de decir sí.</p>
      <div className="pre">{ap.borrador}</div>
      <label className="campo">Nota para el agente (opcional)<input type="text" value={nota} maxLength={1000} onChange={(e) => setNota(e.target.value)} /></label>
      {agente?.motor === "visita" && <label className="fila chico" style={{ minHeight: "var(--tap)" }}><input type="checkbox" checked={urgente} onChange={(e) => setUrgente(e.target.checked)} style={{ width: 22, height: 22 }} /> Es urgente: despiértalo ahora en lugar de esperar su próxima visita</label>}
      <div className="fila">
        <BotonAccion clase="pri" hacer={() => decidir("si")}>Sí</BotonAccion>
        <BotonAccion clase="rojo" hacer={() => decidir("no")}>No</BotonAccion>
        {ap.estado === "pendiente" && <BotonAccion clase="plano" hacer={() => decidir("despues")}>Después</BotonAccion>}
      </div>
    </article>
  );
}
export default function Aprobaciones({ oficina, recargar }) {
  const [lista, setLista] = useState(null), [error, setError] = useState("");
  const traer = async () => { try { setLista(await api("GET", "/api/aprobaciones")); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); const t = setInterval(() => { if (!document.hidden) traer(); }, 20_000); return () => clearInterval(t); }, []);
  async function alDecidir(ap, d) {
    const r = await api("POST", `/api/aprobaciones/${ap.id}/decidir`, d);
    if (d.decision === "si") avisar(r.despertar?.desperto ? "Listo: se le despertó para que lo termine ahora." : r.despertar ? `Listo. ${r.despertar.porque}` : "Listo: quedó hecho.");
    await traer(); await recargar();
  }
  return (
    <div className="pagina">
      <div><h2>Esperan tu sí</h2><p className="dim chico">Un agente dejó esto preparado y no sigue hasta que decidas.</p></div>
      {error && <div className="aviso" role="alert">{error} <button type="button" className="boton chico" onClick={traer}>Reintentar</button></div>}
      {!lista && !error && <p className="dim">Trayendo…</p>}
      {lista && !lista.length && <p className="dim">Nada espera tu sí ahora.</p>}
      {lista?.map((ap) => <Tarjeta key={ap.id} ap={ap} agente={oficina.agentes.find((a) => a.id === ap.agente_id)} alDecidir={alDecidir} />)}
    </div>
  );
}
