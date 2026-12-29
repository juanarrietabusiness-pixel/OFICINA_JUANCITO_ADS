// La IA por API: con qué modelo corren los agentes que no usan sesión de Claude.
import { useEffect, useState } from "react";
import { api } from "../../nucleo/api.js";
import { BotonAccion, Interruptor } from "../../nucleo/piezas.jsx";

export default function IA() {
  const [d, setD] = useState(null), [v, setV] = useState(null), [error, setError] = useState(""), [ok, setOk] = useState(false);
  const traer = async () => { try { const x = await api("GET", "/api/ia"); setD(x); setV({ encendido: x.encendido, proveedor: x.proveedor, modelo: x.modelo, tope_llamadas_dia: x.tope_llamadas_dia }); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); }, []);
  if (error && !d) return <div className="aviso" role="alert">{error} <button type="button" className="boton chico" onClick={traer}>Reintentar</button></div>;
  if (!d) return <p className="dim">Trayendo…</p>;
  const prov = d.proveedores.find((p) => p.valor === v.proveedor);
  return (
    <div className="tarj">
      <h3>IA por API</h3>
      <p className="chico dim">Los agentes que «trabajan con IA por API» (hoy, el Supervisor) no abren una sesión de Claude: la oficina le pregunta a un modelo y guarda la respuesta. No gasta tu plan de Claude; se paga por uso al proveedor. Ese motor solo lee el estado de la oficina: todavía no puede leer el calendario.</p>
      <Interruptor valor={v.encendido} alCambiar={(x) => setV({ ...v, encendido: x })}>Encendida</Interruptor>
      <label className="campo">Proveedor<select value={v.proveedor} onChange={(e) => { const p = d.proveedores.find((x) => x.valor === e.target.value); setV({ ...v, proveedor: p.valor, modelo: p.modelos[0] }); }}>{d.proveedores.map((p) => <option key={p.valor} value={p.valor}>{p.nombre}</option>)}</select></label>
      <label className="campo">Modelo<select value={v.modelo} onChange={(e) => setV({ ...v, modelo: e.target.value })}>{prov.modelos.map((m) => <option key={m}>{m}</option>)}</select></label>
      <label className="campo">Tope de llamadas al día<input type="number" inputMode="numeric" min="0" max="500" value={v.tope_llamadas_dia} onChange={(e) => setV({ ...v, tope_llamadas_dia: Number(e.target.value) })} /></label>
      <p className="chico">{d.tiene_llave ? <span className="et verde">La llave del proveedor está puesta</span> : <span className="et rojo">Falta la llave</span>} <span className="dim">Hoy: {d.llamadas_hoy} llamada{d.llamadas_hoy === 1 ? "" : "s"}.</span></p>
      {!d.tiene_llave && <p className="mini dim">La llave no se pega aquí ni por el chat: va como secreto del Worker en Cloudflare, con el nombre <b>{d.secreto}</b>.</p>}
      {error && <div className="aviso" role="alert">{error}</div>}
      {ok && <div className="aviso bien" role="status">Guardado.</div>}
      <div><BotonAccion clase="pri" ocupado="Guardando…" alError={(e) => setError(e.message)} hacer={async () => { setOk(false); setError(""); const x = await api("PUT", "/api/ia", v); setD(x); setOk(true); }}>Guardar</BotonAccion></div>
    </div>
  );
}
