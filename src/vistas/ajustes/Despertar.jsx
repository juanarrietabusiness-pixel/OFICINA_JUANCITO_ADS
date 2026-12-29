// Cuándo se despierta una sesión y el despertador de cada agente.
import { useEffect, useState } from "react";
import { fechaTexto } from "../../../compartido/horario.js";
import { REPARTIDOR } from "../../../compartido/campos.js";
import { api } from "../../nucleo/api.js";
import { BotonAccion, BotonSeguro, Dialogo, Interruptor, avisar } from "../../nucleo/piezas.jsx";

export default function Despertar({ oficina }) {
  const [d, setD] = useState(null), [error, setError] = useState(""), [poner, setPoner] = useState(null);
  const [url, setUrl] = useState(""), [token, setToken] = useState(""), [mal, setMal] = useState("");
  const traer = async () => { try { setD(await api("GET", "/api/despertar")); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); }, []);
  const nombre = (id) => [...oficina.agentes, ...oficina.clientes].find((a) => a.id === id)?.nombre || id;
  const fila = (tipo) => (a) => {
    const x = d.despertadores.find((y) => y.agente_id === a.id);
    return (
      <div key={a.id} className="item" style={{ cursor: "default", flexWrap: "wrap" }}>
        <span className="crece">{a.nombre}<span className="mini dim" style={{ display: "block" }}>{x ? (x.ultimo ? `Último: ${fechaTexto(x.ultimo)} · ${x.ultimo_estado === "ok" ? "bien" : x.ultimo_estado}` : "Puesto, sin usar") : "Sin despertador"}</span></span>
        {x && tipo === "agente" && <BotonAccion clase="chico" ocupado="Despertando…" hacer={async () => { const r = await api("POST", `/api/despertar/agente/${a.id}/ahora`); avisar(r.desperto ? `Se abrió una sesión de ${a.nombre}.` : `No se despertó: ${r.porque}`); await traer(); }}>Probar</BotonAccion>}
        <button type="button" className="boton chico" onClick={() => { setPoner({ ...a, tipo }); setUrl(""); setToken(""); setMal(""); }}>{x ? "Cambiar" : "Poner"}</button>
        {x && <BotonSeguro clase="chico rojo" hacer={async () => { await api("DELETE", `/api/despertar/${tipo}/${a.id}`); await traer(); }}>Quitar</BotonSeguro>}
      </div>
    );
  };
  if (error) return <div className="aviso" role="alert">{error} <button type="button" className="boton chico" onClick={traer}>Reintentar</button></div>;
  if (!d) return <p className="dim">Trayendo…</p>;
  return (
    <>
      <div className="tarj">
        <h3>Qué situaciones despiertan una sesión</h3>
        <p className="chico dim">Despertar abre una sesión nueva de Claude al momento. Lo que no despierta, lo ve el agente en su próxima visita. Nunca se despierta encima de una sesión que ya trabaja, ni dos veces en diez minutos. El mando y el chat son aparte: cada pedido tuyo abre su propio hilo.</p>
        {d.reglas.map((r) => (
          <Interruptor key={r.clave} valor={r.despierta} alCambiar={(v) => api("PATCH", `/api/despertar/reglas/${r.clave}`, { despierta: v }).then(traer).catch((e) => avisar(e.message))}>
            {r.titulo}{r.solo_si_urge && <span className="mini dim" style={{ display: "block" }}>Solo si esperar a su próxima visita llega tarde.</span>}
          </Interruptor>
        ))}
      </div>
      <Freno />
      <h3>El despertador de cada cliente</h3>
      <p className="chico dim">Es la dirección de disparo y la llave que da Claude al añadir un activador «API» a la tarea programada de ese cliente. Por aquí salen los pedidos generales («hazme el contenido de…»). La llave se guarda cifrada y no se vuelve a mostrar.</p>
      <div className="lista">{oficina.clientes.filter((c) => c.activo).map(fila("cliente"))}</div>
      <h3>El despertador de cada agente</h3>
      <p className="chico dim">Por aquí salen los pedidos de una sola función («un carrusel de…»). Si un agente no lo tiene, el pedido sale por el del cliente.</p>
      <div className="lista">{oficina.agentes.filter((a) => a.motor === "visita" && a.id !== REPARTIDOR).map(fila("agente"))}</div>
      {d.historial.length > 0 && <div className="tarj"><h3>Últimos despertares</h3>
        {d.historial.slice(0, 12).map((h) => <p key={h.id} className="chico"><span className={`et ${h.resultado === "ok" ? "verde" : "rojo"}`}>{h.resultado === "ok" ? "despertó" : "no pudo"}</span> {nombre(h.agente_id)} · {fechaTexto(h.cuando)} · <span className="dim">{h.motivo}{h.detalle ? ` — ${h.detalle}` : ""}</span></p>)}</div>}
      {poner && (
        <Dialogo titulo={`Despertador de ${poner.nombre}`} alCerrar={() => setPoner(null)} pie={<><button type="button" className="boton plano" onClick={() => setPoner(null)}>Cancelar</button>
          <BotonAccion clase="pri" ocupado="Guardando…" alError={(e) => setMal(e.message)} hacer={async () => { await api("PUT", `/api/despertar/${poner.tipo}/${poner.id}`, { url, token }); setPoner(null); await traer(); }}>Guardar</BotonAccion></>}>
          {mal && <div className="aviso" role="alert">{mal}</div>}
          <label className="campo">Dirección de disparo (Fire URL)<input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://api.anthropic.com/v1/claude_code/routines/trig_…/fire" autoComplete="off" /></label>
          <label className="campo">Llave de disparo (token)<input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" /></label>
          {poner.tipo === "cliente" && <BotonAccion clase="chico" hacer={async () => { await navigator.clipboard.writeText((await api("GET", `/api/guia/cliente/${poner.id}`)).instruccion); avisar("Instrucción copiada: pégala en su tarea programada de Claude."); }}>Copiar la instrucción de su tarea</BotonAccion>}
          <p className="mini dim">Se sacan en claude.ai/code/routines → la tarea «{poner.tipo === "cliente" ? "Cliente" : "Oficina"} · {poner.nombre}» → Editar → Activador → API.</p>
        </Dialogo>
      )}
    </>
  );
}
/** El tope de hilos: lo que corta una cadena de Claudes mandándose trabajo. */
function Freno() {
  const [f, setF] = useState(null);
  useEffect(() => { api("GET", "/api/mando").then((d) => setF(d.freno)).catch((e) => avisar(e.message)); }, []);
  if (!f) return null;
  const campo = (k, n) => <label className="campo">{n}<input type="number" min="0" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return (
    <div className="tarj">
      <h3>El freno</h3>
      <p className="chico dim">Cada hilo gasta de tu plan de Claude. Al llegar al tope no se abren más hasta que baje.</p>
      {campo("tope_hora", "Hilos por hora, como mucho")}{campo("tope_dia", "Hilos por día, como mucho")}
      <div><BotonAccion hacer={async () => { setF(await api("PUT", "/api/mando/freno", { tope_hora: Number(f.tope_hora), tope_dia: Number(f.tope_dia) })); avisar("Guardado."); }}>Guardar el freno</BotonAccion></div>
    </div>
  );
}
