// Con qué IA de pago chatea UN agente: proveedor, modelo y esfuerzo. La misma pieza en su ficha y en Ajustes → API y tokens.
import { useId, useState } from "react";
import { ESFUERZOS, PROVEEDORES_IA } from "../../../compartido/ia.js";
import { api } from "../../nucleo/api.js";
import { BotonAccion, avisar } from "../../nucleo/piezas.jsx";

/** Los tres campos, para lo general y para cada agente. `general`: lo que se usa si se deja vacío. */
export function CamposIA({ v, alCambiar, general }) {
  const id = useId(), p = PROVEEDORES_IA[v.proveedor || general?.proveedor];
  return (
    <>
      <label className="campo">IA<select value={v.proveedor} onChange={(e) => alCambiar({ ...v, proveedor: e.target.value, modelo: general ? "" : PROVEEDORES_IA[e.target.value].modelos[0] })}>
        {general !== undefined && <option value="">La general</option>}{Object.entries(PROVEEDORES_IA).map(([k, x]) => <option key={k} value={k}>{x.nombre}</option>)}</select></label>
      <label className="campo">Modelo<input type="text" list={id} value={v.modelo} maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={v.proveedor ? p.modelos[0] : "El general"} onChange={(e) => alCambiar({ ...v, modelo: e.target.value.trim() })} /></label>
      <datalist id={id}>{(p ? p.modelos : []).map((m) => <option key={m} value={m} />)}</datalist>
      <label className="campo">Esfuerzo<select value={v.esfuerzo} onChange={(e) => alCambiar({ ...v, esfuerzo: e.target.value })}>
        <option value="">{general !== undefined ? "El general" : "El normal del modelo"}</option>{ESFUERZOS.filter((e) => !p || p.esfuerzos.includes(e.valor) || e.valor === v.esfuerzo).map((e) => <option key={e.valor} value={e.valor}>{e.nombre}</option>)}</select></label>
    </>
  );
}
export default function IAdeAgente({ agente, general = null, alGuardar }) {
  const antes = { proveedor: agente.chat_proveedor, modelo: agente.chat_modelo, esfuerzo: agente.chat_esfuerzo };
  const [v, setV] = useState(antes);
  const igual = JSON.stringify(v) === JSON.stringify(antes);
  return (
    <>
      <CamposIA v={v} alCambiar={setV} general={general} />
      <div><BotonAccion ocupado="Guardando…" disabled={igual} hacer={async () => {
        await api("PATCH", `/api/agentes/${agente.id}`, { chat_proveedor: v.proveedor, chat_modelo: v.modelo, chat_esfuerzo: v.esfuerzo, version: agente.version });
        await alGuardar(); avisar(`Guardado: así chatea ${agente.nombre}.`);
      }}>Guardar</BotonAccion></div>
    </>
  );
}
