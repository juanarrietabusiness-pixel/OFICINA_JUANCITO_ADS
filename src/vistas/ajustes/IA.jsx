// API y tokens: las llaves de las IA de pago, la IA general del chat y la de cada agente, uno por uno.
import { useEffect, useState } from "react";
import { PROVEEDORES_IA, iaDe } from "../../../compartido/ia.js";
import { api } from "../../nucleo/api.js";
import { BotonAccion, BotonSeguro, Dialogo, Interruptor, avisar } from "../../nucleo/piezas.jsx";
import IAdeAgente, { CamposIA } from "../oficina/IAdeAgente.jsx";

export default function IA({ oficina, recargar }) {
  const [d, setD] = useState(null), [v, setV] = useState(null), [error, setError] = useState("");
  const [llave, setLlave] = useState(null), [valor, setValor] = useState(""), [mal, setMal] = useState(""), [abierto, setAbierto] = useState("");
  const poner = (x) => { setD(x); setV({ encendido: x.encendido, proveedor: x.proveedor, modelo: x.modelo, esfuerzo: x.esfuerzo, tope_llamadas_dia: x.tope_llamadas_dia }); setError(""); };
  const traer = async () => { try { poner(await api("GET", "/api/ia")); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); }, []);
  if (error && !d) return <div className="aviso" role="alert">{error} <button type="button" className="boton chico" onClick={traer}>Reintentar</button></div>;
  if (!d) return <p className="dim">Trayendo…</p>;
  const puesta = (p) => d.proveedores.find((x) => x.valor === p)?.tiene_llave;
  return (
    <>
      <p className="chico dim">Con estas IA se <b>chatea</b> con los agentes; se pagan por uso a cada proveedor. Las <b>tareas</b> no pasan por aquí: van siempre por tu suscripción de Claude, y sus enlaces se ponen en Despertar.</p>
      <div className="tarj">
        <h3>Las llaves</h3>
        <div className="lista">{d.proveedores.map((p) => (
          <div key={p.valor} className="item" style={{ cursor: "default", flexWrap: "wrap" }}>
            <span className="crece">{p.nombre}<span className="mini dim" style={{ display: "block" }}>{p.tiene_llave ? "Llave puesta" : `Sin llave · se saca en ${p.donde}`}</span></span>
            <button type="button" className="boton chico" onClick={() => { setLlave(p); setValor(""); setMal(""); }}>{p.tiene_llave ? "Cambiar" : "Poner"}</button>
            {p.tiene_llave && !p.por_secreto && <BotonSeguro clase="chico rojo" hacer={async () => poner(await api("DELETE", `/api/ia/llave/${p.valor}`))}>Quitar</BotonSeguro>}
          </div>))}</div>
      </div>
      <div className="tarj">
        <h3>La IA general</h3>
        <p className="mini dim">La que usa todo agente que no tenga una propia, y la que ayuda a repartir las órdenes.</p>
        <Interruptor valor={v.encendido} alCambiar={(x) => setV({ ...v, encendido: x })}>Chat con IA encendido</Interruptor>
        <CamposIA v={v} alCambiar={setV} />
        <label className="campo">Tope de llamadas al día<input type="number" inputMode="numeric" min="0" max="2000" value={v.tope_llamadas_dia} onChange={(e) => setV({ ...v, tope_llamadas_dia: e.target.value })} /></label>
        <p className="chico dim">{d.tiene_llave ? "" : "Falta la llave de esta IA. "}En 24 horas: {d.llamadas_hoy} llamada{d.llamadas_hoy === 1 ? "" : "s"}, {(d.tokens_hoy.entrada + d.tokens_hoy.salida).toLocaleString("es")} tokens.</p>
        {error && <div className="aviso" role="alert">{error}</div>}
        <div><BotonAccion clase="pri" ocupado="Guardando…" alError={(e) => setError(e.message)} hacer={async () => { poner(await api("PUT", "/api/ia", { ...v, tope_llamadas_dia: Number(v.tope_llamadas_dia) })); avisar("Guardado."); }}>Guardar</BotonAccion></div>
      </div>
      <h3>Cada agente</h3>
      <div className="lista">{oficina.agentes.map((a) => {
        const ia = iaDe(a, d), propia = a.chat_proveedor || a.chat_modelo || a.chat_esfuerzo;
        return (
          <div key={a.id} className="tarj">
            <div className="entre">
              <div><b>{a.nombre}</b><p className="mini dim">{PROVEEDORES_IA[ia.proveedor].nombre} · {ia.modelo}{propia ? "" : " · la general"}</p></div>
              <div className="fila">{!puesta(ia.proveedor) && <span className="et rojo">falta la llave</span>}<button type="button" className="boton chico" aria-expanded={abierto === a.id} aria-label={`Cambiar la IA de ${a.nombre}`} onClick={() => setAbierto(abierto === a.id ? "" : a.id)}>{abierto === a.id ? "Cerrar" : "Cambiar"}</button></div>
            </div>
            {abierto === a.id && <IAdeAgente key={a.version} agente={a} general={d} alGuardar={recargar} />}
          </div>);
      })}</div>
      {llave && (
        <Dialogo titulo={`Llave de ${llave.nombre}`} alCerrar={() => setLlave(null)} pie={<><button type="button" className="boton plano" onClick={() => setLlave(null)}>Cancelar</button>
          <BotonAccion clase="pri" ocupado="Guardando…" disabled={!valor.trim()} alError={(e) => setMal(e.message)} hacer={async () => { poner(await api("PUT", `/api/ia/llave/${llave.valor}`, { llave: valor })); setLlave(null); setValor(""); }}>Guardar</BotonAccion></>}>
          {mal && <div className="aviso" role="alert">{mal}</div>}
          <label className="campo">Llave de API<input type="password" value={valor} autoComplete="off" onChange={(e) => setValor(e.target.value)} /></label>
          <p className="mini dim">Se saca en {llave.donde}. Se guarda cifrada y no se vuelve a mostrar. Al ponerla se enciende el chat.</p>
        </Dialogo>
      )}
    </>
  );
}
