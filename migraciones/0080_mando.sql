-- El mando: una orden por MCP, por API o por el reloj se reparte en tareas, y cada una abre su hilo en Claude.
-- disparo: '' (va por la cola) · pendiente · enviando · abierto · duda (no se sabe si salió) · no_salio
ALTER TABLE tareas ADD COLUMN disparo TEXT NOT NULL DEFAULT '';
ALTER TABLE tareas ADD COLUMN disparo_detalle TEXT NOT NULL DEFAULT '';
ALTER TABLE tareas ADD COLUMN enlace TEXT NOT NULL DEFAULT '';
ALTER TABLE tareas ADD COLUMN orden_id TEXT;
ALTER TABLE tareas ADD COLUMN despues_de TEXT;
CREATE INDEX IF NOT EXISTS tareas_disparo ON tareas (disparo, estado);
CREATE INDEX IF NOT EXISTS tareas_despues ON tareas (despues_de) WHERE despues_de IS NOT NULL;
CREATE INDEX IF NOT EXISTS tareas_orden ON tareas (espacio_id, orden_id);

-- Lo que se mandó, tal cual, y quién. «marca»: la misma orden dos veces seguidas (una red mala) no abre dos hilos.
CREATE TABLE IF NOT EXISTS ordenes (
  id TEXT PRIMARY KEY, espacio_id TEXT NOT NULL, quien TEXT NOT NULL, texto TEXT NOT NULL, marca TEXT NOT NULL,
  reparto TEXT NOT NULL DEFAULT '', creado INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ordenes_marca ON ordenes (espacio_id, marca, creado);

-- Lo que se dice: en la sala común (tarea_id vacío) o dentro de un pedido. de: dueno (el panel, o una orden por su mando) · agente · hilo · claude
CREATE TABLE IF NOT EXISTS sala (
  id INTEGER PRIMARY KEY AUTOINCREMENT, espacio_id TEXT NOT NULL, tarea_id TEXT, de TEXT NOT NULL, quien TEXT NOT NULL,
  nombre TEXT NOT NULL, para_agente TEXT, responde_a INTEGER, texto TEXT NOT NULL, visto INTEGER NOT NULL DEFAULT 0, creado INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sala_espacio ON sala (espacio_id, tarea_id, id);
CREATE INDEX IF NOT EXISTS sala_para ON sala (espacio_id, para_agente, id);

-- oficio de una llave sin agente: '' o 'dueno' (todo) · 'mando' (ordena y mira) · 'trabajo' (solo entrega pedidos)
ALTER TABLE llaves ADD COLUMN oficio TEXT NOT NULL DEFAULT '';
ALTER TABLE mensajes ADD COLUMN tarea_id TEXT;
-- Desde aquí «despertadores.agente_id» guarda también clientes (cl_…): cada cliente tiene su tarea programada.

-- Las palabras que llaman a cada agente cuando el reparto se hace sin IA. Son un dato: se cambian en su ficha.
ALTER TABLE agentes ADD COLUMN palabras TEXT NOT NULL DEFAULT '';
UPDATE agentes SET palabras = 'estratega, estrategia, estrategia del mes, plan del mes, planifica el mes' WHERE id = 'ag_estratega';
UPDATE agentes SET palabras = 'redactor, redacta, textos, captions, copys, guion, guiones' WHERE id = 'ag_redactor';
UPDATE agentes SET palabras = 'diseñador, diseña, diseño, diseños, carrusel, carruseles, post, posts, historia, historias, arte, artes' WHERE id = 'ag_disenador';
UPDATE agentes SET palabras = 'video, videos, reel, reels' WHERE id = 'ag_video';
UPDATE agentes SET palabras = 'revisor, revisión de calidad, revisa la calidad, control de calidad' WHERE id = 'ag_calidad';
UPDATE agentes SET palabras = 'programa lo aprobado, cola de publicación, programación, qué falló' WHERE id = 'ag_programacion';
UPDATE agentes SET palabras = 'anuncio, anuncios, campaña, campañas, pauta' WHERE id = 'ag_anuncios';
UPDATE agentes SET palabras = 'métricas, resultados, informe, informes, estadísticas' WHERE id = 'ag_metricas';
UPDATE agentes SET palabras = 'cerebro, lenguaje del cliente' WHERE id = 'ag_cerebro';
UPDATE agentes SET palabras = 'explorador, competencia, tendencias, prospectos, lo mejor del rubro' WHERE id = 'ag_explorador';
UPDATE agentes SET palabras = 'existencias, inventario, agotado, agotados, lo más vendido' WHERE id = 'ag_tienda';

INSERT OR IGNORE INTO agentes (id, espacio_id, grupo_id, nombre, puesto, hace, motor, requiere, alcance_islas, herramientas, color, lider, activo, orden)
  VALUES ('ag_repartidor', 'agencia', 'gr_direccion', 'REPARTIDOR', 'Reparte las órdenes', 'Recibe una orden por MCP, por API o por el panel, decide qué cliente y qué función tocan y abre los hilos. Si el pedido es de un cliente y no de una sola función, va a la tarea programada de ese cliente.', 'visita', '', '[]', '', '#F5B041', 0, 1, 5);
INSERT OR IGNORE INTO reglas_despertar (espacio_id, clave, titulo, despierta, solo_si_urge, orden) VALUES ('agencia', 'mando', 'Llega una orden al mando (tu Claude, Duet, la API o el panel)', 1, 0, 12);
INSERT OR IGNORE INTO reglas_despertar (espacio_id, clave, titulo, despierta, solo_si_urge, orden) VALUES ('agencia', 'rutina', 'Llega la hora de una tarea programada de la oficina', 1, 0, 14);
