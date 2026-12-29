// El mando: dar una orden, ver qué hilos abrió, qué entregó cada uno y seguir hablando. Y la sala, donde hablan los Claudes.
import { useEffect, useRef, useState } from "react";
import { ESTADOS_TAREA, COLOR_TAREA } from "../../compartido/campos.js";
import { fechaTexto } from "../../compartido/horario.js";
import { api } from "../nucleo/api.js";
import { BotonAccion, Dialogo, Interruptor, avisar } from "../nucleo/piezas.jsx";

const HILO = { pendiente: ["", "por abrir"], enviando: ["", "abriéndose"], abierto: ["verde", "hilo abierto"], duda: ["oro", "no se sabe si se abrió"], no_salio: ["rojo", "no se abrió"] };

export default function Mando({ oficina }) {
  const [d, setD] = useState(null), [error, setError] = useState(""), [abierto, setAbierto] = useState(null);
  const [o, setO] = useState({ instruccion: "", cliente: "", agente: "", espera_el_si: false }), [mal, setMal] = useState("");
  const marca = useRef(crypto.randomUUID());
  const traer = async () => { try { setD(await api("GET", "/api/mando")); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); const t = setInterval(() => { if (!document.hidden) traer(); }, 15_000); return () => clearInterval(t); }, []);
  // Cambiar la orden es otra orden; repetirla tras un fallo de red lleva la misma marca y no abre dos hilos.
  const pon = (x) => { marca.current = crypto.randomUUID(); setO({ ...o, ...x }); };
  const nombre = (id) => [...oficina.agentes, ...oficina.clientes].find((x) => x.id === id)?.nombre;
  const mandar = async () => {
    setMal("");
    const r = await api("POST", "/api/mando", { ...o, marca: marca.current });
    const van = r.pedidos.filter((p) => p.disparo === "abierto").length;
    avisar(`${van} de ${r.pedidos.length} ${r.pedidos.length === 1 ? "pedido abrió" : "pedidos abrieron"} su hilo.${r.omitidos.length ? ` ${r.omitidos.join("; ")}.` : ""}`);
    pon({ instruccion: "", cliente: "", agente: "" });
    await traer();
  };
  return (
    <div className="pagina">
      <h2>Mando</h2>
      <div className="tarj">
        <label className="campo">Tu orden<textarea rows={3} value={o.instruccion} onChange={(e) => pon({ instruccion: e.target.value })} placeholder="Crea el contenido de D'CASA de la semana que viene" /></label>
        <label className="campo">Cliente
          <select value={o.cliente} onChange={(e) => pon({ cliente: e.target.value })}><option value="">El que diga la orden</option><option value="todos">Todos los clientes</option>{oficina.clientes.filter((c) => c.activo).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
        </label>
        <label className="campo">Agente
          <select value={o.agente} onChange={(e) => pon({ agente: e.target.value })}><option value="">Que lo decida la oficina</option>{oficina.agentes.filter((a) => a.activo).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select>
        </label>
        <Interruptor valor={o.espera_el_si} alCambiar={(v) => pon({ espera_el_si: v })}>Que espere mi sí antes de terminar</Interruptor>
        {mal && <div className="aviso" role="alert">{mal}</div>}
        <div><BotonAccion clase="pri" ocupado="Abriendo los hilos…" disabled={!o.instruccion.trim()} alError={(e) => setMal(e.message)} hacer={mandar}>Mandar</BotonAccion></div>
      </div>
      <h3>Pedidos</h3>
      {error && <div className="aviso" role="alert">{error} <button type="button" className="boton chico" onClick={traer}>Reintentar</button></div>}
      {!d && !error && <p className="dim">Trayendo los pedidos…</p>}
      {d && !d.pedidos.length && <p className="dim">Todavía no has mandado ninguno.</p>}
      <div className="lista">
        {d?.pedidos.map((t) => (
          <button key={t.id} type="button" className="item" onClick={() => setAbierto(t.id)}>
            <span className="crece"><span style={{ fontWeight: 600 }}>{t.titulo}</span>
              <span className="mini dim" style={{ display: "block" }}>{[nombre(t.agente_id), nombre(t.cliente_id), fechaTexto(t.creada)].filter(Boolean).join(" · ")}</span>
              {t.disparo_detalle && <span className="mini dim" style={{ display: "block" }}>{t.disparo_detalle}</span>}</span>
            <span className={`et ${COLOR_TAREA[t.estado]}`}>{ESTADOS_TAREA[t.estado]}</span>
          </button>
        ))}
      </div>
      <Sala />
      {abierto && <Pedido id={abierto} nombre={nombre} alCerrar={() => { setAbierto(null); traer(); }} />}
    </div>
  );
}
function Mensajes({ lista, etiqueta }) {
  return (
    <div className="chat" role="log" aria-label={etiqueta}>
      {lista.map((m) => (
        <div key={m.id} className={`burbuja ${m.de === "dueno" ? "mia" : ""}`}>
          <span className="mini dim">{m.nombre} · {fechaTexto(m.creado)}{m.de === "dueno" ? "" : " · es su reporte, compruébalo"}</span>
          <span className="chat-texto">{m.texto}</span>
        </div>))}
    </div>
  );
}
function Pedido({ id, nombre, alCerrar }) {
  const [t, setT] = useState(null), [error, setError] = useState(""), [mensaje, setMensaje] = useState("");
  const traer = async () => { try { setT(await api("GET", `/api/mando/${id}`)); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); const x = setInterval(traer, 10_000); return () => clearInterval(x); }, [id]);
  const seguir = (nuevo_hilo) => async () => {
    const r = await api("POST", `/api/mando/${id}/seguir`, { mensaje, nuevo_hilo });
    avisar(r.nota || (r.salio ? "Se abrió otro hilo con lo hablado." : r.duda ? "No se sabe si el hilo se abrió: míralo en Claude antes de repetir." : `Quedó anotado, pero no se abrió hilo: ${r.porque}`));
    setMensaje(""); await traer();
  };
  const [color, como] = HILO[t?.disparo] || [];
  const vivo = t?.estado === "curso";
  return (
    <Dialogo titulo={t?.titulo || "Pedido"} alCerrar={alCerrar} pie={t && (
      <form className="chat-escribir" onSubmit={(e) => e.preventDefault()}>
        <label className="campo">Contestar o pedir cambios<textarea rows={2} value={mensaje} maxLength={3000} onChange={(e) => setMensaje(e.target.value)} /></label>
        <div className="fila">
          <BotonAccion clase="pri" disabled={!mensaje.trim()} alError={(e) => setError(e.message)} hacer={seguir(false)}>{vivo ? "Dejárselo escrito" : "Seguir en un hilo nuevo"}</BotonAccion>
          {vivo && <BotonAccion disabled={!mensaje.trim()} alError={(e) => setError(e.message)} hacer={seguir(true)}>Se paró: abrir otro hilo</BotonAccion>}
        </div>
      </form>)}>
      {error && <div className="aviso" role="alert">{error}</div>}
      {!t && !error && <p className="dim">Trayendo el pedido…</p>}
      {t && <>
        <div className="fila"><span className={`et ${COLOR_TAREA[t.estado]}`}>{ESTADOS_TAREA[t.estado]}</span>{como && <span className={`et ${color}`}>{como}</span>}{[t.agente_id, t.cliente_id].filter(Boolean).map((x) => <span key={x} className="et">{nombre(x)}</span>)}</div>
        {t.disparo_detalle && <p className="chico">{t.disparo_detalle}</p>}
        {t.enlace && <div><a className="boton" href={t.enlace} target="_blank" rel="noreferrer">Abrir el hilo</a></div>}
        <div><h3>El pedido</h3><div className="pre">{t.texto || t.titulo}</div></div>
        {t.error && <div><h3>Por qué falló</h3><div className="pre">{t.error}</div></div>}
        {t.resultado && <div><h3>Lo que entregó</h3><p className="mini dim">Es su reporte: compruébalo en el Calendario.</p><div className="pre">{t.resultado}</div></div>}
        {t.conversacion.length > 0 && <><h3>Lo hablado</h3><Mensajes lista={t.conversacion} etiqueta="Lo hablado en este pedido" /></>}
      </>}
    </Dialogo>
  );
}
function Sala() {
  const [l, setL] = useState(null), [error, setError] = useState(""), [texto, setTexto] = useState("");
  const traer = async () => { try { setL(await api("GET", "/api/sala")); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); const t = setInterval(() => { if (!document.hidden) traer(); }, 15_000); return () => clearInterval(t); }, []);
  return (
    <section className="tarj" aria-label="La sala">
      <h3>La sala</h3>
      <p className="chico dim">Aquí hablan los agentes y los Claudes conectados. Nombra a un agente con @NOMBRE y le sale en su próximo turno. Hablar aquí no abre hilos.</p>
      {error && <div className="aviso" role="alert">{error}</div>}
      {l && !l.length && <p className="dim">Nadie ha escrito todavía.</p>}
      {l?.length > 0 && <Mensajes lista={l} etiqueta="Mensajes de la sala" />}
      <label className="campo">Tu mensaje<textarea rows={2} maxLength={3000} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
      <div><BotonAccion disabled={!texto.trim()} hacer={async () => { await api("POST", "/api/sala", { texto }); setTexto(""); await traer(); }}>Publicar</BotonAccion></div>
    </section>
  );
}
