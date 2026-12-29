CREATE TABLE IF NOT EXISTS aprobaciones (
  id TEXT PRIMARY KEY, espacio_id TEXT NOT NULL, tarea_id TEXT NOT NULL, agente_id TEXT NOT NULL, titulo TEXT NOT NULL,
  borrador TEXT NOT NULL, riesgo TEXT NOT NULL DEFAULT 'bajo', estado TEXT NOT NULL DEFAULT 'pendiente',
  nota TEXT NOT NULL DEFAULT '', creada INTEGER NOT NULL, decidida INTEGER);
CREATE INDEX IF NOT EXISTS aprobaciones_estado ON aprobaciones (espacio_id, estado, creada);
CREATE INDEX IF NOT EXISTS aprobaciones_tarea ON aprobaciones (tarea_id);

-- Con qué se despierta la sesión de cada agente: la dirección de disparo y su llave, cifrada.
CREATE TABLE IF NOT EXISTS despertadores (
  agente_id TEXT PRIMARY KEY, espacio_id TEXT NOT NULL, url TEXT NOT NULL, token_cifrado TEXT NOT NULL,
  apartado INTEGER NOT NULL DEFAULT 0, ultimo INTEGER, ultimo_estado TEXT NOT NULL DEFAULT '', creado INTEGER NOT NULL);

-- Cada situación que puede despertar, con su interruptor. Es un dato, no un «if» escondido.
CREATE TABLE IF NOT EXISTS reglas_despertar (
  espacio_id TEXT NOT NULL, clave TEXT NOT NULL, titulo TEXT NOT NULL, despierta INTEGER NOT NULL,
  solo_si_urge INTEGER NOT NULL DEFAULT 0, orden INTEGER NOT NULL DEFAULT 100, PRIMARY KEY (espacio_id, clave));

CREATE TABLE IF NOT EXISTS despertares (
  id INTEGER PRIMARY KEY AUTOINCREMENT, espacio_id TEXT NOT NULL, agente_id TEXT NOT NULL, motivo TEXT NOT NULL,
  cuando INTEGER NOT NULL, resultado TEXT NOT NULL, detalle TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS despertares_agente ON despertares (espacio_id, agente_id, id);
