-- La unidad se guarda en cada registro, como la meta, para que cambiarla no
-- altere el historial.
ALTER TABLE entries ADD COLUMN unit TEXT NOT NULL DEFAULT '';
UPDATE entries SET unit = (SELECT unit FROM habits WHERE id = habit_id);

CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
) WITHOUT ROWID;
