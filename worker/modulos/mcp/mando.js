// El control remoto por MCP. Quien manda (dueño o una llave de mando) da la orden y la sigue; el hilo que la hace entrega
// con la clave que venía en su disparo. Decidir un borrador (sí/no) no está aquí, a propósito.
import * as M from "../mando/logica.js";
import * as T from "../tareas/logica.js";
import { agentes } from "../agentes/logica.js";
import { clientes } from "../clientes/logica.js";
import { decir, leer, nuevasDelDueno, rotulado } from "../sala/logica.js";
import { Rechazo } from "../../nucleo/respuesta.js";
import { ESTADOS_TAREA } from "../../../compartido/campos.js";
import { fechaTexto } from "../../../compartido/horario.js";

const S = (maxLength, description) => ({ type: "string", maxLength, description });
const B = (description) => ({ type: "boolean", description });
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
  return { pendiente: t.estado === "espera_previa" ? "se abrirá cuando termine el paso anterior" : "por abrir", enviando: "abriéndose" }[t.disparo] || "sin hilo: va por la cola del agente o por API";
}
const resumen = (t, n) => ({ pedido_id: t.id, titulo: t.titulo, agente: n.get(t.agente_id), cliente: n.get(t.cliente_id), estado: ESTADOS_TAREA[t.estado], hilo: hilo(t), enlace: t.enlace || undefined });

export const DE_MANDO = [
  { nombre: "mandar", para: MANDAN,
    propiedades: {
      instruccion: S(M.ORDEN_MAX, "Lo que pidió el dueño, completo y con sus palabras."),
      cliente: S(400, "Opcional. El cliente, varios separados por comas, o «todos». Si no, se reconoce en la instrucción."),
      agente: S(200, "Opcional. El agente (DISEÑADOR, REDACTOR…) o varios separados por comas. Sin él, la oficina decide."),
      espera_el_si: B("true: al terminar deja un borrador que espera el sí del dueño en el panel. Por defecto false; en los dos casos el contenido queda sin publicar."),
      despues_de: S(60, "Opcional. El pedido_id que tiene que quedar hecho antes de que este arranque."),
      marca: S(80, "Opcional. Un texto tuyo que identifica esta orden: repetirla con la misma marca no abre otro hilo."),
      solo_plan: B("true: enseña a quién le tocaría, sin abrir nada."),
    },
    requeridos: ["instruccion"],
    descripcion: "EL CONTROL REMOTO. Úsala cuando el dueño quiere que se HAGA algo: «crea el contenido de D'CASA», «que el diseñador haga tres posts de Rofer», «revisa las métricas de todos los clientes». La oficina reparte la orden por cliente y por función y abre un hilo de Claude por cada una, que trabaja en el Calendario de Marketing. Devuelve el enlace de cada hilo. Gasta del plan de Claude: una vez por orden, solo cuando el dueño lo pidió. Para seguir un pedido que ya existe usa seguir_pedido.",
    hacer: async (ctx, a) => {
      const r = await M.mandar(ctx, { ...a, texto: a.instruccion });
      if (r.plan) return { nota: "Solo es el plan: no se abrió nada.", decidido_por: r.por, pasos: r.pasos.map((p) => ({ agente: p.agente.nombre, cliente: p.cliente?.nombre, parte: p.parte || undefined, despues_del_paso: p.tras === null ? undefined : p.tras + 1 })), omitidos: r.omitidos, que_sigue: "Si es lo que quiere el dueño, llama a mandar sin solo_plan." };
      const n = await nombres(ctx), van = r.pedidos.filter((t) => t.disparo === "abierto").length;
      return { nota: r.repetida ? "Esa misma orden ya se mandó hace un momento: estos son sus pedidos, no se abrió otro." : `${van} hilo(s) abierto(s) de ${r.pedidos.length} pedido(s).`,
        pedidos: r.pedidos.map((t) => resumen(t, n)), omitidos: r.omitidos.length ? r.omitidos : undefined,
        que_sigue: "Dale al dueño los enlaces y di lo que no se abrió y por qué. No repitas la orden: ver_pedido dice cómo va." };
    } },
  { nombre: "ver_pedidos", para: MANDAN, lee: true, propiedades: { estado: { type: "string", enum: ["abiertas", ...Object.keys(ESTADOS_TAREA)], description: "Opcional: solo los de ese estado." } },
    descripcion: "Los últimos pedidos que se mandaron a los agentes (máximo 40), con su estado y el enlace de su hilo. Para leer lo que entregó uno, ver_pedido.",
    hacer: async (ctx, a) => {
      const [l, n] = [await T.listar(ctx, { conDisparo: true, estado: a.estado, tope: 41 }), await nombres(ctx)];
      return { nota: `${Math.min(l.length, 40)} pedido(s).`, hay_mas: l.length > 40, pedidos: l.slice(0, 40).map((t) => resumen(t, n)), que_sigue: "Los que «te pregunta» esperan una respuesta: seguir_pedido." };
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
  { nombre: "seguir_pedido", para: MANDAN, propiedades: { pedido_id: ID, mensaje: S(3000, "La respuesta, el cambio o lo que sigue, con las palabras del dueño."), nuevo_hilo: B("Solo si el hilo se quedó parado: abre otro y el anterior ya no podrá entregar.") }, requeridos: ["pedido_id", "mensaje"],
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
