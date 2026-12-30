// Las automatizaciones: a qué hora la oficina le manda algo a un agente. También se definen por MCP.
import { useEffect, useMemo, useState } from "react";
import { DIAS, describir, fechaTexto, instante, ocurrencias, partes } from "../../compartido/horario.js";
import { api } from "../nucleo/api.js";
import Editor from "../nucleo/Editor.jsx";
import { BotonAccion, Interruptor, avisar } from "../nucleo/piezas.jsx";

const DIA = 24 * 3600_000;

export default function Programadas({ oficina, recargar }) {
  const [lista, setLista] = useState(null), [error, setError] = useState(""), [editor, setEditor] = useState(null);
  const traer = async () => { try { setLista(await api("GET", "/api/rutinas")); setError(""); } catch (e) { setError(e.message); } };
  useEffect(() => { traer(); }, []);
  const agente = (id) => oficina.todos.agentes.find((a) => a.id === id);
  const vivo = (id) => oficina.agentes.some((a) => a.id === id);
  const cliente = (id) => oficina.clientes.find((c) => c.id === id)?.nombre;
  const listas = { agentes: oficina.agentes, clientes: oficina.clientes };

  // La semana que viene desde hoy, en hora de Panamá.
  const semana = useMemo(() => {
    const p = partes(Date.now()), inicio = instante(p.a, p.m, p.d);
    return Array.from({ length: 7 }, (_, i) => {
      const desde = inicio + i * DIA, d = partes(desde);
      const citas = (lista || []).filter((r) => agente(r.agente_id))
        .flatMap((r) => ocurrencias(r.cuando, desde, desde + DIA).map((t) => ({ t, r })))
        .sort((a, b) => a.t - b.t);
      return { desde, etiqueta: `${DIAS[d.dia]} ${d.d}`, citas, hoy: i === 0 };
    });
  }, [lista, oficina]);
  const hora = (t) => { const p = partes(t); return `${String(p.h).padStart(2, "0")}:${String(p.min).padStart(2, "0")}`; };

  return (
    <div className="pagina">
      <div className="entre"><div><h2>Automatizaciones</h2><p className="dim chico">A su hora (de Panamá), la oficina le manda ese trabajo a ese agente.</p></div>
        <button type="button" className="boton pri" onClick={() => setEditor({ tabla: "rutinas", base: { agente_id: oficina.agentes[0]?.id || null } })}>+ Nueva</button></div>
      {error && <div className="aviso" role="alert">{error} <button type="button" className="boton chico" onClick={traer}>Reintentar</button></div>}
      {lista?.length > 0 && <section aria-label="Los próximos siete días"><div className="semana">
        {semana.map((d) => (
          <div key={d.desde} className={`dia${d.hoy ? " hoy" : ""}`}>
            <span className="mini dim" style={{ textTransform: "capitalize" }}>{d.etiqueta}{d.hoy ? " · hoy" : ""}</span>
            {d.citas.map(({ t, r }) => <div key={r.id + t} className="cita" style={{ borderLeftColor: agente(r.agente_id)?.color, borderLeftStyle: r.pausada || !vivo(r.agente_id) ? "dashed" : "solid" }}><b>{hora(t)}</b> {agente(r.agente_id)?.nombre}{(r.pausada || !vivo(r.agente_id)) && <span className="dim"> · en pausa</span>}<br />{r.titulo}</div>)}
          </div>
        ))}
      </div></section>}
      {!lista && !error && <p className="dim">Trayendo…</p>}
      {lista && !lista.length && <p className="dim">No hay ninguna. Crea la primera aquí, o pídesela a tu Claude conectado a la oficina.</p>}
      <div className="lista">
        {lista?.map((r) => {
          const a = agente(r.agente_id);
          return (
            <div key={r.id} className="tarj">
              <div className="entre">
                <div><h3>{r.titulo}</h3><p className="chico dim">{a?.nombre || "(agente borrado)"}{cliente(r.cliente_id) ? ` · ${cliente(r.cliente_id)}` : ""} · {describir(r.cuando)}</p></div>
                <div className="fila">{r.necesita_ok && <span className="et oro">espera tu sí</span>}{a && !vivo(a.id) && <span className="et rojo">agente desactivado</span>}</div>
              </div>
              <p className="mini dim">{r.pausada ? "En pausa." : `Próxima vez: ${fechaTexto(r.proxima)}.`}{r.ultima ? ` Última: ${fechaTexto(r.ultima)}.` : ""}</p>
              <div className="fila">
                <div style={{ minWidth: 150 }}><Interruptor valor={!r.pausada} alCambiar={(v) => api("PATCH", `/api/rutinas/${r.id}`, { pausada: !v, version: r.version }).then(traer).catch((e) => avisar(e.message))}>{r.pausada ? "En pausa" : "Activa"}</Interruptor></div>
                <BotonAccion clase="chico" hacer={async () => { const { despertar: d } = await api("POST", `/api/rutinas/${r.id}/ahora`); avisar(d?.desperto ? `${a?.nombre} ya la está haciendo en su hilo.` : `«${r.titulo}» quedó en la cola de ${a?.nombre}${d ? `: ${d.porque}` : "."}`); await recargar(); }}>Correr ahora</BotonAccion>
                <button type="button" className="boton chico" onClick={() => setEditor({ tabla: "rutinas", cosa: r })}>Cambiar</button>
              </div>
            </div>
          );
        })}
      </div>
      {editor && <Editor {...editor} listas={listas} alCerrar={() => setEditor(null)} alGuardar={traer} />}
    </div>
  );
}
