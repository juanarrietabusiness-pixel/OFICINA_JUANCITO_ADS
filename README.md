# Oficina Juancito Ads

Donde viven los **agentes** de la agencia y sus **tareas**. No crea contenido ni programa publicaciones: eso lo hace el
Calendario de Marketing, y los agentes lo usan por MCP.

Cada agente con sesión es una **tarea programada de Claude** con dos conectores: esta Oficina (le dice quién es y qué
le toca) y el Calendario (donde hace el trabajo). La oficina reparte las tareas, guarda tus aprobaciones y decide
cuándo despertar una sesión y cuándo esperar.

- El porqué de todo: [`docs/PLANO.md`](docs/PLANO.md) y el mapa [`docs/mapa.html`](docs/mapa.html).
- Publicarla: [`docs/DESPLEGAR.md`](docs/DESPLEGAR.md).
- Montar el lado de Claude: [`docs/CLAUDE.md`](docs/CLAUDE.md).
- Mandar órdenes desde Duet, otro Claude o por API: [`docs/MANDO.md`](docs/MANDO.md).
- El MCP de la oficina: [`docs/MCP.md`](docs/MCP.md).

## Qué hay hecho

| Parte | Estado |
|---|---|
| Islas, grupos, agentes y clientes como datos (crear, ocultar, apagar, mover) | Hecho y probado |
| La oficina en 3D, dibujada desde los datos | Hecho; probado en Chromium, no en teléfonos reales |
| Tareas, automatizaciones y la semana | Hecho y probado |
| MCP de la oficina (agentes, dueño, mando y trabajo) | Hecho y probado contra el Worker local |
| Aprobaciones y despertar, con reglas como dato | Hecho; el disparo real a Claude **no se ha probado** |
| Chat con cada agente: el mensaje abre un hilo con el cliente y el pedido | Hecho; el disparo real a Claude **no se ha probado** |
| El mando: una orden por MCP, API o panel se reparte por cliente y función, abre los hilos y recibe lo que entregan ([`docs/MANDO.md`](docs/MANDO.md)) | Hecho y probado con un Claude simulado; el disparo real **no se ha probado** |
| Chat con IA de pago (Claude, ChatGPT, Grok, Meta AI) | Hecho; **no se ha probado** contra el servicio real |
| Prompts para Claude en Chrome | Hecho; no se han corrido en claude.ai |
| Publicada en Cloudflare | **No.** Falta tu sí y dos secretos (ver DESPLEGAR) |

## Trabajar aquí

```bash
npm install
npm test            # todas las pruebas (Node, sin red)
npm run verificar   # pruebas + build: lo mismo que corre GitHub
npm run dev:worker  # la oficina entera en tu máquina, en http://localhost:8787
```

Para `dev:worker` crea antes un archivo `.dev.vars` (no se sube) con `SECRETO_SESION` (24 letras o más) y `CLAVE_ADMIN`
(10 o más). Las reglas del código están en [`CLAUDE.md`](CLAUDE.md).

## Origen

Inspirada en las ideas de Agents Office (una oficina que se dibuja desde datos, tareas con estados, aprobaciones) y de
Chatman (despertar, reservas, «lo que escribe un agente es un reporte por comprobar»). **Todo el código es nuevo**: no
se copió código, modelos ni marca de ninguno de los dos.
