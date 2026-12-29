-- Llaves con que un Claude entra por MCP. agente_id vacío = la llave del dueño (maneja la oficina).
CREATE TABLE IF NOT EXISTS llaves (
  id TEXT PRIMARY KEY, espacio_id TEXT NOT NULL, agente_id TEXT, nombre TEXT NOT NULL, huella TEXT NOT NULL UNIQUE,
  pista TEXT NOT NULL, creada INTEGER NOT NULL, vence INTEGER NOT NULL, revocada INTEGER NOT NULL DEFAULT 0, ultimo_uso INTEGER);
CREATE INDEX IF NOT EXISTS llaves_espacio ON llaves (espacio_id, agente_id);
