-- Tareas programadas (rutinas) y tareas.
CREATE TABLE IF NOT EXISTS rutinas (
  id TEXT PRIMARY KEY, espacio_id TEXT NOT NULL, agente_id TEXT NOT NULL, cliente_id TEXT, titulo TEXT NOT NULL,
  texto TEXT NOT NULL, cuando TEXT NOT NULL, motor TEXT NOT NULL DEFAULT '', prioridad TEXT NOT NULL DEFAULT 'media',
  necesita_ok INTEGER NOT NULL DEFAULT 1, pausada INTEGER NOT NULL DEFAULT 0, proxima INTEGER, ultima INTEGER,
  version INTEGER NOT NULL DEFAULT 1, actualizado INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS rutinas_proxima ON rutinas (pausada, proxima);
CREATE INDEX IF NOT EXISTS rutinas_agente ON rutinas (espacio_id, agente_id);

CREATE TABLE IF NOT EXISTS tareas (
  id TEXT PRIMARY KEY, espacio_id TEXT NOT NULL, agente_id TEXT NOT NULL, cliente_id TEXT, rutina_id TEXT,
  titulo TEXT NOT NULL, texto TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT 'cola',
  prioridad TEXT NOT NULL DEFAULT 'media', motor TEXT NOT NULL DEFAULT '', necesita_ok INTEGER NOT NULL DEFAULT 1,
  aprobada INTEGER NOT NULL DEFAULT 0, nota_dueno TEXT NOT NULL DEFAULT '', para INTEGER, limite INTEGER,
  resultado TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '', reserva_huella TEXT, reserva_hasta INTEGER,
  por TEXT NOT NULL DEFAULT 'dueno', creada INTEGER NOT NULL, empezada INTEGER, terminada INTEGER,
  version INTEGER NOT NULL DEFAULT 1, actualizado INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS tareas_agente ON tareas (espacio_id, agente_id, estado);
CREATE INDEX IF NOT EXISTS tareas_estado ON tareas (estado, para);
CREATE INDEX IF NOT EXISTS tareas_creada ON tareas (espacio_id, creada);
