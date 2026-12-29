// Las llaves con que un Claude entra a la oficina por MCP.
import { useEffect, useState } from "react";
import { fechaTexto } from "../../../compartido/horario.js";
import { api } from "../../nucleo/api.js";
import { BotonAccion, BotonSeguro, Copiar, Dialogo } from "../../nucleo/piezas.jsx";

export default function Llaves({ oficina }) {
  const [lista, setLista] = useState(null), [error, setError] = useState(""), [nueva, setNueva] = useState(null);
  const traer = async () => { try { setLista(await api("GET", "/api/llaves")); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); }, []);
  const nombre = (id) => (id ? oficina.agentes.find((a) => a.id === id)?.nombre || "(agente borrado)" : "Dueño: maneja la oficina");
  return (
    <>
      <div className="tarj">
        <h3>La llave de tu Claude</h3>
        <p className="chico dim">Con una llave de dueño, tu Claude puede ver la oficina, dejar tareas, encender o apagar agentes y mover clientes de isla. Decir sí o no a un borrador se hace solo aquí, en el panel.</p>
        <div><BotonAccion hacer={async () => { const l = await api("POST", "/api/llaves", { nombre: "Mi Claude" }); setNueva({ ...l, url: `${location.origin}/mcp/k/${l.llave}` }); await traer(); }}>Crear una llave de dueño</BotonAccion></div>
      </div>
      {error && <div className="aviso" role="alert">{error} <button type="button" className="boton chico" onClick={traer}>Reintentar</button></div>}
      {!lista && !error && <p className="dim">Trayendo…</p>}
      <div className="lista">
        {lista?.map((l) => (
          <div key={l.id} className="item" style={{ cursor: "default" }}>
            <span className="crece">{l.nombre} <span className="mini dim">{l.pista}</span><span className="mini dim" style={{ display: "block" }}>{nombre(l.agente_id)} · {l.ultimo_uso ? `usada ${fechaTexto(l.ultimo_uso)}` : "sin usar"}</span></span>
            {l.revocada ? <span className="et rojo">revocada</span> : <BotonSeguro clase="chico rojo" hacer={async () => { await api("DELETE", `/api/llaves/${l.id}`); await traer(); }}>Revocar</BotonSeguro>}
          </div>
        ))}
      </div>
      {nueva && (
        <Dialogo titulo="Tu llave nueva" alCerrar={() => setNueva(null)} pie={<><span className="mini dim">No se vuelve a mostrar.</span><Copiar texto={nueva.url}>Copiar la dirección</Copiar></>}>
          <p className="chico dim">En claude.ai → Ajustes → Conectores → añadir conector personalizado, pega esta dirección. Lleva la llave dentro: no la compartas.</p>
          <div className="pre">{nueva.url}</div>
        </Dialogo>
      )}
    </>
  );
}
