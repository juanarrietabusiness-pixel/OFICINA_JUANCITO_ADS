// Lo elegido en la oficina: un agente, una isla, un cliente o un grupo, con sus interruptores a mano.
import { useState } from "react";
import { MODOS, REPARTIDOR, atiende } from "../../../compartido/campos.js";
import { api } from "../../nucleo/api.js";
import { BotonAccion, Interruptor, avisar } from "../../nucleo/piezas.jsx";
import Chat from "./Chat.jsx";
import IAdeAgente from "./IAdeAgente.jsx";

const TITULOS = { agente: "Agente", isla: "Isla", cliente: "Cliente", grupo: "Grupo" };
const TABLAS = { agente: "agentes", isla: "islas", cliente: "clientes", grupo: "grupos" };

export default function Ficha({ tipo, cosa, oficina, recargar, ir, alCerrar, alEditar, alSeleccionar }) {
  const [chat, setChat] = useState(false);
  const pon = (datos) => api("PATCH", `/api/${TABLAS[tipo]}/${cosa.id}`, { ...datos, version: cosa.version }).then(recargar).catch((e) => avisar(e.message));
  const grupo = tipo === "agente" && oficina.grupos.find((g) => g.id === cosa.grupo_id);
  const equipo = tipo === "agente" ? oficina.agentes.filter((a) => a.jefe_id === cosa.id) : [];
  return (
    <>
      <div className="entre">
        <div><span className="mini dim">{TITULOS[tipo]}</span><h2>{cosa.nombre}</h2></div>
        <button type="button" className="boton plano" aria-label="Cerrar el detalle" onClick={alCerrar}>✕</button>
      </div>

      {tipo === "agente" && <>
        <p className="chico"><b>{cosa.puesto}</b></p>
        {cosa.hace && <p className="chico dim">{cosa.hace}</p>}
        <div className="fila"><span className="et" style={{ color: grupo?.color }}>{grupo?.nombre}</span><span className="et azul">{cosa.modo === "ronda" ? "Trabaja por rondas" : "Trabaja al momento"}</span>{cosa.lider && <span className="et oro">Lidera</span>}</div>
        <button type="button" className="boton pri" onClick={() => setChat(true)}>Chatear con {cosa.nombre}</button>
        {cosa.id === REPARTIDOR && <button type="button" className="boton" onClick={() => ir("mando")}>Darle una orden</button>}
        {chat && <Chat key={cosa.id} agente={cosa} clientes={oficina.clientes} alCerrar={() => setChat(false)} />}
        <div className="tarj">
          <Interruptor valor={cosa.activo} alCambiar={(v) => { pon({ activo: v }); avisar(`${cosa.nombre} quedó desactivado y ya no se ve. Vuelve en Ajustes → Agentes.`); }}>Activo<span className="mini dim" style={{ display: "block" }}>Desactivado, desaparece de la oficina y no recibe trabajo. Vuelve en Ajustes → Agentes.</span></Interruptor>
          <Interruptor valor={cosa.visible} alCambiar={(v) => pon({ visible: v })}>Se ve en la oficina</Interruptor>
        </div>
        <div className="tarj">
          <h3>Cuando chateas con él</h3>
          <p className="mini dim">Usa una IA de pago. Lo vacío es lo general de Ajustes → API y tokens.</p>
          <IAdeAgente key={`${cosa.id}-${cosa.version}`} agente={cosa} alGuardar={recargar} />
        </div>
        <div className="tarj">
          <h3>Cuando hace una tarea</h3>
          <p className="mini dim">Usa siempre tu suscripción de Claude.</p>
          {cosa.id !== REPARTIDOR && <label className="campo">Cuándo<select value={cosa.modo} onChange={(e) => pon({ modo: e.target.value })}>{MODOS.map((m) => <option key={m.valor} value={m.valor}>{m.nombre}</option>)}</select></label>}
          <label className="campo">Su jefe<select value={cosa.jefe_id || ""} onChange={(e) => pon({ jefe_id: e.target.value || null })}><option value="">Nadie</option>{oficina.agentes.filter((a) => a.id !== cosa.id).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
          {equipo.length > 0 && <p className="chico dim">Delega en: {equipo.map((a) => a.nombre).join(" · ")}</p>}
        </div>
        <div>
          <h3>Atiende a</h3>
          <p className="chico dim">{oficina.clientes.filter((c) => atiende(cosa, c)).map((c) => c.nombre).join(" · ") || "A ningún cliente con sus reglas de ahora."}</p>
        </div>
        <p className="chico dim">En cola: {cosa.cuenta?.cola || 0} · en curso: {cosa.cuenta?.curso || 0} · esperan tu sí: {cosa.cuenta?.espera_ok || 0} · fallaron: {cosa.cuenta?.fallida || 0}</p>
        <div className="fila">
          <button type="button" className="boton" onClick={alEditar}>Cambiar</button>
          <button type="button" className="boton" onClick={() => ir("tareas")}>Sus tareas</button>
          {cosa.id !== REPARTIDOR && <BotonAccion ocupado="Despertando…" hacer={async () => { const r = await api("POST", `/api/despertar/agente/${cosa.id}/ahora`); avisar(r.desperto ? `Se abrió una sesión de ${cosa.nombre}.` : `No se despertó: ${r.porque}`); }}>Despertar ahora</BotonAccion>}
        </div>
      </>}

      {tipo === "grupo" && <>
        {cosa.descripcion && <p className="chico dim">{cosa.descripcion}</p>}
        <div className="tarj">
          <Interruptor valor={cosa.activo} alCambiar={(v) => pon({ activo: v })}>Activo<span className="mini dim" style={{ display: "block" }}>Desactivado, desaparece con todos sus agentes. Vuelve en Ajustes → Agentes.</span></Interruptor>
          <Interruptor valor={cosa.visible} alCambiar={(v) => pon({ visible: v })}>Se ve en la oficina</Interruptor>
        </div>
        <div className="lista">{oficina.agentes.filter((a) => a.grupo_id === cosa.id).map((a) => <button key={a.id} type="button" className="item" onClick={() => alSeleccionar({ tipo: "agente", id: a.id })}><span className="crece">{a.nombre}</span></button>)}</div>
        <button type="button" className="boton pri" onClick={alEditar}>Cambiar</button>
      </>}

      {tipo === "isla" && <>
        {cosa.descripcion && <p className="chico dim">{cosa.descripcion}</p>}
        <div className="tarj"><Interruptor valor={cosa.visible} alCambiar={(v) => pon({ visible: v })}>Se ve en la oficina</Interruptor></div>
        <h3>Sus clientes</h3>
        <div className="lista">{oficina.clientes.filter((c) => c.isla_id === cosa.id).map((c) => <button key={c.id} type="button" className="item" onClick={() => alSeleccionar({ tipo: "cliente", id: c.id })}><span className="crece">{c.nombre}</span>{c.paga_publicidad && <span className="et rojo">publicidad</span>}{c.tiene_tienda && <span className="et">tienda</span>}</button>)}</div>
        <button type="button" className="boton pri" onClick={alEditar}>Cambiar</button>
      </>}

      {tipo === "cliente" && <>
        {cosa.rubro && <p className="chico dim">{cosa.rubro}</p>}
        <label className="campo">Isla
          <select value={cosa.isla_id || ""} onChange={(e) => pon({ isla_id: e.target.value || null })}>
            <option value="">Sin isla</option>{oficina.islas.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
          </select>
        </label>
        <div className="tarj">
          <Interruptor valor={cosa.paga_publicidad} alCambiar={(v) => pon({ paga_publicidad: v })}>Paga publicidad</Interruptor>
          <Interruptor valor={cosa.tiene_tienda} alCambiar={(v) => pon({ tiene_tienda: v })}>Tiene sistema de tienda</Interruptor>
          <Interruptor valor={cosa.activo} alCambiar={(v) => pon({ activo: v })}>Activo</Interruptor>
        </div>
        <div><h3>Lo atienden</h3><p className="chico dim">{oficina.agentes.filter((a) => atiende(a, cosa)).map((a) => a.nombre).join(" · ") || "Nadie con las reglas de ahora."}</p></div>
        <button type="button" className="boton pri" onClick={alEditar}>Cambiar</button>
      </>}
    </>
  );
}
