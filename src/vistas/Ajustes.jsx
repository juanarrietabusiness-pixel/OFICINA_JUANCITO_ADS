// Ajustes: el lado de Claude, cuándo se despierta, los agentes, las IA del chat, las llaves y la bitácora.
import { useState } from "react";
import Agentes from "./ajustes/Agentes.jsx";
import Claude from "./ajustes/Claude.jsx";
import Despertar from "./ajustes/Despertar.jsx";
import IA from "./ajustes/IA.jsx";
import Llaves from "./ajustes/Llaves.jsx";
import Bitacora from "./ajustes/Bitacora.jsx";

const PARTES = [["claude", "Claude", Claude], ["despertar", "Despertar", Despertar], ["ia", "API y tokens", IA], ["agentes", "Agentes", Agentes], ["llaves", "Llaves", Llaves], ["bitacora", "Bitácora", Bitacora]];

export default function Ajustes(props) {
  const [parte, setParte] = useState(props.parte || "claude");
  const Parte = PARTES.find((p) => p[0] === parte)[2];
  return (
    <div className="pagina">
      <h2>Ajustes</h2>
      <div className="chips" role="tablist" aria-label="Secciones de ajustes">
        {PARTES.map(([id, n]) => <button key={id} type="button" role="tab" aria-selected={parte === id} aria-pressed={parte === id} className="chip" onClick={() => setParte(id)}>{n}</button>)}
      </div>
      <Parte {...props} />
    </div>
  );
}
