-- El chat con cada agente. Cada mensaje tuyo guarda qué pasó con su disparo y el enlace del hilo que se abrió.
-- «envio» es la marca que pone la pantalla: el mismo envío dos veces (doble toque, red mala) no dispara dos hilos.
CREATE TABLE IF NOT EXISTS mensajes (
  n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, espacio_id TEXT NOT NULL, agente_id TEXT NOT NULL,
  cliente_id TEXT, cliente_nombre TEXT NOT NULL DEFAULT '', envio TEXT, de TEXT NOT NULL, texto TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT '', detalle TEXT NOT NULL DEFAULT '', enlace TEXT NOT NULL DEFAULT '', creado INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS mensajes_envio ON mensajes (espacio_id, envio) WHERE envio IS NOT NULL;
CREATE INDEX IF NOT EXISTS mensajes_agente ON mensajes (espacio_id, agente_id, n);

INSERT OR IGNORE INTO reglas_despertar (espacio_id, clave, titulo, despierta, solo_si_urge, orden) VALUES ('agencia', 'chat', 'Le escribes a un agente en su chat (abre un hilo por mensaje)', 1, 0, 15);
