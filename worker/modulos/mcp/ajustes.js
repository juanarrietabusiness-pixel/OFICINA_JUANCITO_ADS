// Ajustar la oficina por MCP, con la llave del DUEÑO: cada agente, la IA de pago del chat y las automatizaciones.
// Las llaves de API nunca pasan por aquí: se pegan en el panel, para que no queden en una conversación.
import { agentes, comprobarChat, comprobarJefe } from "../agentes/logica.js";
import { clientes } from "../clientes/logica.js";
import { grupos } from "../grupos/logica.js";
import { estadoIA, guardarIA } from "../motores/logica.js";
import * as R from "../rutinas/logica.js";
import { anotar } from "../../nucleo/bitacora.js";
import { Rechazo } from "../../nucleo/respuesta.js";
import { DIAS, describir, fechaTexto } from "../../../compartido/horario.js";
import { ESFUERZOS, PROVEEDORES_IA, iaDe } from "../../../compartido/ia.js";
import { B, N, S, agentePorNombre, clientePorNombre, plano, uno } from "./comun.js";

const PROVEEDORES = Object.keys(PROVEEDORES_IA), NIVELES = ESFUERZOS.map((e) => e.valor);
const vacio = (v) => ["general", "ninguno", "nadie", "todos"].includes(plano(v));
const soloDichos = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

function diasDe(texto) {
  return texto.split(",").filter((d) => d.trim()).map((d) => {
    const i = DIAS.findIndex((x) => plano(x) === plano(d));
    if (i < 0) throw new Rechazo(400, `No conozco el día «${d.trim()}». Van así: lunes, jueves.`);
    return i;
  });
}
async function rutinaPorNombre(ctx, nombre) {
  const l = (await R.rutinas.listar(ctx)).filter((r) => r.id === nombre || plano(r.titulo) === plano(nombre));
  if (l.length !== 1) throw new Rechazo(400, l.length ? `Hay ${l.length} automatizaciones que se llaman «${nombre}»: usa el id.` : `No hay una automatización «${nombre}». Mira ver_automatizaciones.`);
  return l[0];
}
async function verRutina(ctx, r) {
  const [a, c] = await Promise.all([agentes.ver(ctx, r.agente_id), r.cliente_id ? clientes.ver(ctx, r.cliente_id).catch(() => null) : null]);
  return { id: r.id, titulo: r.titulo, que_se_pide: r.texto, agente: a.nombre, cliente: c?.nombre || "todos los que atiende", cuando: describir(r.cuando), prioridad: r.prioridad, espera_el_si: r.necesita_ok, en_pausa: r.pausada, proxima: !r.pausada && r.proxima ? fechaTexto(r.proxima) : undefined, ultima: r.ultima ? fechaTexto(r.ultima) : undefined };
}

