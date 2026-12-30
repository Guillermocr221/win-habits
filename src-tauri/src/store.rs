//! Hábitos, registros diarios y temporizador.

#[cfg(test)]
use std::collections::HashSet;

use chrono::{NaiveDate, TimeZone};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqliteConnection, SqlitePool};
use tauri::async_runtime::Mutex;
use tauri_plugin_sql::{Migration, MigrationKind};

use crate::{
    days::{local_day, split_by_day},
    habits::{self, Habit, HabitsChange},
    stats::{self, Stats},
};

pub const DB_URL: &str = "sqlite:habits.db";

/// Cada cuánto se guarda el tiempo de un temporizador en marcha.
pub const FLUSH_MS: u32 = 30_000;
/// Un hueco mayor entre guardados significa que el equipo estuvo suspendido:
/// ese tiempo no cuenta y el temporizador queda en pausa.
const MAX_GAP_MS: i64 = 120_000;

const SCHEMA: &str = include_str!("../migrations/0001_schema.sql");
const PRESETS: &str = include_str!("../migrations/0002_presets.sql");
const UNITS_SETTINGS: &str = include_str!("../migrations/0003_units_settings.sql");
const REMINDERS: &str = include_str!("../migrations/0004_reminders.sql");

pub fn migrations() -> Vec<Migration> {
    let up = |version, description, sql| Migration {
        version,
        description,
        sql,
        kind: MigrationKind::Up,
    };
    vec![
        up(1, "esquema inicial", SCHEMA),
        up(2, "hábitos predefinidos", PRESETS),
        up(3, "unidad por registro y ajustes", UNITS_SETTINGS),
        up(4, "recordatorios", REMINDERS),
    ]
}

#[derive(Clone, Debug, Serialize, FromRow)]
pub struct HabitDay {
    pub id: i64,
    pub name: String,
    pub icon: String,
    pub kind: String,
    pub unit: String,
    pub step: f64,
    pub value: f64,
    pub goal: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct TimerSession {
    pub habit_id: i64,
    pub counted_until: i64,
}

#[derive(Clone, Debug, Serialize)]
pub struct Today {
    /// Crece con cada lectura; la interfaz descarta respuestas atrasadas.
    pub revision: u64,
    pub date: NaiveDate,
    /// Falso hasta que se eligen los hábitos en el primer inicio.
    pub onboarded: bool,
    /// Los recordatorios están silenciados por hoy.
    pub muted: bool,
    pub habits: Vec<HabitDay>,
    pub timer: Option<TimerSession>,
}

/// Registro de un día para el historial, con la meta y la unidad de entonces.
#[derive(Clone, Debug, PartialEq, Serialize, FromRow)]
pub struct Entry {
    pub date: String,
    pub habit: i64,
    pub value: f64,
    pub goal: f64,
    pub unit: String,
}

/// Todo lo que la interfaz puede cambiar.
#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Change {
    /// Suma (`+1`) o resta (`-1`) un incremento de un contador.
    Step {
        habit: i64,
        direction: i8,
    },
    Toggle {
        habit: i64,
    },
    SetAmount {
        habit: i64,
        value: f64,
    },
    StartTimer {
        habit: i64,
    },
    PauseTimer,
    ResetTimer {
        habit: i64,
    },
    #[serde(untagged)]
    Habits(HabitsChange),
}

pub type Result<T> = std::result::Result<T, sqlx::Error>;

pub struct Store<Tz> {
    pool: SqlitePool,
    tz: Tz,
    /// Serializa las operaciones. Contiene la última revisión entregada.
    revision: Mutex<u64>,
}

impl<Tz: TimeZone> Store<Tz> {
    pub fn new(pool: SqlitePool, tz: Tz) -> Self {
        Self {
            pool,
            tz,
            revision: Mutex::new(0),
        }
    }

    pub fn day(&self, now: i64) -> NaiveDate {
        local_day(now, &self.tz)
    }

