// Chatear con un agente (contesta su IA de pago) o mandarle el mensaje como tarea (suscripción de Claude). Reconoce al cliente en lo que escribes y enseña qué pasó con cada mensaje: qué hilo abrió o por qué no.
import { useEffect, useRef, useState } from "react";
import { CAMPOS, ESTADOS_TAREA, atiende, clienteNombrado } from "../../../compartido/campos.js";
import { fechaTexto } from "../../../compartido/horario.js";
import { api } from "../../nucleo/api.js";
import { BotonAccion, Dialogo } from "../../nucleo/piezas.jsx";

const HILO = { abierto: "trabajando", ronda: "espera a su ronda", pendiente: "por abrir", enviando: "abriéndose", duda: "no se sabe si salió", no_salio: "no salió" };
const ESTADOS = { espera: ["azul", "en su cola"], respuesta: null, enviando: ["", "enviando"], abierto: ["verde", "abrió un hilo"], contestado: ["verde", "contestado"], duda: ["oro", "no se sabe si salió"], no_salio: ["rojo", "no salió"] };
const nuevoEnvio = () => crypto.randomUUID();

export default function Chat({ agente, clientes, alCerrar }) {
  const [d, setD] = useState(null), [error, setError] = useState("");
  const [texto, setTexto] = useState(""), [elegido, setElegido] = useState(null); // null: el que se reconozca
  const envio = useRef(nuevoEnvio()), fin = useRef(null);
  const traer = async () => { try { setD(await api("GET", `/api/chat/${agente.id}`)); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); }, [agente.id]);
  useEffect(() => { fin.current?.scrollIntoView({ block: "end" }); }, [d?.mensajes.length]);

  const enCamino = !!d?.mensajes.some((m) => m.estado === "enviando" || m.pedidos.some((p) => ["cola", "curso", "espera_previa"].includes(p.estado) && p.disparo !== "ronda"));
  useEffect(() => { if (!enCamino) return; const t = setInterval(traer, 5000); return () => clearInterval(t); }, [enCamino, agente.id]);

  const suyos = clientes.filter((c) => atiende(agente, c));
  const nombrado = clienteNombrado(texto, clientes);
  const reconocido = nombrado && suyos.includes(nombrado) ? nombrado : null;
  const cliente = elegido ?? (reconocido?.id || "");
  const tope = CAMPOS.mensajes.texto.max, sobran = texto.trim().length - tope;
  // Cambiar el mensaje es otro envío; repetir el mismo tras un fallo de red lleva la misma marca y no dispara dos veces.
  const cambiar = (poner) => (v) => { envio.current = nuevoEnvio(); poner(v); };
  const escribir = cambiar(setTexto), elegir = cambiar(setElegido);
  const enviar = (como) => async () => {
    setError("");
    setD(await api("POST", `/api/chat/${agente.id}`, { texto, cliente_id: cliente || null, envio: envio.current, como }));
    envio.current = nuevoEnvio(); setTexto(""); setElegido(null);
  };
  let pista = "";
  if (texto.trim() && !cliente && nombrado) pista = `${agente.nombre} no atiende a ${nombrado.nombre} con sus reglas de ahora.`;
  else if (elegido === null && reconocido) pista = `Reconocí a ${reconocido.nombre}. Cámbialo si no es.`;
  const listo = d && texto.trim() && sobran <= 0;

  return (
    <Dialogo titulo={`Chat con ${agente.nombre}`} alCerrar={alCerrar} pie={
      <form className="chat-escribir" onSubmit={(e) => e.preventDefault()}>
        {d?.aviso && <div className="aviso" role="alert">{d.aviso}</div>}
        {error && <div className="aviso" role="alert">{error} {!d && <button type="button" className="boton chico" onClick={traer}>Reintentar</button>}</div>}
        <label className="campo">Cliente
          <select value={cliente} onChange={(e) => elegir(e.target.value)}><option value="">Sin cliente</option>{suyos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
        </label>
        <label className="campo">Tu mensaje
          <textarea rows={3} value={texto} onChange={(e) => escribir(e.target.value)} placeholder="Pregúntale, planea con él o pídele un trabajo" />
        </label>
        <p className="mini dim" role="status">{sobran > 0 ? `Le sobran ${sobran} letras (máximo ${tope}).` : pista}</p>
        <div className="fila">
          <BotonAccion clase="pri" ocupado="Contestando…" disabled={!listo || !!d.aviso} alError={(e) => setError(e.message)} hacer={enviar("charla")}>Enviar</BotonAccion>
          <BotonAccion ocupado="Mandando…" disabled={!listo || !!d.aviso_tarea} alError={(e) => setError(e.message)} hacer={enviar("tarea")}>Mandar como tarea</BotonAccion>
        </div>
      </form>}>
      <p className="chico dim">«Enviar» es conversar: contesta su IA de pago, y si le pides un trabajo abre la tarea. «Mandar como tarea» va directo a tu suscripción de Claude. Lo que entregue vuelve aquí.</p>
      {!d && !error && <p className="dim">Trayendo la conversación…</p>}
      {d && !d.mensajes.length && <p className="dim">Todavía no le has escrito.</p>}
      <div className="chat" role="log" aria-label={`Mensajes con ${agente.nombre}`}>
        {d?.mensajes.map((m) => {
          const [color, nombre] = ESTADOS[m.estado] || [];
          return (
            <div key={m.id} className={`burbuja ${m.de === "dueno" ? "mia" : ""}`}>
              {m.de === "agente" && <span className="mini dim">{m.nombre ? `${m.nombre} entregó · compruébalo` : agente.nombre}</span>}
              <span className="chat-texto">{m.texto}</span>
              <span className="fila mini dim">{m.cliente_nombre && <span className="et azul">{m.cliente_nombre}</span>}{nombre && <span className={`et ${color}`}>{nombre}</span>}{fechaTexto(m.creado)}</span>
              {m.detalle && <span className="chico">{m.detalle}</span>}
              {m.estado === "duda" && <span className="chico">Mira en Claude si el hilo se abrió antes de mandarlo otra vez.</span>}
              {m.estado !== "no_salio" && m.pedidos.map((p) => <span key={p.id} className="fila chico"><span className="et azul">{p.agente}</span>{["cola", "curso", "espera_previa"].includes(p.estado) ? HILO[p.disparo] : ESTADOS_TAREA[p.estado]}{p.enlace && <a className="boton chico" href={p.enlace} target="_blank" rel="noreferrer">Abrir el hilo</a>}</span>)}
              {m.estado === "no_salio" && m.de === "dueno" && <button type="button" className="boton chico" onClick={() => { escribir(m.texto); setElegido(m.cliente_id || ""); }}>Escribirlo otra vez</button>}
            </div>);
        })}
        <div ref={fin} />
      </div>
    </Dialogo>
  );
}
