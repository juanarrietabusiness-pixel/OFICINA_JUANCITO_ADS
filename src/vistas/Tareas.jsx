// Las tareas de la oficina: lo que está en cola, en curso, esperando tu sí, hecho o fallido.
import { useEffect, useState } from "react";
import { COLOR_TAREA as COLOR, ESTADOS_TAREA } from "../../compartido/campos.js";
import { fechaTexto } from "../../compartido/horario.js";
import { api } from "../nucleo/api.js";
import Editor from "../nucleo/Editor.jsx";
import { BotonAccion, Dialogo, avisar } from "../nucleo/piezas.jsx";

const FILTROS = [["abiertas", "Abiertas"], ["espera_ok", "Esperan tu sí"], ["pregunta", "Te preguntan"], ["fallida", "Fallaron"], ["hecha", "Hechas"], ["idea", "Ideas de agentes"], ["cancelada", "Canceladas"]];

export default function Tareas({ oficina, recargar }) {
  const [filtro, setFiltro] = useState("abiertas"), [agente, setAgente] = useState("");
  const [lista, setLista] = useState(null), [error, setError] = useState("");
  const [editor, setEditor] = useState(null), [abierta, setAbierta] = useState(null);
  const traer = async () => {
    try { setLista(await api("GET", `/api/tareas?estado=${filtro}${agente ? `&agente=${agente}` : ""}`)); setError(""); } catch (e) { setError(e.message); }
  };
  useEffect(() => { setLista(null); traer(); }, [filtro, agente]);
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) traer(); }, 20_000); return () => clearInterval(t); }, [filtro, agente]);
  const nombre = (id) => oficina.todos.agentes.find((a) => a.id === id)?.nombre || "(agente borrado)";
  const cliente = (id) => oficina.clientes.find((c) => c.id === id)?.nombre;
  const listas = { agentes: oficina.agentes, clientes: oficina.clientes };
  const accion = async (t, cual) => { const r = await api("POST", `/api/tareas/${t.id}/${cual}`); if (cual === "ahora") avisar(r.desperto ? `Se abrió una sesión de ${nombre(t.agente_id)}.` : `No se despertó: ${r.porque}`); setAbierta(null); await traer(); await recargar(); };

  return (
    <div className="pagina">
      <div className="entre"><h2>Tareas</h2><button type="button" className="boton pri" onClick={() => setEditor({ tabla: "tareas", base: { agente_id: agente || oficina.agentes[0]?.id || null } })}>+ Nueva tarea</button></div>
      <div className="chips" role="group" aria-label="Qué tareas ver">
        {FILTROS.map(([id, n]) => <button key={id} type="button" className="chip" aria-pressed={filtro === id} onClick={() => setFiltro(id)}>{n}</button>)}
      </div>
      <label className="campo" style={{ maxWidth: 320 }}>De qué agente
        <select value={agente} onChange={(e) => setAgente(e.target.value)}><option value="">Todos</option>{oficina.agentes.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select>
      </label>
      {error && <div className="aviso" role="alert">{error} <button type="button" className="boton chico" onClick={traer}>Reintentar</button></div>}
      {!lista && !error && <p className="dim">Trayendo las tareas…</p>}
      {lista && !lista.length && <p className="dim">No hay tareas aquí.</p>}
      <div className="lista">
        {lista?.map((t) => (
          <button key={t.id} type="button" className="item" onClick={() => setAbierta(t)}>
            <span className="crece"><span style={{ fontWeight: 600 }}>{t.titulo}</span>
              <span className="mini dim" style={{ display: "block" }}>{nombre(t.agente_id)}{cliente(t.cliente_id) ? ` · ${cliente(t.cliente_id)}` : ""}{t.limite ? ` · vence ${fechaTexto(t.limite)}` : ""}{!["dueno", "dueno-mcp"].includes(t.por) ? ` · ${t.por.startsWith("mando:") ? `por ${t.por.slice(6)}` : t.por === "rutina" ? "automática" : t.por === "ronda" ? "de su ronda" : t.por === "senal" ? "aviso de otro sistema" : "la propuso un agente"}` : ""}</span></span>
            {t.prioridad === "alta" && <span className="et rojo">alta</span>}
            <span className={`et ${COLOR[t.estado]}`}>{ESTADOS_TAREA[t.estado]}</span>
          </button>
        ))}
      </div>
      {abierta && (
        <Dialogo titulo={abierta.titulo} alCerrar={() => setAbierta(null)} pie={<>
          <div className="fila">
            {["idea", "programada", "espera_previa", "cola", "curso", "pregunta", "espera_ok", "fallida"].includes(abierta.estado) && <BotonAccion clase="rojo" hacer={() => accion(abierta, "cancelar")}>Cancelar tarea</BotonAccion>}
            {["fallida", "cancelada", "idea"].includes(abierta.estado) && <BotonAccion hacer={() => accion(abierta, "reintentar")}>{abierta.estado === "idea" ? "Aceptar: a la cola" : "Volver a la cola"}</BotonAccion>}
          </div>
          <div className="fila">
            {abierta.estado === "cola" && <BotonAccion clase="oro" ocupado="Despertando…" hacer={() => accion(abierta, "ahora")}>Hazlo ahora</BotonAccion>}
            {abierta.estado !== "curso" && abierta.estado !== "hecha" && <button type="button" className="boton" onClick={() => { setEditor({ tabla: "tareas", cosa: abierta, sinBorrar: true }); setAbierta(null); }}>Cambiar</button>}
          </div></>}>
          <div className="fila"><span className={`et ${COLOR[abierta.estado]}`}>{ESTADOS_TAREA[abierta.estado]}</span><span className="et">{nombre(abierta.agente_id)}</span>{cliente(abierta.cliente_id) && <span className="et">{cliente(abierta.cliente_id)}</span>}{abierta.necesita_ok && <span className="et oro">{abierta.aprobada ? "ya tiene tu sí" : "espera tu sí antes de terminar"}</span>}</div>
          {abierta.disparo_detalle && <p className="chico">{abierta.disparo_detalle}</p>}
          {abierta.enlace && <div><a className="boton" href={abierta.enlace} target="_blank" rel="noreferrer">Abrir el hilo</a></div>}
          {abierta.texto && <div><h3>El pedido</h3><div className="pre">{abierta.texto}</div></div>}
          {abierta.resultado && <div><h3>Lo que entregó el agente</h3><p className="mini dim">Es su reporte: compruébalo donde dice.</p><div className="pre">{abierta.resultado}</div></div>}
          {abierta.error && <div><h3>Por qué falló</h3><div className="pre">{abierta.error}</div></div>}
          {abierta.nota_dueno && <p className="chico dim">Tu nota: {abierta.nota_dueno}</p>}
          <p className="mini dim">Creada {fechaTexto(abierta.creada)}{abierta.terminada ? ` · cerrada ${fechaTexto(abierta.terminada)}` : ""}</p>
        </Dialogo>
      )}
      {editor && <Editor {...editor} listas={listas} alCerrar={() => setEditor(null)} alGuardar={async () => { await traer(); await recargar(); }} />}
    </div>
  );
}
