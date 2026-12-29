-- Islas, clientes, grupos y agentes. Todo cuelga de un espacio (hoy, la agencia).
CREATE TABLE IF NOT EXISTS espacios (id TEXT PRIMARY KEY, nombre TEXT NOT NULL, creado INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS islas (
  id TEXT PRIMARY KEY, espacio_id TEXT NOT NULL, nombre TEXT NOT NULL, descripcion TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#3B9BFF', orden INTEGER NOT NULL DEFAULT 100, visible INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1, actualizado INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS islas_espacio ON islas (espacio_id, orden);

CREATE TABLE IF NOT EXISTS clientes (
  id TEXT PRIMARY KEY, espacio_id TEXT NOT NULL, isla_id TEXT, nombre TEXT NOT NULL, rubro TEXT NOT NULL DEFAULT '',
  calendario_ref TEXT NOT NULL DEFAULT '', paga_publicidad INTEGER NOT NULL DEFAULT 0, tiene_tienda INTEGER NOT NULL DEFAULT 0,
  activo INTEGER NOT NULL DEFAULT 1, orden INTEGER NOT NULL DEFAULT 100, visible INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1, actualizado INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS clientes_espacio ON clientes (espacio_id, isla_id, orden);

CREATE TABLE IF NOT EXISTS grupos (
  id TEXT PRIMARY KEY, espacio_id TEXT NOT NULL, nombre TEXT NOT NULL, descripcion TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#3B9BFF', activo INTEGER NOT NULL DEFAULT 1, orden INTEGER NOT NULL DEFAULT 100,
  visible INTEGER NOT NULL DEFAULT 1, version INTEGER NOT NULL DEFAULT 1, actualizado INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS grupos_espacio ON grupos (espacio_id, orden);

CREATE TABLE IF NOT EXISTS agentes (
  id TEXT PRIMARY KEY, espacio_id TEXT NOT NULL, grupo_id TEXT NOT NULL, nombre TEXT NOT NULL, puesto TEXT NOT NULL DEFAULT '',
  hace TEXT NOT NULL DEFAULT '', instrucciones TEXT NOT NULL DEFAULT '', motor TEXT NOT NULL DEFAULT 'visita',
  requiere TEXT NOT NULL DEFAULT '', alcance_islas TEXT NOT NULL DEFAULT '[]', herramientas TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#3B9BFF', lider INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1,
  orden INTEGER NOT NULL DEFAULT 100, visible INTEGER NOT NULL DEFAULT 1, ultima_visita INTEGER,
  version INTEGER NOT NULL DEFAULT 1, actualizado INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS agentes_espacio ON agentes (espacio_id, grupo_id, orden);

CREATE TABLE IF NOT EXISTS bitacora (
  id INTEGER PRIMARY KEY AUTOINCREMENT, espacio_id TEXT NOT NULL, cuando INTEGER NOT NULL, quien TEXT NOT NULL,
  tipo TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', texto TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS bitacora_espacio ON bitacora (espacio_id, id);
CREATE INDEX IF NOT EXISTS bitacora_ref ON bitacora (espacio_id, ref, id);

CREATE TABLE IF NOT EXISTS ajustes (
  espacio_id TEXT NOT NULL, clave TEXT NOT NULL, valor TEXT NOT NULL, PRIMARY KEY (espacio_id, clave));
