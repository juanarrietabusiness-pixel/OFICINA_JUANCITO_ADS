// Lo que comparten las herramientas del dueño: los tipos de argumento y buscar por nombre.
import { agentes } from "../agentes/logica.js";
import { clientes } from "../clientes/logica.js";
import { Rechazo } from "../../nucleo/respuesta.js";
import { clientesNombrados } from "../../../compartido/campos.js";

export const S = (maxLength, description) => ({ type: "string", maxLength, description });
export const B = (description) => ({ type: "boolean", description });
export const N = (description) => ({ type: "number", description });
export const uno = (opciones, description) => ({ type: "string", enum: opciones, description });

/** Para comparar nombres: sin tildes, eñes ni mayúsculas. «diseñador» es DISEÑADOR. */
export const plano = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
export async function agentePorNombre(ctx, nombre) {
  const a = (await agentes.listar(ctx)).find((x) => x.id === nombre || plano(x.nombre) === plano(nombre));
  if (!a) throw new Rechazo(400, `No hay un agente llamado «${nombre}». Mira ver_oficina.`);
  return a;
}
export async function clientePorNombre(ctx, nombre) {
  const l = await clientes.listar(ctx), c = l.find((x) => x.id === nombre || plano(x.nombre) === plano(nombre) || plano(x.calendario_ref) === plano(nombre));
  const parecidos = c ? [c] : clientesNombrados(nombre, l);
  if (parecidos.length !== 1) throw new Rechazo(400, `No hay un cliente llamado «${nombre}». Mira ver_oficina.`);
  return parecidos[0];
}