    /// Al arrancar: si la app se cerró con un temporizador en marcha, conserva
    /// lo guardado hasta entonces y lo deja en pausa.
    pub async fn recover(&self) -> Result<()> {
        let _guard = self.revision.lock().await;
        sqlx::query("DELETE FROM timer_session")
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// Guarda el tiempo transcurrido y devuelve el estado de hoy.
    pub async fn today(&self, now: i64) -> Result<Today> {
        self.run(now, None).await
    }

    pub async fn apply(&self, now: i64, change: Change) -> Result<Today> {
        self.run(now, Some(change)).await
    }

    async fn run(&self, now: i64, change: Option<Change>) -> Result<Today> {
        let mut revision = self.revision.lock().await;
        let date = self.day(now);
        let mut tx = self.pool.begin().await?;

        self.settle_timer(&mut tx, now).await?;
        ensure_entries(&mut tx, &date.to_string()).await?;
        if let Some(change) = change {
            apply_change(&mut tx, &date.to_string(), now, change).await?;
            // El cambio puede haber creado o activado hábitos.
            ensure_entries(&mut tx, &date.to_string()).await?;
        }
        let habits = sqlx::query_as::<_, HabitDay>(
            "SELECT h.id, h.name, h.icon, h.kind, e.unit, h.step, e.value, e.goal
             FROM habits h JOIN entries e ON e.habit_id = h.id AND e.date = ?
             WHERE h.active AND NOT h.archived
             ORDER BY h.position, h.id",
        )
        .bind(date.to_string())
        .fetch_all(&mut *tx)
        .await?;
        let timer = session(&mut tx).await?;
        let onboarded = habits::onboarded(&mut tx).await?;
        let muted = habits::muted(&mut tx, &date.to_string()).await?;
        tx.commit().await?;

        *revision += 1;
        Ok(Today {
            revision: *revision,
            date,
            onboarded,
            muted,
            habits,
            timer,
        })
    }

    /// Todos los hábitos, también los inactivos y archivados.
    pub async fn list_habits(&self) -> Result<Vec<Habit>> {
        habits::list(&self.pool).await
    }

    /// Registros desde una fecha, también los de hábitos inactivos o archivados.
    pub async fn history(&self, from: NaiveDate) -> Result<Vec<Entry>> {
        sqlx::query_as(
            "SELECT date, habit_id AS habit, value, goal, unit
             FROM entries WHERE date >= ? ORDER BY date, habit_id",
        )
        .bind(from.to_string())
        .fetch_all(&self.pool)
        .await
    }

    /// Racha y días cumplidos de un hábito, con el temporizador al momento.
    pub async fn stats(&self, habit: i64, now: i64) -> Result<Stats> {
        let today = self.today(now).await?;
        let days: Vec<(String, bool)> = sqlx::query_as(
            "SELECT date, value >= goal FROM entries WHERE habit_id = ? ORDER BY date",
        )
        .bind(habit)
        .fetch_all(&self.pool)
        .await?;
        let days: Vec<_> = days
            .into_iter()
            .filter_map(|(date, met)| Some((date.parse().ok()?, met)))
            .collect();
        Ok(stats::stats(&days, today.date))
    }

    /// Instante del próximo recordatorio de los hábitos activos.
    pub async fn next_reminder(&self, now: i64) -> Result<Option<i64>> {
        Ok(self
            .list_habits()
            .await?
            .into_iter()
            .filter(|habit| habit.active && !habit.archived)
            .filter_map(|habit| habit.reminder?.0.next_after(now, &self.tz))
            .min())
    }

    /// Hábitos de los que toca avisar: con un recordatorio entre `last` y `now`,
    /// sin la meta cumplida y sin su temporizador en marcha.
    pub async fn due_reminders(&self, last: i64, now: i64) -> Result<Vec<HabitDay>> {
        let today = self.today(now).await?;
        if today.muted {
            return Ok(Vec::new());
        }
        let due: Vec<i64> = self
            .list_habits()
            .await?
            .into_iter()
            .filter(|h| {
                h.reminder
                    .as_ref()
                    .is_some_and(|r| r.is_due(last, now, &self.tz))
            })
            .map(|h| h.id)
            .collect();
        let running = today.timer.map(|timer| timer.habit_id);
        Ok(today
            .habits
            .into_iter()
            .filter(|h| due.contains(&h.id) && h.value < h.goal && Some(h.id) != running)
            .collect())
    }

    /// Suma a los registros el tiempo desde el último guardado, repartido por
    /// días, y mueve la marca hasta `now`.
    async fn settle_timer(&self, conn: &mut SqliteConnection, now: i64) -> Result<()> {
        let Some(timer) = session(conn).await? else {
            return Ok(());
        };
        if now - timer.counted_until > MAX_GAP_MS {
            return stop_timer(conn).await;
        }
        for (date, ms) in split_by_day(timer.counted_until, now, &self.tz) {
            sqlx::query(
                "INSERT INTO entries (habit_id, date, value, goal, unit)
                 SELECT id, ?, ?, goal, unit FROM habits WHERE id = ?
                 ON CONFLICT DO UPDATE SET value = value + excluded.value",
            )
            .bind(date.to_string())
            .bind(ms as f64 / 1000.0)
            .bind(timer.habit_id)
            .execute(&mut *conn)
            .await?;
        }
        // Si el reloj se atrasó, `now` es anterior y se cuenta desde ahí.
        sqlx::query("UPDATE timer_session SET counted_until = ?")
            .bind(now)
            .execute(conn)
            .await?;
        Ok(())
    }

    /// Fechas con registros, para comprobar el cambio de día en los tests.
    #[cfg(test)]
    async fn dates(&self) -> HashSet<String> {
        sqlx::query_scalar("SELECT DISTINCT date FROM entries")
            .fetch_all(&self.pool)
            .await
            .unwrap()
            .into_iter()
            .collect()
    }
}

/// Crea los registros de los hábitos activos. Así el día cuenta en el historial
/// aunque no se complete ninguno.
async fn ensure_entries(conn: &mut SqliteConnection, date: &str) -> Result<()> {
    sqlx::query(
        "INSERT OR IGNORE INTO entries (habit_id, date, goal, unit)
         SELECT id, ?, goal, unit FROM habits WHERE active AND NOT archived",
    )
    .bind(date)
    .execute(conn)
    .await?;
    Ok(())
}

async fn session(conn: &mut SqliteConnection) -> Result<Option<TimerSession>> {
    sqlx::query_as("SELECT habit_id, counted_until FROM timer_session")
        .fetch_optional(conn)
        .await
}

async fn stop_timer(conn: &mut SqliteConnection) -> Result<()> {
    sqlx::query("DELETE FROM timer_session")
        .execute(conn)
        .await?;
    Ok(())
}

pub fn invalid(message: &str) -> sqlx::Error {
    sqlx::Error::Protocol(message.into())
}

async fn apply_change(
    conn: &mut SqliteConnection,
    date: &str,
    now: i64,
    change: Change,
) -> Result<()> {
    match change {
        Change::Habits(change) => habits::apply(conn, date, change).await?,
        Change::Step { habit, direction } => {
            // ROUND evita restos como 0.30000000000000004 con incrementos decimales.
            sqlx::query(
                "UPDATE entries SET value = MAX(0, ROUND(value + ? * h.step, 4))
                 FROM habits h
                 WHERE h.id = habit_id AND h.kind = 'counter' AND habit_id = ? AND date = ?",
            )
            .bind(i64::from(direction.signum()))
            .bind(habit)
            .bind(date)
            .execute(conn)
            .await?;
        }
        Change::Toggle { habit } => {
            sqlx::query(
                "UPDATE entries SET value = CASE WHEN value >= entries.goal THEN 0 ELSE entries.goal END
                 FROM habits h
                 WHERE h.id = habit_id AND h.kind = 'check' AND habit_id = ? AND date = ?",
            )
            .bind(habit)
            .bind(date)
            .execute(conn)
            .await?;
        }
        Change::SetAmount { habit, value } => {
            if !value.is_finite() || value < 0.0 {
                return Err(invalid("cantidad no válida"));
            }
            sqlx::query(
                "UPDATE entries SET value = ? FROM habits h
                 WHERE h.id = habit_id AND h.kind = 'amount' AND habit_id = ? AND date = ?",
            )
            .bind(value)
            .bind(habit)
            .bind(date)
            .execute(conn)
            .await?;
        }
        Change::StartTimer { habit } => {
            // La fila es única: iniciar uno detiene el que estuviera corriendo.
            sqlx::query(
                "INSERT OR REPLACE INTO timer_session (id, habit_id, counted_until)
                 SELECT 1, id, ? FROM habits WHERE id = ? AND kind = 'timer'",
            )
            .bind(now)
            .bind(habit)
            .execute(conn)
            .await?;
        }
        Change::PauseTimer => stop_timer(conn).await?,
        Change::ResetTimer { habit } => {
            sqlx::query("DELETE FROM timer_session WHERE habit_id = ?")
                .bind(habit)
                .execute(&mut *conn)
                .await?;
            sqlx::query(
                "UPDATE entries SET value = 0 FROM habits h
                 WHERE h.id = habit_id AND h.kind = 'timer' AND habit_id = ? AND date = ?",
            )
            .bind(habit)
            .bind(date)
            .execute(conn)
            .await?;
        }
    }
    Ok(())
}

#[cfg(test)]
pub mod testing {
    use chrono_tz::{America::Lima, Tz};
    use sqlx::sqlite::SqlitePoolOptions;

