// Dibuja un formulario desde compartido/campos.js. Un campo nuevo allá aparece aquí solo.
import { DIAS, instante, partes } from "../../compartido/horario.js";
import { Interruptor } from "./piezas.jsx";

const dd = (n) => String(n).padStart(2, "0");
/** ms ↔ el valor de un <input type="datetime-local">, leído como hora de Panamá. */
const aLocal = (ms) => { if (!ms) return ""; const p = partes(ms); return `${p.a}-${dd(p.m + 1)}-${dd(p.d)}T${dd(p.h)}:${dd(p.min)}`; };
const deLocal = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(s || ""); return m ? instante(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null; };

function Cuando({ valor, alCambiar }) {
  const c = valor || { tipo: "semanal", hora: "09:00", dias: [1] };
  const pon = (x) => alCambiar({ ...c, ...x });
  return (
    <div className="lista">
      <div className="fila">
        <select aria-label="Cada cuánto" value={c.tipo} onChange={(e) => pon({ tipo: e.target.value, dias: c.dias || [1], dia: c.dia || 1 })}>
          <option value="diaria">Todos los días</option><option value="laborables">De lunes a viernes</option>
          <option value="semanal">Algunos días de la semana</option><option value="mensual">Un día del mes</option>
        </select>
        <input type="time" aria-label="Hora (Panamá)" value={c.hora} onChange={(e) => pon({ hora: e.target.value })} style={{ width: 130 }} />
      </div>
      {c.tipo === "semanal" && <div className="chips">{[1, 2, 3, 4, 5, 6, 0].map((d) => (
        <button key={d} type="button" className="chip" aria-pressed={c.dias.includes(d)} onClick={() => pon({ dias: c.dias.includes(d) ? c.dias.filter((x) => x !== d) : [...c.dias, d] })}>{DIAS[d]}</button>))}</div>}
      {c.tipo === "mensual" && <select aria-label="Día del mes" value={c.dia} onChange={(e) => pon({ dia: Number(e.target.value) })}>
        {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>Día {i + 1}</option>)}<option value={-1}>El último día</option></select>}
    </div>
  );
}

export function Campo({ clave, def, valor, alCambiar, listas }) {
  const pon = (v) => alCambiar(clave, v);
  if (def.tipo === "bool") return <Interruptor valor={valor} alCambiar={pon}>{def.nombre}</Interruptor>;
  let control;
  switch (def.tipo) {
    case "texto": control = <input type="text" value={valor ?? ""} maxLength={def.max} onChange={(e) => pon(e.target.value)} />; break;
    case "largo": control = <><textarea value={valor ?? ""} maxLength={def.max} rows={def.max > 1000 ? 7 : 3} onChange={(e) => pon(e.target.value)} /><span className="mini">{(valor ?? "").length} de {def.max}</span></>; break;
    case "entero": control = <input type="number" inputMode="numeric" min={def.min} max={def.max} value={valor ?? ""} onChange={(e) => pon(e.target.value === "" ? "" : Number(e.target.value))} />; break;
    case "color": control = <input type="color" value={valor || def.defecto} onChange={(e) => pon(e.target.value.toUpperCase())} />; break;
    case "opcion": control = <select value={valor ?? ""} onChange={(e) => pon(e.target.value)}>{def.opciones.map((o) => <option key={o.valor} value={o.valor}>{o.nombre}</option>)}</select>; break;
    case "ref": control = <select value={valor ?? ""} onChange={(e) => pon(e.target.value || null)}>
      {!def.requerido && <option value="">{def.vacio || "Ninguno"}</option>}{def.requerido && !valor && <option value="">Elige…</option>}
      {valor && !(listas[def.tabla] || []).some((x) => x.id === valor) && <option value={valor}>El de ahora (desactivado)</option>}
      {(listas[def.tabla] || []).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>; break;
    case "lista": {
      const v = valor || [];
      control = <div className="chips">
        <button type="button" className="chip" aria-pressed={!v.length} onClick={() => pon([])}>{def.vacio}</button>
        {(listas[def.tabla] || []).map((x) => <button key={x.id} type="button" className="chip" aria-pressed={v.includes(x.id)} onClick={() => pon(v.includes(x.id) ? v.filter((i) => i !== x.id) : [...v, x.id])}>{x.nombre}</button>)}
      </div>; break;
    }
    case "fecha": control = <input type="datetime-local" value={aLocal(valor)} onChange={(e) => pon(deLocal(e.target.value))} />; break;
    case "cuando": control = <Cuando valor={valor} alCambiar={pon} />; break;
    default: control = null;
  }
  // Los grupos de botones no van dentro de <label>: un label con varios controles confunde al lector de pantalla.
  const grupo = def.tipo === "lista" || def.tipo === "cuando";
  return grupo
    ? <div className="campo" role="group" aria-label={def.nombre} style={{ display: "grid", gap: 6 }}><span className="chico dim">{def.nombre}</span>{control}</div>
    : <label className="campo">{def.nombre}{control}</label>;
}
/** Los valores de fábrica de una cosa nueva. */
export function deFabrica(campos, base = {}) {
  const o = {};
  for (const [k, d] of Object.entries(campos)) o[k] = d.defecto ?? (d.tipo === "lista" ? [] : d.tipo === "bool" ? false : d.tipo === "ref" || d.tipo === "fecha" ? null : d.tipo === "cuando" ? { tipo: "semanal", hora: "09:00", dias: [1] } : "");
  return { ...o, ...base };
}
export default function Formulario({ campos, valor, alCambiar, listas = {}, solo }) {
  return <>{Object.entries(campos).filter(([k]) => !solo || solo.includes(k)).map(([k, def]) => <Campo key={k} clave={k} def={def} valor={valor[k]} alCambiar={(c, v) => alCambiar({ ...valor, [c]: v })} listas={listas} />)}</>;
}
