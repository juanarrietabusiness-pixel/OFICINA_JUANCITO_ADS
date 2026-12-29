// Escribirle a un agente. Reconoce al cliente en lo que escribes y enseña qué pasó con cada mensaje: qué hilo abrió o por qué no.
import { useEffect, useRef, useState } from "react";
import { CAMPOS, atiende, clienteNombrado } from "../../../compartido/campos.js";
import { fechaTexto } from "../../../compartido/horario.js";
import { api } from "../../nucleo/api.js";
import { BotonAccion, Dialogo } from "../../nucleo/piezas.jsx";

const ESTADOS = { enviando: ["", "enviando"], abierto: ["verde", "abrió un hilo"], contestado: ["verde", "contestado"], duda: ["oro", "no se sabe si salió"], no_salio: ["rojo", "no salió"] };
const nuevoEnvio = () => crypto.randomUUID();

export default function Chat({ agente, clientes, alCerrar }) {
  const [d, setD] = useState(null), [error, setError] = useState("");
  const [texto, setTexto] = useState(""), [elegido, setElegido] = useState(null); // null: el que se reconozca
  const envio = useRef(nuevoEnvio()), fin = useRef(null);
  const porApi = agente.motor === "api";
  const traer = async () => { try { setD(await api("GET", `/api/chat/${agente.id}`)); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); }, [agente.id]);
  useEffect(() => { fin.current?.scrollIntoView({ block: "end" }); }, [d?.mensajes.length]);

  const enCamino = !!d?.mensajes.some((m) => m.estado === "enviando" || m.pedido === "curso");
  useEffect(() => { if (!enCamino) return; const t = setInterval(traer, 5000); return () => clearInterval(t); }, [enCamino, agente.id]);

  const suyos = clientes.filter((c) => atiende(agente, c));
  const nombrado = clienteNombrado(texto, clientes);
  const reconocido = nombrado && suyos.includes(nombrado) ? nombrado : null;
  const cliente = elegido ?? (reconocido?.id || "");
  const tope = CAMPOS.mensajes.texto.max, sobran = texto.trim().length - tope;
  // Cambiar el mensaje es otro envío; repetir el mismo tras un fallo de red lleva la misma marca y no dispara dos veces.
  const cambiar = (poner) => (v) => { envio.current = nuevoEnvio(); poner(v); };
  const escribir = cambiar(setTexto), elegir = cambiar(setElegido);
  const enviar = async () => {
    setError("");
    setD(await api("POST", `/api/chat/${agente.id}`, { texto, cliente_id: cliente || null, envio: envio.current }));
    envio.current = nuevoEnvio(); setTexto(""); setElegido(null);
  };
  let pista = "";
  if (texto.trim() && !cliente) pista = nombrado ? `${agente.nombre} no atiende a ${nombrado.nombre} con sus reglas de ahora.` : porApi ? "" : "No reconozco a ningún cliente en el mensaje. Elígelo arriba si el pedido es de uno.";
  else if (elegido === null && reconocido) pista = `Reconocí a ${reconocido.nombre}. Cámbialo si no es.`;

  return (
    <Dialogo titulo={`Chat con ${agente.nombre}`} alCerrar={alCerrar} pie={
      <form className="chat-escribir" onSubmit={(e) => e.preventDefault()}>
        {d?.aviso && <div className="aviso" role="alert">{d.aviso}</div>}
        {error && <div className="aviso" role="alert">{error} {!d && <button type="button" className="boton chico" onClick={traer}>Reintentar</button>}</div>}
        <label className="campo">Cliente
          <select value={cliente} onChange={(e) => elegir(e.target.value)}><option value="">Sin cliente</option>{suyos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
        </label>
        <label className="campo">Tu pedido
          <textarea rows={3} value={texto} onChange={(e) => escribir(e.target.value)} placeholder={porApi ? "¿Qué quieres saber?" : "Hazme el contenido de…"} />
        </label>
        <p className="mini dim" role="status">{sobran > 0 ? `Le sobran ${sobran} letras (máximo ${tope}).` : pista}</p>
        <BotonAccion clase="pri" ocupado={porApi ? "Contestando…" : "Abriendo el hilo…"} disabled={!d || !!d.aviso || !texto.trim() || sobran > 0} alError={(e) => setError(e.message)} hacer={enviar}>Enviar</BotonAccion>
      </form>}>
      <p className="chico dim">{porApi ? "Contesta aquí mismo con la IA por API. Lee y resume la oficina; no toca el calendario." : "Cada mensaje abre un hilo nuevo en Claude, y ahí trabaja. Lo que entregue vuelve aquí. Para seguir hablando de ese pedido, entra a su hilo o al Mando."}</p>
      {!d && !error && <p className="dim">Trayendo la conversación…</p>}
      {d && !d.mensajes.length && <p className="dim">Todavía no le has escrito.</p>}
      <div className="chat" role="log" aria-label={`Mensajes con ${agente.nombre}`}>
        {d?.mensajes.map((m) => {
          const [color, nombre] = ESTADOS[m.estado] || [];
          return (
            <div key={m.id} className={`burbuja ${m.de === "dueno" ? "mia" : ""}`}>
              {m.de === "agente" && <span className="mini dim">{agente.nombre} · es su reporte, compruébalo</span>}
              <span className="chat-texto">{m.texto}</span>
              <span className="fila mini dim">{m.cliente_nombre && <span className="et azul">{m.cliente_nombre}</span>}{nombre && <span className={`et ${color}`}>{nombre}</span>}{fechaTexto(m.creado)}</span>
              {m.detalle && <span className="chico">{m.detalle}</span>}
              {m.estado === "duda" && <span className="chico">Mira en Claude si el hilo se abrió antes de mandarlo otra vez.</span>}
              {m.enlace && <a className="boton chico" href={m.enlace} target="_blank" rel="noreferrer">Abrir el hilo</a>}
              {m.estado === "no_salio" && <button type="button" className="boton chico" onClick={() => { escribir(m.texto); setElegido(m.cliente_id || ""); }}>Escribirlo otra vez</button>}
            </div>);
        })}
        <div ref={fin} />
      </div>
    </Dialogo>
  );
}
