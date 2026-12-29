-- Lo que gasta la IA por API, para el tope diario.
CREATE TABLE IF NOT EXISTS consumo (
  id INTEGER PRIMARY KEY AUTOINCREMENT, espacio_id TEXT NOT NULL, cuando INTEGER NOT NULL, agente_id TEXT,
  tarea_id TEXT, modelo TEXT NOT NULL, entrada INTEGER NOT NULL, salida INTEGER NOT NULL, usd REAL NOT NULL);
CREATE INDEX IF NOT EXISTS consumo_cuando ON consumo (espacio_id, cuando);
