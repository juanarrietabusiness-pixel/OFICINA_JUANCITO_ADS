// Todos los agentes y grupos, también los desactivados: el único sitio donde se ven, para volver a activarlos.
import { api } from "../../nucleo/api.js";
import { Interruptor, avisar } from "../../nucleo/piezas.jsx";

export default function Agentes({ oficina, recargar }) {
  const pon = (tabla, x, activo) => api("PATCH", `/api/${tabla}/${x.id}`, { activo, version: x.version }).then(recargar).catch((e) => avisar(e.message));
  return (
    <>
      <p className="chico dim">Un agente desactivado no se ve en la oficina ni recibe trabajo. Sus tareas y su historia se guardan.</p>
      {oficina.todos.grupos.map((g) => (
        <section key={g.id} className="tarj" aria-label={`Grupo ${g.nombre}`}>
          <Interruptor valor={g.activo} alCambiar={(v) => pon("grupos", g, v)}><b>{g.nombre}</b><span className="mini dim" style={{ display: "block" }}>Todo el grupo</span></Interruptor>
          {oficina.todos.agentes.filter((a) => a.grupo_id === g.id).map((a) => (
            <Interruptor key={a.id} valor={a.activo} deshabilitado={!g.activo} alCambiar={(v) => pon("agentes", a, v)}>{a.nombre}<span className="mini dim" style={{ display: "block" }}>{a.puesto}</span></Interruptor>
          ))}
        </section>
      ))}
    </>
  );
}
