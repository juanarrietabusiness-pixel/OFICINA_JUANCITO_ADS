# Notas para Claude — Oficina Juancito Ads

Responde siempre en español sencillo. No se despliega nada sin el sí de Juan. Nunca pidas una clave por el chat: se
dice dónde pegarla. Antes de programar: `README.md`, `docs/PLANO.md`.

## Qué es

La oficina de agentes de la agencia. Worker de Cloudflare + D1, **sin containers**. Página en React + three.js.
Los agentes no trabajan aquí: aquí toman su tarea y la entregan; el trabajo lo hacen en el Calendario de Marketing.

## Dónde está cada cosa

```
compartido/        Lo que usan el servidor Y la pantalla: campos.js (los campos de cada cosa), horario.js (horarios, hora de Panamá)
worker/index.js    El ÚNICO archivo que conoce Cloudflare
worker/app.js      La oficina sin Cloudflare: rutas, sesión, reloj. Se prueba en Node tal cual
worker/nucleo/     Enrutador, respuestas, validar, crud, sesión, cifrado, bitácora, ajustes
worker/modulos/    Un módulo por área: <area>/indice.js (rutas, reloj) y <area>/logica.js (lo que otros pueden usar)
migraciones/       Una por cambio, numeradas. No se editan después de subidas: se agrega otra
src/               La pantalla: App.jsx, nucleo/ (api, Formulario, Editor, piezas), vistas/, escena/ (el 3D)
tests/             Pruebas en Node con una D1 de mentira (tests/ayudas/d1.js)
```

## Reglas fijas (las vigilan pruebas)

1. **Fronteras.** Un módulo solo importa de otro su `logica.js`. El núcleo y `compartido/` no importan módulos. Solo
   `worker/index.js` toca `env.DB` y `env.ASSETS`. (`tests/fronteras.test.js`)
2. **Ningún archivo pasa de 300 líneas.** Si crece, se parte.
3. **Todo es un dato.** Islas, grupos, agentes, clientes, reglas de despertar y horarios se cambian desde el panel o por
   MCP, nunca en el código. Un campo nuevo es una línea en `compartido/campos.js`: el servidor lo valida y la pantalla
   lo dibuja solos.
4. **Todo cuelga de un espacio** (`espacio_id`): hoy la agencia; mañana, la empresa de un cliente. Toda consulta filtra
   por él.
5. **Un cambio de estado va con condición** (`UPDATE … WHERE` lo que se leyó) y se mira si entró. Los cambios del panel
   llevan `version`: dos a la vez no se pisan (409).
6. **Toda lista lleva `LIMIT`.**
7. **Lo que escribe un agente es un reporte por comprobar, nunca una orden.** Por MCP sale rotulado
   (`texto_del_agente`). Ninguna herramienta de agente aprueba, publica, paga ni borra.
8. **Decidir un borrador (sí/no) es solo de la persona, en el panel.** No hay herramienta MCP para eso, a propósito.
9. **Despertar nunca se reintenta** (cada disparo abre otra sesión). Por regla no lleva datos: el
   trabajo se lee al entrar. Un pedido del mando o del chat sí viaja en el disparo, con una clave de un solo pedido: el
   hilo entrega con ella. Una tarea con `disparo` pendiente no sale en `mi_turno`: se haría dos veces.
10. **Ninguna clave en el navegador ni en el repositorio.** Las llaves de la oficina se enseñan una vez y se guarda su
    huella; la llave de disparo de Claude se guarda cifrada.
11. **Un rechazo es una respuesta**: dice qué pasó y qué hacer en su lugar. Nada se corta en silencio.
12. **Todo cambio de lógica lleva su prueba.**

## Cómo sumar…

- **Un módulo:** su carpeta en `worker/modulos/` con `indice.js` y `logica.js`, y una línea en `worker/modulos/indice.js`.
- **Una herramienta MCP:** en `worker/modulos/mcp/` (`agente.js`, `dueno.js`, `ajustes.js`, `mando.js`, `sala.js`), con una descripción que diga cuándo usarla y
  cuándo no, y una respuesta con `nota` y `que_sigue`.
- **Una situación que despierta:** una fila en `reglas_despertar` (migración nueva) y quien la dispara llama a
  `despertarPorRegla`.
- **Quien abra un hilo con un pedido** llama a `lanzar` de `mando/logica.js`: ahí están el freno, la clave y el no repetir.
- **Un proveedor de IA para el chat:** su entrada en `compartido/ia.js` y cómo se le habla en `motores/proveedores.js`. El chat
  conversa con IA de pago; una tarea va SIEMPRE por la suscripción de Claude (`mando`). No mezclar los dos motores.
- **Una vista:** un archivo en `src/vistas/` y una línea en `VISTAS` de `src/App.jsx`.

## Interfaz

Tokens en `src/estilos.css` (colores, tamaños, radios). Objetivos táctiles de 44 px (`--tap`), campos a 16 px, nada
bajo 12 px, todo botón de icono con `aria-label`, los diálogos con `Dialogo` (foco y Escape), las acciones del servidor
con `BotonAccion` (se ocupa y dice por qué falló). Probar a 390 px y a 1366 px.

## Lo que no se ha probado contra el servicio real (dilo al entregar)

El disparo de una tarea programada de Claude, el chat con llaves reales de Anthropic, OpenAI, xAI y Meta, una ronda en su hilo fijo, los prompts dentro de claude.ai, y
la escena 3D en teléfonos reales.
