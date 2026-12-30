# El mando: la oficina como control remoto

## Dos motores, siempre los mismos

| | Con qué | Dónde se elige |
|---|---|---|
| **Chatear** con un agente | Una IA de pago por API: Claude, ChatGPT, Grok o Meta AI | General y agente por agente en Ajustes → API y tokens, o en su ficha |
| **Hacer una tarea** | La suscripción de Claude, por su tarea programada | Ajustes → Despertar (enlace y llave) |

El cambio de uno a otro: si en la charla pides un trabajo, el agente contesta y la oficina abre la tarea. «Mandar como
tarea» va directo, sin pasar por la IA de pago.

```
Duet, otro Claude, el panel, la API o el reloj
   └── mandar «crea el contenido de D'CASA»
         └── REPARTIDOR: qué cliente y qué función
               └── dispara la tarea programada de Claude que toca → se abre un hilo
                     └── el hilo trabaja en el Calendario de Marketing y entrega en la oficina
```

## Cómo reparte

1. **Lo que se dice manda:** cliente y agente por su nombre (o `@DISEÑADOR` en la orden).
2. **La IA por API**, si está encendida en Ajustes: puede partir la orden en pasos y dejar uno esperando a otro.
3. **Las palabras de cada agente** (campo de su ficha): una sola función va a ese agente.
4. Un pedido general («hazme el contenido») va a la tarea programada **del cliente**, que lo hace entero en un hilo.
5. Si no se sabe el cliente, no adivina: contesta qué falta. Se repite la orden completa.

**Jefes.** Cada agente tiene un jefe (su ficha). Lo que se le manda a un jefe lo reparte dentro de su equipo, por los
mismos caminos, y queda apuntado quién delegó; lo que no es de nadie lo hace él. De fábrica: SUPERVISOR → ESTRATEGA
(Redactor, Diseñador, Video, Calidad, Programación), ANUNCIOS (Métricas), CEREBRO (Explorador), ENLACE DE TIENDA.

## Al momento o por rondas

- **Al momento** (de fábrica, todos menos cuatro): cada tarea abre su hilo ya.
- **Por rondas** (ESTRATEGA, MÉTRICAS, SUPERVISOR, EXPLORADOR): sus tareas esperan. A su hora entra la tarea programada
  de Claude **atada a un hilo fijo**, llama a `tomar_ronda` y hace todo en esa misma sesión: lo juntado y lo de siempre
  (campo «Qué hace en cada ronda»). Con `ahora: true` o «Hazlo ahora» se abre un hilo sin esperar.

El disparo por API de Claude abre SIEMPRE un hilo nuevo: seguir en la misma sesión solo lo logra una tarea programada
con horario y atada a un hilo. Esas se crean en Claude, no aquí.

El hilo se abre con la tarea del agente; si no tiene enlace puesto, con la del cliente (y al revés no: un pedido general
sale solo por la del cliente).

## Conectar a otro

Ajustes → Llaves → «Mandar órdenes». La dirección que da sirve como servidor MCP en Duet, en otra cuenta de Claude o en
cualquier programa que hable MCP. Una llave por cada uno: así se sabe quién mandó qué, y se revoca suelta.

Sin MCP:

```bash
curl -X POST https://LA-OFICINA/api/mando/externo -H "authorization: Bearer LA-LLAVE" -H "content-type: application/json" \
  -d '{"instruccion":"Crea el contenido de D'\''CASA","marca":"lunes-dcasa"}'
curl https://LA-OFICINA/api/mando/externo/EL-PEDIDO -H "authorization: Bearer LA-LLAVE"
```

También acepta `cliente`, `agente`, `espera_el_si` y `despues_de` (el pedido que tiene que terminar antes).
A una hora fija, sin que nadie mande nada: pestaña Automatizaciones, o `guardar_automatizacion` por MCP. La oficina nace sin ninguna.

## Lo que no pasa nunca

- Un disparo no se repite solo. La misma orden en 3 minutos (o la misma `marca` en 24 horas) no abre otro hilo.
- No se pasa del freno (Ajustes → Despertar): de fábrica, 20 hilos por hora y 80 por día.
- Ninguna llave aprueba un borrador. El hilo deja todo sin publicar.
- Un hilo que no entrega en 24 horas queda como fallido, a la vista.

## Lo que falta para usarlo

1. En claude.ai, a cada tarea programada: activador «API», y pegar su dirección y su llave en Ajustes → Despertar.
2. Que los hilos tengan los conectores Calendario de Marketing y Oficina, con sus herramientas en «Permitir siempre»: un
   permiso por preguntar deja el hilo parado.
3. Pegar en Ajustes → API y tokens la llave de la IA con que se quiera chatear.
4. Encender esas tareas en Claude (en pausa rechazan el disparo). Sin horario, solo corren cuando la oficina las llama.

## Límites

- Claude no deja escribir en un hilo ya abierto: seguir un pedido terminado abre otro con todo lo hablado.
- 30 disparos por hora por tarea y 100 por cuenta. El disparo por API está en prueba y puede cambiar.
- **No se ha probado contra el Claude real**, ni desde Duet, ni con una llave de verdad de Anthropic, OpenAI, xAI o Meta.
