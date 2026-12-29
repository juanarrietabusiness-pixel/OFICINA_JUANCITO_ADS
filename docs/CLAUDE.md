# El lado de Claude: proyectos, sesiones y despertar

Cómo se monta en claude.ai lo que la oficina necesita. **Nada de esto se ha corrido todavía en claude.ai.**

## La idea

```
Tarea programada «Oficina · REDACTOR» (claude.ai)
   ├── conector Oficina REDACTOR  → mi_turno, tomar_tarea, entregar_tarea   (quién es y qué le toca)
   └── conector CALENDARIO MARKETING → ficha_de_textos, editar_publicacion… (el trabajo)
                         └── el resultado vuelve a la oficina con entregar_tarea
```

- **Un agente con sesión = una tarea programada de Claude**, con su sesión fija y su llave de la oficina.
- **La instrucción de la tarea es corta y siempre igual** («llama a mi_turno y haz solo lo que diga»). Lo que hay que
  hacer cada día lo dice la oficina al entrar, no el texto guardado en Claude: así cambiar el trabajo de un agente no
  obliga a tocar Claude.
- **El horario de Claude solo decide cuándo ENTRA** el agente. Qué hace al entrar son las tareas programadas de la
  oficina (pestaña «Programadas»), que dejan tareas en su cola.
- **Las tareas programadas de Claude corren como mucho cada hora** y gastan del plan. Por eso cada agente entra pocas
  veces: una o dos al día, o solo los días de sus clientes.

## Cuántas sesiones

| Agente | Entra | Por qué |
|---|---|---|
| ESTRATEGA | 1 vez al día, 09:10 | Casi siempre no tiene nada y termina en segundos; el día 20 arma el mes |
| REDACTOR | Lunes a viernes, 09:10 | Un cliente por día |
| DISEÑADOR | Martes a sábado, 09:40 | Un cliente por día, el día después de los textos |
| CALIDAD | Martes a sábado, 15:10 | Revisa lo que se hizo por la mañana |
| PROGRAMACIÓN | Lunes a viernes, 16:40 | Cola y fallos |
| SUPERVISOR | No tiene sesión | Corre por API dentro de la oficina |

Son **5 tareas programadas** de Claude al arrancar, unas 26 entradas por semana. Hoy la sola «Revisión de Chatman»
entra 17 veces al día.

## Qué despierta una sesión fuera de su hora

Está en Ajustes → Despertar, como interruptores. De fábrica:

| Situación | ¿Despierta? |
|---|---|
| Le escribes a un agente en su chat: abre un hilo por mensaje, con el cliente y el pedido dentro | Sí |
| Llega una orden al mando, o la hora de una tarea programada de la oficina | Sí, un hilo por pedido |
| Pulsas «Hazlo ahora» o «Despertar ahora» | Sí |
| Dices sí a algo que no puede esperar a su próxima visita (marcas «urgente», o su fecha límite cae antes) | Sí |
| Dices sí a algo sin prisa | No: lo ve al entrar |
| Falló una publicación que salía hoy (señal de otro sistema) | Sí |
| El cliente final pidió cambios en algo que sale pronto (señal) | Sí, si urge |
| Creas una tarea de prioridad alta con fecha límite cercana | Sí, si urge |
| Una revisión o comprobación quedó hecha | No |
| Un agente nombra a otro | No |
| Dices no o después | No |

Y nunca: encima de una sesión de ese agente que ya trabaja, dos veces en diez minutos, a un agente apagado, ni se
reintenta un disparo fallido (cada disparo abre otra sesión).

Las dos señales («falló una publicación», «el cliente pidió cambios») necesitan que el calendario avise a la oficina
(`POST /api/senales`). **Eso todavía no existe en el calendario**: es un cambio pequeño allá, pendiente.

El mando y el chat son la excepción a lo de la sesión que trabaja y a los diez minutos: cada pedido abre su propio hilo.
El pedido viaja en el disparo con una clave, y el hilo devuelve su resultado a la oficina con ella
([`MANDO.md`](MANDO.md)). Claude admite 30 disparos por hora por tarea. Una tarea en pausa en Claude rechaza el
disparo, y el chat lo dice.

## Montarlo, paso a paso

Todo sale de la propia oficina: **Ajustes → Claude**.

1. **«Revisar qué hay ya en Claude»** da un prompt de solo lectura. Pégalo en Claude en Chrome con claude.ai abierto;
   te dirá qué tareas programadas existen y cuánto del plan ya se usa.
2. **«Prompt para Claude»** en cada agente crea una llave nueva de ese agente y da el prompt que: añade el conector de
   la oficina, crea la tarea programada con su instrucción fija y su horario, y saca la dirección y la llave de disparo.
3. **Ajustes → Despertar → «Poner»** en ese agente: ahí se pegan la dirección y la llave de disparo. No se escriben en
   ningún chat.
4. **«Probar»** en ese mismo renglón abre una sesión. Si Claude la rechaza, la oficina dice por qué.
5. **Programadas → activar** las tareas programadas de ese agente (nacen en pausa).

## El prompt de un agente (ejemplo, sin llave)

Es lo que genera el botón; aquí va para que se pueda leer antes:

```
Vas a preparar en claude.ai la tarea programada del agente «REDACTOR» de la Oficina Juancito Ads. Hazlo paso a paso
y, antes de guardar nada, dime qué vas a guardar. No inventes pantallas: si algo no aparece como lo describo, detente
y cuéntame qué ves.

DATOS
- Nombre de la tarea programada: Oficina · REDACTOR
- Conector de la Oficina (personalizado, sin inicio de sesión): nombre «Oficina REDACTOR», dirección: (la da la oficina)
- Otros conectores que necesita: CALENDARIO MARKETING.
- Horario (hora de Panamá): el de sus tareas programadas en la oficina.
- Instrucción fija: (la da la oficina; empieza por «Eres REDACTOR… Llama a mi_turno…»)

PASOS
1. claude.ai → Ajustes → Conectores: añadir el conector de la oficina si no existe.
2. claude.ai/code/routines: crear la tarea programada con ese nombre, instrucción y horario.
3. Dejar activos SOLO los conectores listados.
4. Elegir sesión fija, si la pantalla lo ofrece.
5. Editar → Activador → API: copiar la dirección de disparo y generar la llave (se ve una vez).
6. Pegar las dos en la Oficina → Ajustes → Despertar → REDACTOR. No escribirlas en el chat.
7. Contar qué quedó creado, sin repetir llaves ni direcciones.
```

## Límites conocidos

- La conexión del conector de la oficina lleva la llave **dentro de la dirección**, porque los conectores personalizados
  de Claude no dejan poner cabeceras. Quien vea esa dirección entra como ese agente: se revoca en Ajustes → Llaves.
  Un inicio de sesión de verdad (OAuth) queda para más adelante.
- En el calendario todos los Claudes conectados por Juan firman igual. Quién fue lo sabe la bitácora de la oficina.
- El disparo por API de Claude está en prueba y puede cambiar; si cambia, se toca solo
  `worker/modulos/despertar/logica.js`.
