-- Cada agente trabaja de dos formas: chatea con una IA de pago por API (se elige aquí) y hace sus tareas con la
-- suscripción de Claude (tareas programadas). Vacío = lo general de Ajustes → API y tokens.
ALTER TABLE agentes ADD COLUMN chat_proveedor TEXT NOT NULL DEFAULT '';
ALTER TABLE agentes ADD COLUMN chat_modelo TEXT NOT NULL DEFAULT '';
ALTER TABLE agentes ADD COLUMN chat_esfuerzo TEXT NOT NULL DEFAULT '';
-- modo: 'momento' (cada tarea abre su hilo ya) · 'ronda' (la tarea espera a que su ronda la tome, en su misma sesión)
ALTER TABLE agentes ADD COLUMN modo TEXT NOT NULL DEFAULT 'momento';
ALTER TABLE agentes ADD COLUMN ronda_texto TEXT NOT NULL DEFAULT '';
ALTER TABLE agentes ADD COLUMN jefe_id TEXT;
UPDATE agentes SET motor = 'visita' WHERE motor <> 'visita';
UPDATE rutinas SET motor = '' WHERE motor <> '';
UPDATE tareas SET motor = '' WHERE motor <> '';

-- La jerarquía de arranque: reparte → supervisa → jefe de cada grupo → su equipo.
UPDATE agentes SET jefe_id = 'ag_repartidor' WHERE id = 'ag_supervisor';
UPDATE agentes SET jefe_id = 'ag_supervisor' WHERE id IN ('ag_estratega', 'ag_anuncios', 'ag_cerebro', 'ag_tienda');
UPDATE agentes SET jefe_id = 'ag_estratega' WHERE id IN ('ag_redactor', 'ag_disenador', 'ag_video', 'ag_calidad', 'ag_programacion');
UPDATE agentes SET jefe_id = 'ag_anuncios' WHERE id = 'ag_metricas';
UPDATE agentes SET jefe_id = 'ag_cerebro' WHERE id = 'ag_explorador';
UPDATE agentes SET palabras = 'supervisor, parte del día, cómo va la oficina, estado de la oficina' WHERE id = 'ag_supervisor' AND palabras = '';

-- Los cuatro que van por rondas, con lo que hacen en cada una.
UPDATE agentes SET modo = 'ronda', ronda_texto = 'Revisa cada cliente que atiendes: qué mes sigue, qué estrategia tiene guardada y qué resultados dejó lo último. Propón la estrategia o los cambios que hagan falta y déjalos como propuesta. Entrega una lista corta por cliente.' WHERE id = 'ag_estratega';
UPDATE agentes SET modo = 'ronda', ronda_texto = 'Mira los resultados de redes y de anuncios de cada cliente desde tu última ronda: qué subió, qué bajó y qué conviene repetir. Lo que enseñe algo estable de una marca, proponlo como nota de su cerebro. Entrega un informe corto por cliente.' WHERE id = 'ag_metricas';
UPDATE agentes SET modo = 'ronda', ronda_texto = 'Mira la oficina con ver_oficina y ver_tareas: qué se hizo desde tu última ronda, qué espera el sí del dueño, qué falló y qué lleva días quieto. Entrega un parte corto, lo urgente primero.' WHERE id = 'ag_supervisor';
UPDATE agentes SET modo = 'ronda', ronda_texto = 'Busca lo que mejor funciona ahora en el rubro y en la competencia de cada cliente. Guarda las mejores ideas en su banco de ideas y propón como nota del cerebro lo que sirva para siempre. Entrega dos o tres hallazgos por cliente.' WHERE id = 'ag_explorador';

-- La llave de cada proveedor de IA, cifrada. Nunca sale: ni por la API ni por MCP. El secreto del Worker también vale.
CREATE TABLE IF NOT EXISTS llaves_ia (
  espacio_id TEXT NOT NULL, proveedor TEXT NOT NULL, cifrada TEXT NOT NULL, creado INTEGER NOT NULL,
  PRIMARY KEY (espacio_id, proveedor));

-- Quién delegó la tarea (el jefe a quien se le pidió), y a qué orden pertenece cada mensaje del chat.
ALTER TABLE tareas ADD COLUMN delego_id TEXT;
ALTER TABLE mensajes ADD COLUMN orden_id TEXT;

-- Las automatizaciones empiezan vacías: se van las 18 de fábrica que nadie tocó (en pausa, sin correr nunca).
DELETE FROM rutinas WHERE pausada = 1 AND version = 1 AND ultima IS NULL AND id IN (
  'ru_parte', 'ru_estrategia', 'ru_programar',
  'ru_textos_dcasa', 'ru_piezas_dcasa', 'ru_calidad_dcasa', 'ru_textos_57dmc', 'ru_piezas_57dmc', 'ru_calidad_57dmc',
  'ru_textos_baby', 'ru_piezas_baby', 'ru_calidad_baby', 'ru_textos_otros', 'ru_piezas_otros', 'ru_calidad_otros',
  'ru_textos_rofer', 'ru_piezas_rofer', 'ru_calidad_rofer');
UPDATE reglas_despertar SET titulo = 'Llega la hora de una automatización de la oficina' WHERE clave = 'rutina';
UPDATE reglas_despertar SET titulo = 'Mandas una tarea desde el chat de un agente' WHERE clave = 'chat';