export const DE_AJUSTES = [
  { nombre: "configurar_agente", para: "dueno",
    propiedades: {
      agente: S(40, "Nombre del agente que se cambia."),
      ia_del_chat: uno(["general", ...PROVEEDORES], "Con qué IA de pago chatea. general: la de toda la oficina."),
      modelo_del_chat: S(60, "El nombre exacto del modelo, o «general»."), esfuerzo_del_chat: uno(["general", ...NIVELES], "Cuánto razona al chatear."),
      modo: uno(["momento", "ronda"], "momento: cada tarea abre su hilo ya. ronda: las tareas esperan a su tarea programada, que las hace en su misma sesión."),
      que_hace_en_la_ronda: S(1500, "Lo que hace en cada ronda aunque no tenga tareas."),
      jefe: S(40, "Quién le delega trabajo, o «nadie»."), grupo: S(40, "La isla o grupo al que se mueve."),
      puesto: S(80, "Su puesto."), que_hace: S(400, "Qué hace, en una frase."), instrucciones: S(4000, "Sus instrucciones fijas. Reemplazan a las de antes."), palabras: S(400, "Palabras que lo llaman, separadas por comas."),
    }, requeridos: ["agente"],
    descripcion: "Cambia cualquier ajuste de un agente: con qué IA, modelo y esfuerzo CHATEA, si hace sus tareas al momento o por rondas, quién es su jefe, en qué grupo está y sus instrucciones. Solo cambia lo que mandes. Solo cuando el dueño lo pidió. Para encenderlo o apagarlo, encender_agente. Llamada solo con el agente, enseña cómo está.",
    hacer: async (ctx, a) => {
      const ag = await agentePorNombre(ctx, a.agente);
      const gr = a.grupo && (await grupos.listar(ctx)).find((g) => plano(g.nombre) === plano(a.grupo));
      if (a.grupo && !gr) throw new Rechazo(400, `No hay un grupo llamado «${a.grupo}». Mira ver_oficina.`);
      const d = soloDichos({
        chat_proveedor: a.ia_del_chat && (vacio(a.ia_del_chat) ? "" : a.ia_del_chat), chat_modelo: a.modelo_del_chat && (vacio(a.modelo_del_chat) ? "" : a.modelo_del_chat.trim()), chat_esfuerzo: a.esfuerzo_del_chat && (vacio(a.esfuerzo_del_chat) ? "" : a.esfuerzo_del_chat),
        modo: a.modo, ronda_texto: a.que_hace_en_la_ronda, jefe_id: a.jefe && (vacio(a.jefe) ? null : (await agentePorNombre(ctx, a.jefe)).id), grupo_id: gr?.id,
        puesto: a.puesto, hace: a.que_hace, instrucciones: a.instrucciones, palabras: a.palabras,
      });
      // Otra IA con el modelo de la anterior no contestaría: si no dicen cuál, vuelve al suyo de siempre.
      if (d.chat_proveedor !== undefined && d.chat_modelo === undefined && d.chat_proveedor !== ag.chat_proveedor) d.chat_modelo = "";
      comprobarChat(d);
      if (d.jefe_id) await comprobarJefe(ctx, d.jefe_id, ag.id);
      const cambia = Object.keys(d).length > 0, f = cambia ? await agentes.cambiar(ctx, ag.id, { ...d, version: ag.version }) : ag;
      if (cambia) await anotar(ctx, "agente", `Ajustó por MCP a «${ag.nombre}»`, ag.id);
      const ia = iaDe(f, await estadoIA(ctx)), jefe = f.jefe_id ? await agentes.ver(ctx, f.jefe_id) : null;
      return { nota: cambia ? `${f.nombre} quedó así.` : `Así está ${f.nombre}: no se cambió nada.`, encendido: f.activo, chatea_con: { ia: PROVEEDORES_IA[ia.proveedor].nombre, modelo: ia.modelo, esfuerzo: ia.esfuerzo || "el normal del modelo" }, hace_sus_tareas: `con la suscripción de Claude, ${f.modo === "ronda" ? "por rondas" : "al momento"}`,
        que_hace_en_la_ronda: f.ronda_texto || undefined, jefe: jefe?.nombre || "nadie", puesto: f.puesto, que_hace: f.hace, instrucciones: f.instrucciones || undefined, palabras: f.palabras || undefined, que_sigue: "ver_ia dice si la IA del chat tiene su llave puesta." };
    } },
  { nombre: "ver_ia", para: "dueno", lee: true, propiedades: {},
    descripcion: "Las IA de pago con que se chatea: la general, cuáles tienen su llave puesta, lo gastado en 24 horas y con cuál chatea cada agente. Nunca enseña una llave.",
    hacer: async (ctx) => {
      const ia = await estadoIA(ctx), l = (await agentes.listar(ctx)).filter((a) => a.activo);
      return { nota: ia.encendido ? "El chat con IA está encendido." : "El chat con IA está apagado.", general: { ia: ia.proveedor, modelo: ia.modelo, esfuerzo: ia.esfuerzo || "el normal", tope_llamadas_dia: ia.tope_llamadas_dia }, llamadas_24h: ia.llamadas_hoy,
        proveedores: ia.proveedores.map((p) => ({ ia: p.valor, nombre: p.nombre, llave_puesta: p.tiene_llave, modelos: PROVEEDORES_IA[p.valor].modelos })), agentes: l.map((a) => { const x = iaDe(a, ia); return { agente: a.nombre, ia: x.proveedor, modelo: x.modelo, esfuerzo: x.esfuerzo || "el normal", propia: !!(a.chat_proveedor || a.chat_modelo || a.chat_esfuerzo) }; }),
        que_sigue: "La llave que falte la pega el dueño en el panel: Ajustes → API y tokens. No se la pidas por aquí." };
    } },
  { nombre: "configurar_ia", para: "dueno", propiedades: { encendido: B("Enciende o apaga el chat con IA de toda la oficina."), ia: uno(PROVEEDORES, "La IA general."), modelo: S(60, "El nombre exacto del modelo general."), esfuerzo: uno(["normal", ...NIVELES], "Cuánto razona."), tope_llamadas_dia: N("Máximo de llamadas al día, de 0 a 2000.") },
    descripcion: "Cambia la IA general del chat, la que usan los agentes que no tienen una propia. Para uno solo, configurar_agente. No acepta llaves. Solo cuando el dueño lo pidió.",
    hacer: async (ctx, a) => {
      const d = soloDichos({ encendido: a.encendido, proveedor: a.ia, modelo: a.modelo?.trim() || (a.ia ? PROVEEDORES_IA[a.ia].modelos[0] : undefined), esfuerzo: a.esfuerzo === "normal" ? "" : a.esfuerzo, tope_llamadas_dia: a.tope_llamadas_dia });
      if (!Object.keys(d).length) throw new Rechazo(400, "Di qué cambia. Para ver cómo está, ver_ia.");
      const ia = await guardarIA(ctx, d);
      await anotar(ctx, "ajustes", "Cambió por MCP la IA general del chat");
      return { nota: `Quedó en ${ia.proveedor} · ${ia.modelo}, ${ia.encendido ? "encendido" : "apagado"}.`, falta_la_llave: ia.tiene_llave ? undefined : "Sí: el dueño la pega en Ajustes → API y tokens.", que_sigue: "ver_ia." };
    } },
  { nombre: "ver_automatizaciones", para: "dueno", lee: true, propiedades: {},
    descripcion: "Las automatizaciones de la oficina: qué se le pide a qué agente y a qué hora.",
    hacer: async (ctx) => {
      const l = await R.rutinas.listar(ctx);
      return { nota: l.length ? `${l.length} automatización(es).` : "No hay ninguna.", automatizaciones: await Promise.all(l.slice(0, 40).map((r) => verRutina(ctx, r))), hay_mas: l.length > 40, que_sigue: "guardar_automatizacion para crear o cambiar una." };
    } },
  { nombre: "guardar_automatizacion", para: "dueno",
    propiedades: { cual: S(90, "Solo para CAMBIAR una: su id o su título. Sin esto, se crea otra."), titulo: S(90, "El título."), que_se_pide: S(3000, "Qué tiene que hacer, como lo diría el dueño."), agente: S(40, "Quién lo hace."), cliente: S(60, "Para qué cliente, o «todos»."),
      frecuencia: uno(["diaria", "laborables", "semanal", "mensual"], "Cada cuánto. laborables: de lunes a viernes."), hora: S(5, "La hora de Panamá, como 09:30."), dias: S(80, "Solo semanal: los días, como «lunes, jueves»."), dia_del_mes: N("Solo mensual: de 1 a 31, o -1 para el último."),
      prioridad: uno(["alta", "media", "baja"], "Por defecto media."), espera_el_si: B("Por defecto true: deja un borrador que espera el sí del dueño."), en_pausa: B("true la deja guardada sin correr.") },
    descripcion: "Crea o cambia una automatización: a esa hora la oficina le manda ese pedido a ese agente, solo. Al crear hacen falta título, qué se pide, agente, frecuencia y hora. Al cambiar, manda solo lo que cambia. Cada vez que corre gasta del plan de Claude: solo cuando el dueño lo pidió. Para algo de una sola vez, mandar.",
    hacer: async (ctx, a) => {
      const vieja = a.cual ? await rutinaPorNombre(ctx, a.cual) : null;
      const horario = [a.frecuencia, a.hora, a.dias, a.dia_del_mes].some((x) => x !== undefined);
      if (!vieja) for (const k of ["titulo", "que_se_pide", "agente", "frecuencia", "hora"]) if (!a[k]) throw new Rechazo(400, `Para crearla falta: ${k}.`);
      const antes = vieja?.cuando || {};
      const d = soloDichos({ titulo: a.titulo, texto: a.que_se_pide, agente_id: a.agente && (await agentePorNombre(ctx, a.agente)).id, cliente_id: a.cliente && (vacio(a.cliente) ? null : (await clientePorNombre(ctx, a.cliente)).id), prioridad: a.prioridad, necesita_ok: a.espera_el_si, pausada: a.en_pausa,
        cuando: horario ? { tipo: a.frecuencia || antes.tipo, hora: a.hora || antes.hora, dias: a.dias !== undefined ? diasDe(a.dias) : antes.dias, dia: a.dia_del_mes ?? antes.dia } : undefined });
      if (vieja && !Object.keys(d).length) throw new Rechazo(400, "Di qué cambia.");
      const r = vieja ? await R.cambiar(ctx, vieja.id, { ...d, version: vieja.version }) : await R.crear(ctx, d);
      await anotar(ctx, "rutina", `${vieja ? "Cambió" : "Creó"} por MCP la automatización «${r.titulo}»`, r.id);
      return { nota: vieja ? "Cambiada." : "Creada.", automatizacion: await verRutina(ctx, r), que_sigue: "Dile al dueño cuándo corre la próxima." };
    } },
  { nombre: "borrar_automatizacion", para: "dueno", propiedades: { cual: S(90, "Su id o su título.") }, requeridos: ["cual"],
    descripcion: "Borra una automatización; lo que ya hizo se queda. Para pararla un tiempo usa guardar_automatizacion con en_pausa. Solo cuando el dueño lo pidió.",
    hacer: async (ctx, a) => {
      const r = await rutinaPorNombre(ctx, a.cual);
      await R.rutinas.borrar(ctx, r.id);
      await anotar(ctx, "rutina", `Borró por MCP la automatización «${r.titulo}»`, r.id);
      return { nota: `Borrada «${r.titulo}».`, que_sigue: "ver_automatizaciones." };
    } },
];
