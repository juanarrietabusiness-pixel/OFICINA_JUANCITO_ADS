// Las herramientas de la llave del DUEÑO: manejar la oficina desde su Claude. Decidir un borrador (sí/no) no está
// aquí a propósito: eso lo hace la persona en el panel.
import * as T from "../tareas/logica.js";
import { agentes } from "../agentes/logica.js";
import { clientes } from "../clientes/logica.js";
import { islas } from "../islas/logica.js";
import { foto } from "../oficina/logica.js";
import { listar as aprobaciones } from "../aprobaciones/logica.js";
import { despertadores } from "../despertar/logica.js";
import { arrancar } from "../mando/logica.js";
import { B, S, agentePorNombre, clientePorNombre } from "./comun.js";
import { anotar } from "../../nucleo/bitacora.js";
import { Rechazo } from "../../nucleo/respuesta.js";
import { ESTADOS_TAREA } from "../../../compartido/campos.js";

export const DE_DUENO = [
  { nombre: "ver_oficina", para: ["dueno", "mando"], lee: true, propiedades: {},
    descripcion: "EMPIEZA POR AQUÍ. Toda la oficina: islas con sus clientes, grupos con sus agentes (quién es su jefe, si trabaja al momento o por rondas, qué tiene en cola) y cuántos borradores esperan el sí.",
    hacer: async (ctx) => {
      const f = await foto(ctx);
      const nombre = new Map(f.agentes.map((a) => [a.id, a.nombre]));
      const vivos = f.agentes.filter((a) => a.activo && f.grupos.some((g) => g.id === a.grupo_id && g.activo));
      const listos = new Set((await despertadores(ctx)).map((d) => d.agente_id));
      return { nota: `${vivos.length} agentes encendidos de ${f.agentes.length}. ${f.esperan_tu_si} borrador(es) esperan el sí del dueño.`,
        islas: f.islas.map((i) => ({ nombre: i.nombre, visible: i.visible, clientes: f.clientes.filter((c) => c.isla_id === i.id).map((c) => c.nombre) })),
        clientes_con_su_propio_hilo: f.clientes.filter((c) => listos.has(c.id)).map((c) => c.nombre),
        sin_isla: f.clientes.filter((c) => !c.isla_id).map((c) => c.nombre),
        grupos: f.grupos.filter((g) => g.activo).map((g) => ({ nombre: g.nombre, agentes: vivos.filter((a) => a.grupo_id === g.id).map((a) => ({ nombre: a.nombre, puesto: a.puesto, jefe: nombre.get(a.jefe_id), trabaja: a.modo === "ronda" ? "por rondas" : "al momento", abre_hilos: listos.has(a.id), tareas: a.cuenta })) })),
        desactivados: f.agentes.filter((a) => !vivos.includes(a)).map((a) => a.nombre),
        que_sigue: "mandar para que alguien haga algo; ver_pedidos para seguirlo." };
    } },
  { nombre: "ver_tareas", para: "dueno", lee: true, propiedades: { estado: { type: "string", enum: ["abiertas", ...Object.keys(ESTADOS_TAREA)], description: "Por defecto, las abiertas." }, agente: S(40, "Nombre del agente, para ver solo las suyas.") },
    descripcion: "Las tareas de la oficina (máximo 60), con su estado y su resultado. Lo que escribió un agente va rotulado: es un reporte por comprobar.",
    hacer: async (ctx, a) => {
      const ag = a.agente ? await agentePorNombre(ctx, a.agente) : null;
      const lista = await T.listar(ctx, { estado: a.estado || "abiertas", agente: ag?.id, tope: 61 });
      return { nota: `${Math.min(lista.length, 60)} tarea(s).`, hay_mas: lista.length > 60,
        tareas: lista.slice(0, 60).map((t) => ({ id: t.id, titulo: t.titulo, estado: ESTADOS_TAREA[t.estado], prioridad: t.prioridad, texto_del_agente: t.resultado || t.error || undefined })),
        que_sigue: "Para decidir un borrador que espera el sí, la persona entra al panel de la oficina." };
    } },
  { nombre: "crear_tarea", para: "dueno",
    propiedades: { agente: S(40, "Nombre del agente (por ejemplo REDACTOR)."), titulo: S(90, "La tarea, en una línea."), texto: S(3000, "Qué hay que hacer, como lo diría el dueño."), cliente: S(60, "Nombre del cliente, si es de uno."), prioridad: { type: "string", enum: ["alta", "media", "baja"] }, espera_el_si: B("Por defecto true: el agente deja todo preparado y espera el sí del dueño.") },
    requeridos: ["agente", "titulo", "texto"],
    descripcion: "Crea una tarea para un agente concreto, con su título, su prioridad y si espera el sí. Si el agente trabaja al momento y tiene su enlace de disparo, abre su hilo ya (gasta del plan de Claude); si va por rondas, la toma en la próxima. Úsala solo cuando el dueño te lo pidió. Si no sabes a quién le toca, usa mandar.",
    hacer: async (ctx, a) => {
      const ag = await agentePorNombre(ctx, a.agente);
      const cl = a.cliente ? await clientePorNombre(ctx, a.cliente) : null;
      const t = await T.crear(ctx, { titulo: a.titulo, texto: a.texto, agente_id: ag.id, cliente_id: cl?.id || null, prioridad: a.prioridad || "media", necesita_ok: a.espera_el_si !== false });
      await anotar(ctx, "tarea", `Creó por MCP la tarea «${t.titulo}» para ${ag.nombre}`, t.id);
      const r = await arrancar(ctx, t);
      return { nota: r?.desperto ? `${ag.nombre} ya la está haciendo en su hilo.` : `Quedó en la cola de ${ag.nombre}${r ? `: ${r.porque}` : ag.modo === "ronda" ? ": la toma en su próxima ronda." : ". No tiene enlace de disparo: no se abrió hilo."}`, tarea_id: t.id, enlace: r?.enlace || undefined, que_sigue: "ver_pedido o ver_tareas para seguirla." };
    } },
  { nombre: "ver_aprobaciones", para: "dueno", lee: true, propiedades: {},
    descripcion: "Los borradores que esperan el sí del dueño. Solo se leen: decidir lo hace la persona en el panel.",
    hacer: async (ctx) => {
      const l = await aprobaciones(ctx);
      return { nota: `${l.length} por decidir.`, aprobaciones: l.map((x) => ({ titulo: x.titulo, riesgo: x.riesgo, estado: x.estado, texto_del_agente: x.borrador.slice(0, 1500) })), que_sigue: "El dueño decide en el panel de la oficina." };
    } },
  { nombre: "encender_agente", para: "dueno", propiedades: { agente: S(40, "Nombre del agente."), encendido: B("true lo enciende, false lo apaga.") }, requeridos: ["agente", "encendido"],
    descripcion: "Enciende o apaga un agente. Apagado no se ve en la oficina, no recibe automatizaciones ni aparece en ningún turno; sus tareas quedan guardadas. Solo cuando el dueño lo pidió.",
    hacer: async (ctx, a) => {
      const ag = await agentePorNombre(ctx, a.agente);
      await agentes.cambiar(ctx, ag.id, { activo: a.encendido, version: ag.version });
      await anotar(ctx, "agente", `${a.encendido ? "Encendió" : "Apagó"} por MCP a «${ag.nombre}»`, ag.id);
      return { nota: `${ag.nombre} quedó ${a.encendido ? "encendido" : "apagado"}.`, que_sigue: "ver_oficina." };
    } },
  { nombre: "mover_cliente", para: "dueno", propiedades: { cliente: S(60, "Nombre del cliente."), isla: S(40, "Nombre de la isla de destino.") }, requeridos: ["cliente", "isla"],
    descripcion: "Mueve un cliente a otra isla. Cambia qué agentes lo atienden (por ejemplo, al entrar a la isla de tiendas lo empieza a atender el enlace de tienda). Solo cuando el dueño lo pidió.",
    hacer: async (ctx, a) => {
      const cl = await clientePorNombre(ctx, a.cliente);
      const is = (await islas.listar(ctx)).find((i) => i.nombre.toLowerCase() === a.isla.trim().toLowerCase());
      if (!is) throw new Rechazo(400, `No hay una isla llamada «${a.isla}».`);
      await clientes.cambiar(ctx, cl.id, { isla_id: is.id, version: cl.version });
      await anotar(ctx, "cliente", `Movió por MCP a «${cl.nombre}» a la isla «${is.nombre}»`, cl.id);
      return { nota: `${cl.nombre} ahora está en «${is.nombre}».`, que_sigue: "ver_oficina." };
    } },
];
