# El mando: la oficina como control remoto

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
A una hora fija, sin que nadie mande nada: pestaña Programadas.

## Lo que no pasa nunca

- Un disparo no se repite solo. La misma orden en 3 minutos (o la misma `marca` en 24 horas) no abre otro hilo.
- No se pasa del freno (Ajustes → Despertar): de fábrica, 20 hilos por hora y 80 por día.
- Ninguna llave aprueba un borrador. El hilo deja todo sin publicar.
- Un hilo que no entrega en 24 horas queda como fallido, a la vista.

## Lo que falta para usarlo

1. Publicar la oficina con este cambio.
2. En claude.ai, a cada tarea programada: activador «API», y pegar su dirección y su llave en Ajustes → Despertar.
3. Que los hilos tengan los conectores Calendario de Marketing y Oficina, con sus herramientas en «Permitir siempre»: un
   permiso por preguntar deja el hilo parado.
4. Encender esas tareas en Claude (en pausa rechazan el disparo). Sin horario, solo corren cuando la oficina las llama.

## Límites

- Claude no deja escribir en un hilo ya abierto: seguir un pedido terminado abre otro con todo lo hablado.
- 30 disparos por hora por tarea y 100 por cuenta. El disparo por API está en prueba y puede cambiar.
- **No se ha probado contra el Claude real**, ni desde Duet.