    use super::*;

    pub async fn store() -> Store<Tz> {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        for migration in migrations() {
            sqlx::raw_sql(migration.sql).execute(&pool).await.unwrap();
        }
        Store::new(pool, Lima)
    }

    /// Instante de diciembre de 2026 en Lima.
    pub fn at(d: u32, h: u32, m: u32, s: u32) -> i64 {
        Lima.with_ymd_and_hms(2026, 12, d, h, m, s)
            .unwrap()
            .timestamp_millis()
    }

    impl Today {
        pub fn habit(&self, id: i64) -> Option<&HabitDay> {
            self.habits.iter().find(|h| h.id == id)
        }

        pub fn value(&self, id: i64) -> f64 {
            self.habit(id).unwrap().value
        }
    }
}

#[cfg(test)]
mod tests {
    use chrono_tz::Tz;

    use super::{
        testing::{at, store},
        *,
    };

    const WATER: i64 = 1;
    const WALK: i64 = 2;
    const READ: i64 = 3;
    const STRETCH: i64 = 4;
    const SLEEP: i64 = 7;

    /// Avanza el reloj guardando cada 30 s, como la app en marcha.
    async fn run_until(store: &Store<Tz>, from: i64, to: i64) -> Today {
        let mut now = from;
        while now < to {
            now = (now + i64::from(FLUSH_MS)).min(to);
            store.today(now).await.unwrap();
        }
        store.today(to).await.unwrap()
    }

