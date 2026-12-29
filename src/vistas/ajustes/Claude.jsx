// Montar el lado de Claude: por cada agente con sesión, el prompt para que Claude en Chrome cree su tarea programada.
import { useEffect, useState } from "react";
import { REPARTIDOR } from "../../../compartido/campos.js";
import { api } from "../../nucleo/api.js";
import { BotonAccion, Copiar, Dialogo } from "../../nucleo/piezas.jsx";

export default function Claude({ oficina }) {
  const [guia, setGuia] = useState(null), [proyecto, setProyecto] = useState(""), [desp, setDesp] = useState([]);
  useEffect(() => { api("GET", "/api/despertar").then((d) => setDesp(d.despertadores)).catch(() => {}); }, []);
  const conSesion = oficina.agentes.filter((a) => a.motor === "visita" && a.id !== REPARTIDOR);
  return (
    <>
      <div className="tarj">
        <h3>Cómo funciona</h3>
        <p className="chico dim">Cada agente con sesión de Claude es una <b>tarea programada</b> dentro de claude.ai, con dos conectores: la Oficina (le dice quién es y qué le toca) y el Calendario de Marketing (donde hace el trabajo). Esa tarea se crea en claude.ai, y la oficina no puede entrar ahí: te da el texto para que lo pegues en <b>Claude en Chrome</b>, que lo hace por ti.</p>
        <div className="fila">
          <BotonAccion hacer={async () => setProyecto((await api("GET", "/api/guia/proyecto")).prompt)}>1. Revisar qué hay ya en Claude</BotonAccion>
        </div>
        {proyecto && <><div className="pre">{proyecto}</div><Copiar texto={proyecto}>Copiar el prompt</Copiar></>}
      </div>
      <h3>2. Un prompt por agente</h3>
      <p className="chico dim">Al pedirlo se crea una <b>llave nueva</b> para ese agente, que va dentro del prompt y se ve esta única vez. Si lo pides de nuevo, la anterior sigue valiendo hasta que la revoques en Llaves.</p>
      <div className="lista">
        {conSesion.map((a) => {
          const d = desp.find((x) => x.agente_id === a.id);
          return (
            <div key={a.id} className="item" style={{ cursor: "default" }}>
              <span className="punto" style={{ background: a.color }} aria-hidden="true" />
              <span className="crece">{a.nombre} {!a.activo && <span className="et">apagado</span>}<span className="mini dim" style={{ display: "block" }}>{d ? "Tiene despertador" : "Sin despertador: solo entra a su hora"}</span></span>
              <BotonAccion clase="chico" ocupado="Preparando…" hacer={async () => setGuia({ agente: a, ...(await api("POST", `/api/guia/agente/${a.id}`)) })}>Prompt para Claude</BotonAccion>
            </div>
          );
        })}
      </div>
      {guia && (
        <Dialogo titulo={`Prompt para crear a ${guia.agente.nombre} en Claude`} alCerrar={() => setGuia(null)} pie={<><span className="mini dim">Lleva una llave: pégalo solo en tu Claude.</span><Copiar texto={guia.prompt}>Copiar el prompt</Copiar></>}>
          <p className="chico dim">Pégalo en Claude en Chrome, con claude.ai abierto en tu cuenta. Cuando termine, te dirá qué quedó creado.</p>
          <div className="pre">{guia.prompt}</div>
        </Dialogo>
      )}
    </>
  );
}
