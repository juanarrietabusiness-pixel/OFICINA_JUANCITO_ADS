# El MCP de la oficina

`POST /mcp` con `Authorization: Bearer ofi_…`, o `POST /mcp/k/ofi_…` (la llave en la dirección, para los conectores de
Claude). JSON-RPC, sin estado. La llave dice quién eres: de un agente, de dueño (todo), de mando (Duet y otros
Claudes: ordenar y mirar) o de trabajo (solo entregar pedidos). Cada una ve solo sus herramientas.

Toda respuesta trae `nota` (qué pasó) y `que_sigue` (qué hacer ahora). Un rechazo trae `no_se_hizo`. Lo que escribió
un agente va como `texto_del_agente`.

## El mando y la sala

| Herramienta | Quién | Para qué |
|---|---|---|
| `mandar` | dueño, mando | Una orden: se reparte por cliente y función y abre los hilos |
| `chatear_con_agente`, `ver_chat` | dueño, mando | Conversar con un agente (IA de pago) y leer lo hablado |
| `ver_pedidos`, `ver_pedido` | dueño, mando (con su clave, el hilo) | Cómo va, qué se habló y qué entregó |
| `seguir_pedido` | dueño, mando | Contestar una pregunta o pedir cambios |
| `avisar_avance`, `entregar_pedido` | el hilo, con la clave de su disparo | Devolver el trabajo a la oficina |
| `leer_sala`, `decir` | dueño, mando, agente | La sala común. No abre hilos |

## Herramientas de un agente

| Herramienta | Para qué |
|---|---|
| `mi_turno` | Al empezar cada visita: las tareas que le tocan, en orden |
| `quien_soy` | Su nombre, puesto, qué hace y sus instrucciones fijas |
| `tomar_tarea` | Reserva una tarea 4 horas y devuelve su clave |
| `entregar_tarea` | Entrega el resultado; si espera tu sí, queda como borrador |
| `no_pude` | La deja como fallida, con el motivo |
| `soltar_tarea` | La devuelve a su cola |
| `mis_clientes` | Los clientes que atiende, con su nombre en el calendario |
| `proponer_tarea` | Deja una idea para sí o para otro agente (no entra a ninguna cola sola) |

Ninguna aprueba, publica, paga, borra ni cambia la oficina.

## Herramientas del dueño (tu Claude)

| Herramienta | Para qué |
|---|---|
| `ver_oficina` | Islas, grupos, agentes y cuántos borradores esperan |
| `ver_tareas` | Las tareas, con su estado y resultado |
| `crear_tarea` | Una tarea para un agente: abre su hilo, o espera a su ronda |
| `tomar_ronda` | Solo la tarea programada de un agente por rondas: toma lo que se le juntó |
| `configurar_agente` | IA, modelo y esfuerzo del chat, modo, jefe, grupo e instrucciones |
| `ver_ia`, `configurar_ia` | La IA general del chat. Las llaves no: se pegan en el panel |
| `ver_automatizaciones`, `guardar_automatizacion`, `borrar_automatizacion` | Lo que corre a una hora, con todos sus parámetros |
| `ver_aprobaciones` | Los borradores que esperan tu sí (solo leer) |
| `encender_agente` | Enciende o apaga un agente |
| `mover_cliente` | Mueve un cliente de isla |

Decir sí o no a un borrador no está: lo hace la persona en el panel.

## Añadir una herramienta

En `worker/modulos/mcp/` (`agente.js`, `dueno.js`, `ajustes.js`, `mando.js` o `sala.js`):

```js
{ nombre: "…", para: "agente" /* o varios: ["dueno", "mando"] */, lee: true /* si no cambia nada */,
  propiedades: { … }, requeridos: [ … ],
  descripcion: "Cuándo usarla y cuándo no.",
  hacer: async (ctx, args, quien) => ({ nota: "…", que_sigue: "…" }) }
```

Un argumento que no está en `propiedades` se rechaza antes de hacer nada.
