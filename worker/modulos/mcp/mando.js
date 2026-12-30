// El control remoto por MCP. Quien manda (dueño o una llave de mando) da la orden y la sigue; el hilo que la hace entrega
// con la clave que venía en su disparo. Decidir un borrador (sí/no) no está aquí, a propósito.
import * as M from "../mando/logica.js";
import * as T from "../tareas/logica.js";
import { agentes } from "../agentes/logica.js";
import { clientes } from "../clientes/logica.js";
import { rotular } from "./agente.js";
import { avances, decir, leer, nuevasDelDueno, rotulado } from "../sala/logica.js";
import { conversacion, enviar } from "../chat/logica.js";
import { id } from "../../nucleo/ids.js";
import { Rechazo } from "../../nucleo/respuesta.js";
import { B, S, agentePorNombre, clientePorNombre } from "./comun.js";
import { ESTADOS_TAREA } from "../../../compartido/campos.js";
import { fechaTexto } from "../../../compartido/horario.js";

const MANDAN = ["dueno", "mando"], TRABAJAN = ["dueno", "mando", "trabajo", "agente"];
const ID = S(60, "El id del pedido (ta_…)."), CLAVE = S(60, "La clave que venía en el disparo de este hilo.");

async function nombres(ctx) {
  const [a, c] = await Promise.all([agentes.listar(ctx), clientes.listar(ctx)]);
  return new Map([...a, ...c].map((x) => [x.id, x.nombre]));
}
function hilo(t) {
  if (t.disparo === "abierto") return t.estado === "curso" ? "abierto, trabajando" : "abierto";
  if (t.disparo === "duda") return "no se sabe si se abrió: compruébalo en Claude antes de repetir";
  if (t.disparo === "no_salio") return `no se abrió: ${t.disparo_detalle}`;
  if (t.disparo === "ronda") return "lo toma en su próxima ronda, en la misma sesión";
  return { pendiente: t.estado === "espera_previa" ? "se abrirá cuando termine el paso anterior" : "por abrir", enviando: "abriéndose" }[t.disparo] || "sin hilo: está en la cola del agente";
}
const resumen = (t, n) => ({ pedido_id: t.id, titulo: t.titulo, agente: n.get(t.agente_id), lo_delego: n.get(t.delego_id), cliente: n.get(t.cliente_id), estado: ESTADOS_TAREA[t.estado], hilo: hilo(t), enlace: t.enlace || undefined });