    #[tokio::test]
    async fn new_day_starts_at_zero_and_keeps_history() {
        let store = store().await;
        let now = at(24, 23, 59, 59);
        let step = || Change::Step {
            habit: WATER,
            direction: 1,
        };
        store.apply(now, step()).await.unwrap();
        assert_eq!(store.apply(now, step()).await.unwrap().value(WATER), 2.0);

        let next = store.today(at(25, 0, 0, 0)).await.unwrap();
        assert_eq!(next.date.to_string(), "2026-12-25");
        assert_eq!(next.value(WATER), 0.0);
        assert_eq!(store.dates().await.len(), 2);
        assert_eq!(store.today(now).await.unwrap().value(WATER), 2.0);
    }

    #[tokio::test]
    async fn changing_the_goal_does_not_alter_past_days() {
        let store = store().await;
        store.today(at(24, 10, 0, 0)).await.unwrap();
        sqlx::query("UPDATE habits SET goal = 10 WHERE id = 1")
            .execute(&store.pool)
            .await
            .unwrap();
        let goal = |today: Today| today.habits[0].goal;
        assert_eq!(goal(store.today(at(25, 10, 0, 0)).await.unwrap()), 10.0);
        assert_eq!(goal(store.today(at(24, 11, 0, 0)).await.unwrap()), 8.0);
    }

