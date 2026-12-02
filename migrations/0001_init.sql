-- Esquema del data room. Fechas en ISO 8601 UTC (texto), comparables como cadena.

CREATE TABLE operations (
  id TEXT PRIMARY KEY,            -- slug, p. ej. lanbu-seed
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Un documento existe una sola vez por operación; su fichero vive en Workers KV bajo la clave "{operation_id}/{id}".
-- Sustituir un documento sobrescribe ese mismo objeto: no hay versiones.
CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL REFERENCES operations(id),
  folder TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX documents_op ON documents(operation_id, folder, title);

CREATE TABLE investors (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  firm TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

-- Acceso por operación: el inversor ve todo lo que haya en ella, también lo que se suba después.
CREATE TABLE grants (
  investor_id TEXT NOT NULL REFERENCES investors(id),
  operation_id TEXT NOT NULL REFERENCES operations(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (investor_id, operation_id)
);
CREATE INDEX grants_op ON grants(operation_id);

CREATE TABLE login_tokens (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE INDEX login_tokens_email ON login_tokens(email, created_at);

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX sessions_email ON sessions(email);

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  email TEXT,
  operation_id TEXT,
  document_id TEXT,
  action TEXT NOT NULL,           -- login_request, login, view, download, watermark_error, ...
  detail TEXT,
  ip TEXT,
  country TEXT
);
CREATE INDEX events_op ON events(operation_id, at);
CREATE INDEX events_email ON events(email, at);