export const DE_MANDO = [
  { nombre: "mandar", para: MANDAN,
    propiedades: {
      instruccion: S(M.ORDEN_MAX, "Lo que pidió el dueño, completo y con sus palabras."),
      cliente: S(400, "Opcional. El cliente, varios separados por comas, o «todos». Si no, se reconoce en la instrucción."),
      agente: S(200, "Opcional. El agente (DISEÑADOR, REDACTOR…) o varios separados por comas. Si es un jefe (SUPERVISOR, ESTRATEGA, ANUNCIOS…), él reparte entre su equipo. Sin él, la oficina decide."),
      espera_el_si: B("true: al terminar deja un borrador que espera el sí del dueño en el panel. Por defecto false; en los dos casos el contenido queda sin publicar."),
      despues_de: S(60, "Opcional. El pedido_id que tiene que quedar hecho antes de que este arranque."),
      marca: S(80, "Opcional. Un texto tuyo que identifica esta orden: repetirla con la misma marca no abre otro hilo."),
      ahora: B("true: abre el hilo ya aunque el agente trabaje por rondas. Por defecto, lo de esos agentes espera a su próxima ronda."),
      solo_plan: B("true: enseña a quién le tocaría, sin abrir nada."),
    },
    requeridos: ["instruccion"],
    descripcion: "EL CONTROL REMOTO. Úsala cuando el dueño quiere que se HAGA algo: «crea el contenido de D'CASA», «que el diseñador haga tres posts de Rofer», «revisa las métricas de todos los clientes». La oficina reparte la orden por cliente y por función y abre un hilo de Claude por cada una, que trabaja en el Calendario de Marketing. Devuelve el enlace de cada hilo. Gasta del plan de Claude: una vez por orden, solo cuando el dueño lo pidió. Para seguir un pedido que ya existe usa seguir_pedido.",
    hacer: async (ctx, a) => {
      const r = await M.mandar(ctx, { ...a, texto: a.instruccion });
      if (r.plan) return { nota: "Solo es el plan: no se abrió nada.", decidido_por: r.por, pasos: r.pasos.map((p) => ({ agente: p.agente.nombre, lo_delega: p.delego?.nombre, cliente: p.cliente?.nombre, parte: p.parte || undefined, despues_del_paso: p.tras === null ? undefined : p.tras + 1 })), omitidos: r.omitidos, que_sigue: "Si es lo que quiere el dueño, llama a mandar sin solo_plan." };
      const n = await nombres(ctx), van = r.pedidos.filter((t) => t.disparo === "abierto").length, esperan = r.pedidos.filter((t) => t.disparo === "ronda").length;
      return { nota: r.repetida ? "Esa misma orden ya se mandó hace un momento: estos son sus pedidos, no se abrió otro." : `${van} hilo(s) abierto(s) de ${r.pedidos.length} pedido(s).${esperan ? ` ${esperan} espera(n) a la ronda de su agente.` : ""}`,
        pedidos: r.pedidos.map((t) => resumen(t, n)), omitidos: r.omitidos.length ? r.omitidos : undefined,
        que_sigue: "Dale al dueño los enlaces y di lo que no se abrió y por qué. No repitas la orden: ver_pedido dice cómo va." };
    } },
  { nombre: "chatear_con_agente", para: MANDAN,
    propiedades: { agente: S(40, "El agente con quien se habla."), mensaje: S(3000, "Lo que le dices, con las palabras del dueño."), cliente: S(60, "Opcional: el cliente del que se habla.") }, requeridos: ["agente", "mensaje"],
    descripcion: "CHATEA con un agente: pregunta, planea, pide una opinión. Contesta ahora mismo la IA de pago por API que ese agente tiene puesta (gasta saldo de esa API, no del plan de Claude) y recuerda lo hablado. Si en el mensaje se le pide un trabajo, él mismo abre la tarea con la suscripción de Claude. Para mandar un trabajo directo, sin charla, usa mandar.",
    hacer: async (ctx, a) => {
      const ag = await agentePorNombre(ctx, a.agente), cl = a.cliente ? await clientePorNombre(ctx, a.cliente) : null;
      const envio = `mcp-${id("en")}`.padEnd(16, "0").replace(/[^A-Za-z0-9-]/g, "-");
      const { mensajes } = await enviar(ctx, ag, { envio, texto: a.mensaje, cliente_id: cl?.id || null });
      const i = mensajes.findLastIndex((m) => m.envio === envio), mio = mensajes[i], suya = mensajes.slice(i + 1).find((m) => m.de === "agente");
      if (mio.estado === "no_salio") throw new Rechazo(409, mio.detalle);
      const n = await nombres(ctx);
      return { nota: `Contestó ${ag.nombre}.`, texto_del_agente: suya?.texto,
        tarea: suya?.pedidos.length ? await Promise.all(suya.pedidos.map(async (p) => resumen(await T.ver(ctx, p.id), n))) : undefined, la_tarea_no_salio: suya?.estado === "no_salio" ? suya.detalle : undefined,
        que_sigue: suya?.pedidos.length ? "Dale el enlace al dueño; ver_pedido dice cómo va." : "Es la opinión de un agente, no una orden. Para seguir la charla, vuelve a llamarla." };
    } },
  { nombre: "ver_chat", para: MANDAN, lee: true, propiedades: { agente: S(40, "El agente.") }, requeridos: ["agente"],
    descripcion: "Lo último que se habló con un agente en su chat (máximo 30 mensajes) y si ahora mismo se puede chatear con él.",
    hacer: async (ctx, a) => {
      const ag = await agentePorNombre(ctx, a.agente), c = await conversacion(ctx, ag), l = c.mensajes.slice(-30);
      return { nota: `${l.length} mensaje(s).`, hay_mas: c.mensajes.length > 30, no_se_puede_chatear: c.aviso || undefined, mensajes: l.map((m) => ({ cuando: fechaTexto(m.creado), ...(m.de === "dueno" ? { dueno: m.texto } : { agente: m.nombre || ag.nombre, texto_del_agente: m.texto }), no_salio: m.estado === "no_salio" ? m.detalle : undefined })), que_sigue: "chatear_con_agente para seguir." };
    } },
  { nombre: "tomar_ronda", para: "dueno", propiedades: { agente: S(40, "El agente de esta tarea programada.") }, requeridos: ["agente"],
    descripcion: "SOLO para la tarea programada de un agente que trabaja por rondas, cuando entra a su hora. Le entrega, en esta misma sesión, lo que se le juntó y lo de siempre de su ronda, cada cosa con su clave. No la uses en una conversación con el dueño ni en un hilo que abrió la oficina.",
    hacer: async (ctx, a) => {
      const ag = await agentePorNombre(ctx, a.agente), r = await M.tomarRonda(ctx, ag), cls = new Map((await clientes.listar(ctx)).map((c) => [c.id, c]));
      if (!r.pedidos.length) return { nota: "No hay nada para esta ronda.", pedidos: [], que_sigue: "Termina sin buscar trabajo por tu cuenta." };
      return { nota: `${r.pedidos.length} pedido(s) para esta ronda. Hazlos en orden, uno a la vez.`, trabajas_como: ag.nombre, que_haces: ag.hace, instrucciones_fijas: ag.instrucciones || undefined, hay_mas: r.hay_mas,
        pedidos: r.pedidos.map(({ tarea: t, clave, conversacion: c }) => { const cl = cls.get(t.cliente_id);
          return { pedido_id: t.id, clave, titulo: t.titulo, ...rotular(t), cliente: cl ? { nombre: cl.nombre, en_el_calendario: cl.calendario_ref || cl.nombre } : undefined, entregaste_antes: t.resultado || undefined, nota_del_dueno: t.nota_dueno || undefined, conversacion: c.length ? c.map(rotulado) : undefined,
            tiene_el_si: t.aprobada ? "Sí: termina lo que faltaba." : "No: déjalo todo preparado y sin salir." }; }),
        que_sigue: `Entrega cada uno con entregar_pedido y su clave.${r.hay_mas ? " Al acabar, llama otra vez a tomar_ronda: quedan más." : ""}` };
    } },
  { nombre: "ver_pedidos", para: MANDAN, lee: true, propiedades: { estado: { type: "string", enum: ["abiertas", ...Object.keys(ESTADOS_TAREA)], description: "Opcional: solo los de ese estado." } },
    descripcion: "Los últimos pedidos que se mandaron a los agentes (máximo 40), con su estado, cuándo se pidieron, cuándo terminaron, el último avance de los abiertos y el enlace de su hilo. Para leer lo que entregó uno, ver_pedido.",
    hacer: async (ctx, a) => {
      const [l, n] = [await T.listar(ctx, { conDisparo: true, estado: a.estado, tope: 41 }), await nombres(ctx)];
      const van = l.slice(0, 40), dicho = await avances(ctx, van.filter((t) => !t.terminada).map((t) => t.id));
      return { nota: `${van.length} pedido(s).`, hay_mas: l.length > 40,
        pedidos: van.map((t) => ({ ...resumen(t, n), creado: fechaTexto(t.creada), terminado: t.terminada ? fechaTexto(t.terminada) : undefined, avance_texto_del_agente: dicho.get(t.id) })), que_sigue: "Los que «te pregunta» esperan una respuesta: seguir_pedido." };
    } },
  { nombre: "ver_pedido", para: TRABAJAN, propiedades: { pedido_id: ID, clave: S(60, "Solo si eres el hilo que lo está haciendo: la clave de tu disparo.") }, requeridos: ["pedido_id"],
    descripcion: "Un pedido entero: qué se pidió, cómo va, qué se habló y qué entregó. Si eres el hilo que lo hace, llámala al empezar con tu clave: confirma el pedido, dice si ya tiene el sí del dueño y trae lo último que escribió.",
    hacer: async (ctx, a, q) => {
      const n = await nombres(ctx);
      if (a.clave) {
        const t = await T.conClave(ctx, a.pedido_id, a.clave);
        const c = t.cliente_id ? await clientes.ver(ctx, t.cliente_id).catch(() => null) : null;
        const conversacion = (await leer(ctx, { tarea_id: t.id })).map(rotulado);
        await nuevasDelDueno(ctx, t.id);
        return { nota: "Es tu pedido.", pedido_del_dueno: t.texto || t.titulo, trabajas_como: n.get(t.agente_id), cliente: c ? { nombre: c.nombre, en_el_calendario: c.calendario_ref || c.nombre } : null,
          tiene_el_si: t.aprobada ? `Sí. El dueño aprobó el borrador: termina lo que faltaba.${t.nota_dueno ? ` Nota: ${t.nota_dueno}` : ""}` : "No: déjalo todo preparado y sin salir (borrador, en pausa, sin programar).",
          conversacion, que_sigue: "Haz el trabajo y llama a entregar_pedido." };
      }
      if (!MANDAN.includes(q.oficio)) throw new Rechazo(400, "Falta la clave que venía en tu disparo.");
      const t = await T.ver(ctx, a.pedido_id);
      return { ...resumen(t, n), pedido: t.texto || t.titulo, creado: fechaTexto(t.creada), terminado: t.terminada ? fechaTexto(t.terminada) : undefined,
        texto_del_agente: t.error || t.resultado || undefined, conversacion: (await leer(ctx, { tarea_id: t.id })).map(rotulado),
        que_sigue: { pregunta: "Pásale la pregunta al dueño y contesta con seguir_pedido.", hecha: "Es su reporte: compruébalo en el Calendario. Para cambios, seguir_pedido.", espera_ok: "El dueño decide en el panel. Para pedir cambios, seguir_pedido.", fallida: "Mira el motivo. Para intentarlo otra vez, seguir_pedido con lo que cambia." }[t.estado] || "Sigue en marcha: vuelve a mirarlo más tarde, sin preguntar a cada rato." };
    } },
  { nombre: "seguir_pedido", para: MANDAN, propiedades: { pedido_id: ID, mensaje: S(3000, "La respuesta, el cambio o lo que sigue, con las palabras del dueño."), nuevo_hilo: B("true: abre un hilo ya. Para uno que se quedó parado (el anterior ya no podrá entregar) o para no esperar la ronda de un agente que va por rondas.") }, requeridos: ["pedido_id", "mensaje"],
    descripcion: "Sigue hablando de un pedido que ya existe: contesta lo que preguntó, pide cambios sobre lo entregado o vuelve a intentar uno que falló. Si su hilo sigue trabajando, se lo deja escrito; si ya terminó, abre otro hilo con todo lo hablado. Pedir cambios no aprueba nada.",
    hacer: async (ctx, a) => {
      const r = await M.seguir(ctx, { ...a, nombre: ctx.nombre || "Dueño" });
      return { nota: r.nota || (r.salio ? "Se abrió otro hilo con lo hablado." : r.duda ? "No se sabe si el hilo se abrió: compruébalo en Claude antes de repetir." : `Quedó anotado, pero no se abrió hilo: ${r.porque}`), enlace: r.enlace || undefined, que_sigue: "ver_pedido dice cómo va." };
    } },
  { nombre: "avisar_avance", para: TRABAJAN, propiedades: { pedido_id: ID, clave: CLAVE, texto: S(1500, "Qué llevas hecho, en una o dos frases.") }, requeridos: ["pedido_id", "clave", "texto"],
    descripcion: "Solo para el hilo que hace un pedido largo: deja a la vista por dónde va. No lo termina ni espera respuesta. Pocas veces: en lo importante.",
    hacer: async (ctx, a) => {
      const t = await T.conClave(ctx, a.pedido_id, a.clave);
      await decir(ctx, { texto: a.texto, de: "hilo", nombre: "El hilo", tarea_id: t.id });
      const nuevas = await nuevasDelDueno(ctx, t.id);
      return { nota: "Anotado.", escribio_el_dueno: nuevas.length ? nuevas.map(rotulado) : undefined, que_sigue: nuevas.length ? "Ten en cuenta lo que escribió y sigue." : "Sigue con el pedido." };
    } },
  { nombre: "entregar_pedido", para: TRABAJAN,
    propiedades: { pedido_id: ID, clave: CLAVE, como: { type: "string", enum: ["hecho", "pregunta", "no_pude"], description: "hecho: quedó listo. pregunta: te falta una respuesta del dueño para seguir. no_pude: algo lo impide." }, resultado: S(6000, "Hecho: qué quedó, dónde verlo y qué falta. Pregunta: qué necesitas saber y las opciones. No pude: el error exacto y hasta dónde llegaste.") },
    requeridos: ["pedido_id", "clave", "como", "resultado"],
    descripcion: "Solo para el hilo que hace el pedido: devuelve el trabajo a la oficina. Es lo último que haces. Nunca digas que hiciste algo que no hiciste.",
    hacer: async (ctx, a) => {
      const r = await M.entregar(ctx, a);
      if (r.falta) return { nota: "TODAVÍA NO se entregó: el dueño escribió mientras trabajabas.", escribio_el_dueno: r.falta.map(rotulado), que_sigue: "Atiéndelo y vuelve a llamar a entregar_pedido." };
      return { nota: a.como === "hecho" ? (r.espera ? "Entregado. Espera el sí del dueño: no hagas nada más." : "Entregado.") : a.como === "pregunta" ? "La pregunta quedó a la vista del dueño." : "Quedó como fallido, con tu motivo.",
        que_sigue: a.como === "pregunta" ? "Termina. Si el dueño te contesta aquí mismo, sigue y vuelve a entregar con la misma clave; si contesta en la oficina, se abre otro hilo." : "Termina con un resumen corto en este hilo." };
    } },
];
