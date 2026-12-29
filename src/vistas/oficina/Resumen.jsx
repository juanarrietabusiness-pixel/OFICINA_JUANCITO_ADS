// Sin nada elegido: toda la oficina en lista. Es también el camino para quien no usa la escena 3D.
import { api } from "../../nucleo/api.js";
import { Interruptor } from "../../nucleo/piezas.jsx";

const cambiar = (tabla, cosa, datos, recargar) => api("PATCH", `/api/${tabla}/${cosa.id}`, { ...datos, version: cosa.version }).then(recargar).catch((e) => window.dispatchEvent(new CustomEvent("oficina:aviso", { detail: e.message })));

export default function Resumen({ oficina, recargar, alSeleccionar, alCrear }) {
  const enc = oficina.agentes.filter((a) => a.activo).length;
  return (
    <>
      <div>
        <h2>La oficina</h2>
        <p className="dim chico">{enc} de {oficina.agentes.length} agentes encendidos · {oficina.clientes.length} clientes en {oficina.islas.length} islas</p>
      </div>
      <div className="fila">
        <button type="button" className="boton chico" onClick={() => alCrear("agentes", { grupo_id: oficina.grupos[0]?.id || null })}>+ Agente</button>
        <button type="button" className="boton chico" onClick={() => alCrear("grupos")}>+ Grupo</button>
        <button type="button" className="boton chico" onClick={() => alCrear("islas")}>+ Isla</button>
        <button type="button" className="boton chico" onClick={() => alCrear("clientes", { isla_id: oficina.islas[0]?.id || null })}>+ Cliente</button>
      </div>
      {oficina.grupos.map((g) => (
        <section key={g.id} className="lista" aria-label={`Grupo ${g.nombre}`}>
          <div className="entre">
            <button type="button" className="boton plano chico" style={{ color: "var(--tx)", fontWeight: 600, paddingLeft: 0 }} onClick={() => alSeleccionar({ tipo: "grupo", id: g.id })}>
              <span className="punto" style={{ background: g.color }} aria-hidden="true" />{g.nombre}{!g.visible && <span className="et">oculto</span>}{!g.activo && <span className="et rojo">deshabilitado</span>}
            </button>
          </div>
          {oficina.agentes.filter((a) => a.grupo_id === g.id).map((a) => (
            <div key={a.id} className="item" style={{ cursor: "default" }}>
              <button type="button" className="crece" style={{ background: "none", border: 0, textAlign: "left", cursor: "pointer", padding: 0, minHeight: 36 }} onClick={() => alSeleccionar({ tipo: "agente", id: a.id })}>
                <span style={{ fontWeight: 600 }}>{a.nombre}</span>{" "}
                {a.motor === "api" && <span className="et verde">API</span>} {!a.visible && <span className="et">oculto</span>} {a.espera && <span className="et oro">espera tu sí</span>} {a.ocupado && <span className="et azul">trabajando</span>}
                <span className="mini dim" style={{ display: "block" }}>{a.puesto}</span>
              </button>
              <div style={{ width: 46 }}><Interruptor valor={a.activo} alCambiar={(v) => cambiar("agentes", a, { activo: v }, recargar)}><span className="mini" style={{ position: "absolute", left: -9999 }}>{a.nombre} encendido</span></Interruptor></div>
            </div>
          ))}
        </section>
      ))}
      <section className="lista" aria-label="Islas">
        <h3>Islas de clientes</h3>
        {oficina.islas.map((i) => (
          <button key={i.id} type="button" className="item" onClick={() => alSeleccionar({ tipo: "isla", id: i.id })}>
            <span className="punto" style={{ background: i.color }} aria-hidden="true" />
            <span className="crece">{i.nombre} {!i.visible && <span className="et">oculta</span>}<span className="mini dim" style={{ display: "block" }}>{oficina.clientes.filter((c) => c.isla_id === i.id).map((c) => c.nombre).join(" · ") || "Sin clientes"}</span></span>
          </button>
        ))}
        {oficina.clientes.filter((c) => !c.isla_id).map((c) => (
          <button key={c.id} type="button" className="item" onClick={() => alSeleccionar({ tipo: "cliente", id: c.id })}><span className="crece">{c.nombre} <span className="et oro">sin isla</span></span></button>
        ))}
      </section>
    </>
  );
}
