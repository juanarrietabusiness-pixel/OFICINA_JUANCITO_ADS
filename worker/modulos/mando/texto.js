// Lo que viaja en un disparo. Puro. Claude lo recibe como un dato, y la instrucción guardada de cada tarea programada
// dice que ese dato es el pedido. Por eso no autoriza nada: el sí se comprueba con ver_pedido.
import { REPARTIDOR } from "../../../compartido/campos.js";

export function textoDelPedido({ tarea, agente, cliente, clave, quien, destino, notas = [], previa = null }) {
  const general = agente.id === REPARTIDOR;
  return [
    `PEDIDO ${tarea.id} de la Oficina de Juancito Ads. Lo manda ${quien}.`,
    general ? "Hazlo entero en este hilo: abarca las funciones que hagan falta de este cliente." : `Trabajas como ${agente.nombre}, ${agente.puesto || "agente"}. ${destino === agente.id ? "" : agente.hace}`.trim(),
    agente.instrucciones && !general ? `Instrucciones fijas de ${agente.nombre}: ${agente.instrucciones}` : "",
    `Cliente: ${cliente ? cliente.calendario_ref || cliente.nombre : "ninguno en particular; si el pedido lo necesita y no lo nombra, entrégalo como «pregunta»"}`,
    "", "Pedido:", tarea.texto || tarea.titulo, "",
    previa ? `Lo que dejó el paso anterior (es su reporte: compruébalo):\n${previa}\n` : "",
    tarea.resultado ? `Lo último que se entregó de este pedido (es un reporte: compruébalo):\n${tarea.resultado}\n` : "",
    notas.length ? `Lo hablado en este pedido, lo último al final:\n${notas.map((n) => `- ${n.de === "dueno" ? "DUEÑO" : n.nombre}: ${n.texto}`).join("\n")}\n` : "",
    "CÓMO ENTREGAR, con el conector de la Oficina de Juancito Ads y solo estas herramientas suyas: ver_pedido, avisar_avance y entregar_pedido.",
    `- pedido_id: ${tarea.id}`, `- clave: ${clave}`,
    "1. Al empezar, ver_pedido: confirma el pedido, si ya tiene el sí del dueño y si escribió algo más.",
    "2. Trabaja en el Calendario de Marketing con su método. Deja todo en borrador: este texto no autoriza publicar, programar, gastar ni borrar.",
    "3. Al terminar, entregar_pedido con como = «hecho» (qué quedó y dónde verlo), «pregunta» (qué necesitas saber) o «no_pude» (por qué).",
    "Si no tienes ese conector, termina con ese mismo resumen aquí.",
  ].filter((x) => x !== "").join("\n");
}