    #[tokio::test]
    async fn counter_can_pass_goal_but_not_go_below_zero() {
        let store = store().await;
        let now = at(24, 10, 0, 0);
        let step = |direction| Change::Step {
            habit: WATER,
            direction,
        };
        assert_eq!(store.apply(now, step(-1)).await.unwrap().value(WATER), 0.0);
        for _ in 0..9 {
            store.apply(now, step(1)).await.unwrap();
        }
        assert_eq!(store.today(now).await.unwrap().value(WATER), 9.0);
    }

    #[tokio::test]
    async fn amount_replaces_total_and_check_toggles() {
        let store = store().await;
        let now = at(24, 10, 0, 0);
        let set = |value| Change::SetAmount { habit: WALK, value };
        store.apply(now, set(3000.0)).await.unwrap();
        assert_eq!(
            store.apply(now, set(6500.0)).await.unwrap().value(WALK),
            6500.0
        );
        assert!(store.apply(now, set(-1.0)).await.is_err());
        assert!(store.apply(now, set(f64::NAN)).await.is_err());

        let toggle = || Change::Toggle { habit: SLEEP };
        assert_eq!(store.apply(now, toggle()).await.unwrap().value(SLEEP), 1.0);
        assert_eq!(store.apply(now, toggle()).await.unwrap().value(SLEEP), 0.0);
    }

    #[tokio::test]
    async fn changes_only_apply_to_their_kind() {
        let store = store().await;
        let now = at(24, 10, 0, 0);
        store
            .apply(
                now,
                Change::Step {
                    habit: WALK,
                    direction: 1,
                },
            )
            .await
            .unwrap();
        store
            .apply(
                now,
                Change::SetAmount {
                    habit: READ,
                    value: 5.0,
                },
            )
            .await
            .unwrap();
        let today = store
            .apply(now, Change::StartTimer { habit: WATER })
            .await
            .unwrap();
        assert!(today.habits.iter().all(|h| h.value == 0.0));
        assert_eq!(today.timer, None);
    }

    #[tokio::test]
    async fn timer_counts_by_timestamps_and_pauses() {
        let store = store().await;
        let t = at(24, 10, 0, 0);
        store
            .apply(t, Change::StartTimer { habit: READ })
            .await
            .unwrap();
        // Guardados irregulares: el total depende solo de las marcas de tiempo.
        for ms in [1_234, 1_300, 47_001, 90_000] {
            store.today(t + ms).await.unwrap();
        }
        let paused = store.apply(t + 95_500, Change::PauseTimer).await.unwrap();
        assert!((paused.value(READ) - 95.5).abs() < 1e-6);
        assert_eq!(paused.timer, None);
        let later = store.today(t + 600_000).await.unwrap();
        assert!((later.value(READ) - 95.5).abs() < 1e-6);
    }

    #[tokio::test]
    async fn only_one_timer_runs() {
        let store = store().await;
        let t = at(24, 10, 0, 0);
        store
            .apply(t, Change::StartTimer { habit: READ })
            .await
            .unwrap();
        store
            .apply(t + 10_000, Change::StartTimer { habit: STRETCH })
            .await
            .unwrap();
        let today = store.today(t + 25_000).await.unwrap();
        assert_eq!(today.timer.as_ref().unwrap().habit_id, STRETCH);
        assert_eq!((today.value(READ), today.value(STRETCH)), (10.0, 15.0));
    }

