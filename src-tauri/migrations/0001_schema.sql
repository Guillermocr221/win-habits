-- Los temporizadores guardan valor y meta en segundos.
CREATE TABLE habits (
    id       INTEGER PRIMARY KEY,
    name     TEXT    NOT NULL,
    icon     TEXT    NOT NULL,
    kind     TEXT    NOT NULL CHECK (kind IN ('counter', 'timer', 'check', 'amount')),
    unit     TEXT    NOT NULL DEFAULT '',
    goal     REAL    NOT NULL CHECK (goal > 0),
    step     REAL    NOT NULL DEFAULT 1 CHECK (step > 0),
    active   INTEGER NOT NULL DEFAULT 1,
    archived INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL
);

-- Un registro por hábito y día (fecha local), con la meta vigente ese día.
CREATE TABLE entries (
    habit_id INTEGER NOT NULL REFERENCES habits (id),
    date     TEXT    NOT NULL,
    value    REAL    NOT NULL DEFAULT 0,
    goal     REAL    NOT NULL,
    PRIMARY KEY (habit_id, date)
) WITHOUT ROWID;

CREATE INDEX entries_by_date ON entries (date);

-- Existe una fila solo mientras corre un temporizador. El tiempo hasta
-- counted_until (ms UTC) ya está sumado en entries.
CREATE TABLE timer_session (
    id            INTEGER PRIMARY KEY CHECK (id = 1),
    habit_id      INTEGER NOT NULL REFERENCES habits (id),
    counted_until INTEGER NOT NULL
);
