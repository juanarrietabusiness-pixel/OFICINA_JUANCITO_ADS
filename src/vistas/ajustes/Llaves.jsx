// Las llaves con que un Claude entra a la oficina por MCP.
import { useEffect, useState } from "react";
import { fechaTexto } from "../../../compartido/horario.js";
import { api } from "../../nucleo/api.js";
import { BotonAccion, BotonSeguro, Copiar, Dialogo } from "../../nucleo/piezas.jsx";

const OFICIOS = {
  mando: ["Mandar órdenes (Duet u otro Claude)", "Manda órdenes, ve los pedidos y habla en la sala. No enciende agentes ni cambia la oficina."],
  dueno: ["Manejar toda la oficina (tu Claude)", "Todo lo del mando y, además, crea tareas, enciende o apaga agentes y mueve clientes de isla."],
  trabajo: ["Entregar pedidos (los hilos)", "Solo sirve para que un hilo entregue el pedido cuya clave le llegó en el disparo. No puede mandar nada."],
};

export default function Llaves({ oficina }) {
  const [lista, setLista] = useState(null), [error, setError] = useState(""), [nueva, setNueva] = useState(null);
  const [oficio, setOficio] = useState("mando"), [nombreNuevo, setNombreNuevo] = useState("");
  const traer = async () => { try { setLista(await api("GET", "/api/llaves")); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); }, []);
  const nombre = (l) => (l.agente_id ? oficina.todos.agentes.find((a) => a.id === l.agente_id)?.nombre || "(agente borrado)" : OFICIOS[l.oficio || "dueno"][0]);
  return (
    <>
      <div className="tarj">
        <h3>Una llave nueva</h3>
        <label className="campo">Para qué es<select value={oficio} onChange={(e) => setOficio(e.target.value)}>{Object.entries(OFICIOS).map(([id, [n]]) => <option key={id} value={id}>{n}</option>)}</select></label>
        <p className="chico dim">{OFICIOS[oficio][1]}</p>
        <label className="campo">Nombre, para reconocerla<input type="text" value={nombreNuevo} maxLength={60} onChange={(e) => setNombreNuevo(e.target.value)} placeholder="Duet" /></label>
        <div><BotonAccion disabled={!nombreNuevo.trim()} hacer={async () => { const l = await api("POST", "/api/llaves", { nombre: nombreNuevo, oficio }); setNueva({ ...l, url: `${location.origin}/mcp/k/${l.llave}` }); setNombreNuevo(""); await traer(); }}>Crear la llave</BotonAccion></div>
        <p className="mini dim">Decir sí o no a un borrador no lo puede hacer ninguna llave: se hace solo aquí, en el panel.</p>
      </div>
      {error && <div className="aviso" role="alert">{error} <button type="button" className="boton chico" onClick={traer}>Reintentar</button></div>}
      {!lista && !error && <p className="dim">Trayendo…</p>}
      <div className="lista">
        {lista?.map((l) => (
          <div key={l.id} className="item" style={{ cursor: "default" }}>
            <span className="crece">{l.nombre} <span className="mini dim">{l.pista}</span><span className="mini dim" style={{ display: "block" }}>{nombre(l)} · {l.ultimo_uso ? `usada ${fechaTexto(l.ultimo_uso)}` : "sin usar"}</span></span>
            {l.revocada ? <span className="et rojo">revocada</span> : <BotonSeguro clase="chico rojo" hacer={async () => { await api("DELETE", `/api/llaves/${l.id}`); await traer(); }}>Revocar</BotonSeguro>}
          </div>
        ))}
      </div>
      {nueva && (
        <Dialogo titulo="Tu llave nueva" alCerrar={() => setNueva(null)} pie={<><span className="mini dim">No se vuelve a mostrar.</span><Copiar texto={nueva.url}>Copiar la dirección</Copiar></>}>
          <p className="chico dim">En claude.ai → Ajustes → Conectores → añadir conector personalizado, pega esta dirección. Lleva la llave dentro: no la compartas. En Duet u otro programa, úsala igual como servidor MCP. Sin MCP, manda la orden por POST a {location.origin}/api/mando/externo con la llave en la cabecera «Authorization: Bearer …».</p>
          <div className="pre">{nueva.url}</div>
        </Dialogo>
      )}
    </>
  );
}
