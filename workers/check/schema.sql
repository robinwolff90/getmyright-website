CREATE TABLE IF NOT EXISTS anfragen (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  erstellt      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  deutschland   TEXT    NOT NULL CHECK (deutschland IN ('ja','nein')),
  verlust       TEXT    NOT NULL CHECK (verlust IN ('unter-1000','1000-5000','5000-20000','ueber-20000')),
  oasis         TEXT    NOT NULL CHECK (oasis IN ('ja','nein','unbekannt')),
  finanzen      TEXT    NOT NULL CHECK (finanzen IN ('grundsicherung','wenig','regelmaessig')),
  vorname       TEXT    NOT NULL,
  email         TEXT    NOT NULL,
  telefon       TEXT,
  einwilligung  TEXT    NOT NULL,
  status        TEXT    NOT NULL DEFAULT 'neu'
);
CREATE INDEX IF NOT EXISTS anfragen_erstellt ON anfragen(erstellt);