    #[tokio::test]
    async fn timer_is_split_across_midnight() {
        let store = store().await;
        let (from, to) = (at(24, 23, 50, 0), at(25, 0, 5, 0));
        store
            .apply(from, Change::StartTimer { habit: READ })
            .await
            .unwrap();
        let today = run_until(&store, from, to).await;
        assert!((today.value(READ) - 300.0).abs() < 1e-6);
        assert!(today.timer.is_some());
        store.apply(to, Change::PauseTimer).await.unwrap();
        let yesterday = store.today(at(24, 23, 59, 59)).await.unwrap();
        assert!((yesterday.value(READ) - 600.0).abs() < 1e-6);
    }

    #[tokio::test]
    async fn closing_keeps_saved_time_and_leaves_timer_paused() {
        let store = store().await;
        let t = at(24, 10, 0, 0);
        store
            .apply(t, Change::StartTimer { habit: READ })
            .await
            .unwrap();
        store.today(t + 60_000).await.unwrap();
        // Cierre forzado y nuevo arranque 10 s después.
        store.recover().await.unwrap();
        let today = store.today(t + 70_000).await.unwrap();
        assert_eq!(today.value(READ), 60.0);
        assert_eq!(today.timer, None);
    }

    #[tokio::test]
    async fn suspended_time_does_not_count() {
        let store = store().await;
        let t = at(24, 22, 0, 0);
        store
            .apply(t, Change::StartTimer { habit: READ })
            .await
            .unwrap();
        store.today(t + 30_000).await.unwrap();
        let morning = store.today(at(25, 7, 0, 0)).await.unwrap();
        assert_eq!((morning.value(READ), morning.timer.clone()), (0.0, None));
        assert_eq!(store.today(t + 40_000).await.unwrap().value(READ), 30.0);
    }

    #[tokio::test]
    async fn clock_moved_back_never_subtracts() {
        let store = store().await;
        let t = at(24, 10, 0, 0);
        store
            .apply(t, Change::StartTimer { habit: READ })
            .await
            .unwrap();
        store.today(t + 20_000).await.unwrap();
        store.today(t - 3_600_000).await.unwrap();
        let today = store.today(t - 3_590_000).await.unwrap();
        assert_eq!(today.value(READ), 30.0);
    }

    #[tokio::test]
    async fn reset_clears_today_and_stops() {
        let store = store().await;
        let t = at(24, 10, 0, 0);
        store
            .apply(t, Change::StartTimer { habit: READ })
            .await
            .unwrap();
        let today = store
            .apply(t + 50_000, Change::ResetTimer { habit: READ })
            .await
            .unwrap();
        assert_eq!((today.value(READ), today.timer.clone()), (0.0, None));
    }

    #[tokio::test]
    async fn stats_follow_the_goal_of_each_day() {
        let store = store().await;
        for day in [20, 21] {
            store
                .apply(at(day, 9, 0, 0), Change::Toggle { habit: SLEEP })
                .await
                .unwrap();
        }
        let stats = store.stats(SLEEP, at(22, 9, 0, 0)).await.unwrap();
        assert_eq!((stats.streak, stats.best), (2, 2));
        assert_eq!((stats.week.met, stats.week.days), (2, 3));
    }

    #[tokio::test]
    async fn stats_count_the_running_timer() {
        let store = store().await;
        let start = at(20, 9, 0, 0);
        store
            .apply(start, Change::StartTimer { habit: STRETCH })
            .await
            .unwrap();
        run_until(&store, start, start + 590_000).await;
        assert_eq!(
            store.stats(STRETCH, start + 599_000).await.unwrap().streak,
            0
        );
        assert_eq!(
            store.stats(STRETCH, start + 600_000).await.unwrap().streak,
            1
        );
    }
}
