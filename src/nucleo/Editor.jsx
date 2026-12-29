// Crear o cambiar cualquier cosa de la oficina (isla, grupo, agente, cliente, tarea, tarea programada) en un diálogo.
import { useState } from "react";
import { CAMPOS } from "../../compartido/campos.js";
import { api } from "./api.js";
import Formulario, { deFabrica } from "./Formulario.jsx";
import { BotonAccion, BotonSeguro, Dialogo } from "./piezas.jsx";

const NOMBRES = { islas: "isla", grupos: "grupo", agentes: "agente", clientes: "cliente", tareas: "tarea", rutinas: "tarea programada" };

export default function Editor({ tabla, cosa, base, listas, alCerrar, alGuardar, sinBorrar }) {
  const campos = CAMPOS[tabla];
  const nueva = !cosa;
  const [v, setV] = useState(() => (nueva ? deFabrica(campos, base) : { ...cosa }));
  const [error, setError] = useState("");
  async function guardar() {
    setError("");
    try {
      if (nueva) await api("POST", `/api/${tabla}`, Object.fromEntries(Object.keys(campos).map((k) => [k, v[k]])));
      else {
        // Solo viaja lo que cambió, con la versión que se leyó: si otro lo tocó entre medias, se avisa.
        const cambios = Object.fromEntries(Object.keys(campos).filter((k) => JSON.stringify(v[k]) !== JSON.stringify(cosa[k])).map((k) => [k, v[k]]));
        if (Object.keys(cambios).length) await api("PATCH", `/api/${tabla}/${cosa.id}`, { ...cambios, version: cosa.version });
      }
      await alGuardar();
      alCerrar();
    } catch (e) { setError(e.message); }
  }
  return (
    <Dialogo titulo={nueva ? `Nueva ${NOMBRES[tabla]}`.replace("Nueva agente", "Nuevo agente").replace("Nueva grupo", "Nuevo grupo").replace("Nueva cliente", "Nuevo cliente") : `Cambiar ${NOMBRES[tabla]}`} alCerrar={alCerrar}
      pie={<>
        {!nueva && !sinBorrar ? <BotonSeguro hacer={async () => { try { await api("DELETE", `/api/${tabla}/${cosa.id}`); await alGuardar(); alCerrar(); } catch (e) { setError(e.message); } }}>Borrar</BotonSeguro> : <span />}
        <div className="fila"><button type="button" className="boton plano" onClick={alCerrar}>Cancelar</button><BotonAccion clase="pri" ocupado="Guardando…" hacer={guardar}>Guardar</BotonAccion></div>
      </>}>
      {error && <div className="aviso" role="alert">{error}</div>}
      <Formulario campos={campos} valor={v} alCambiar={setV} listas={listas} />
    </Dialogo>
  );
}
