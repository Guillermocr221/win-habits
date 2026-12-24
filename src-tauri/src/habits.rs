//! Lista de hábitos: crear, editar, activar, ordenar y archivar.

use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqliteConnection, SqlitePool};

use crate::store::{Result, invalid};

const MAX_NAME: usize = 40;
const MAX_UNIT: usize = 16;

#[derive(Clone, Debug, Serialize, FromRow)]
pub struct Habit {
    pub id: i64,
    pub name: String,
    pub icon: String,
    pub kind: String,
    pub unit: String,
    pub goal: f64,
    pub step: f64,
    pub active: bool,
    pub archived: bool,
}

/// Meta y unidad de un hábito.
#[derive(Clone, Debug, Deserialize)]
pub struct Target {
    pub goal: f64,
    pub step: f64,
    pub unit: String,
    /// Por cuánto multiplicar lo registrado hoy al cambiar de unidad, por
    /// ejemplo 0,25 de vasos a litros. Vale 1 si la unidad no cambia.
    pub factor: f64,
}

#[derive(Debug, Deserialize)]
pub struct Choice {
    pub habit: i64,
    pub active: bool,
    pub target: Target,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum HabitsChange {
    Create {
        name: String,
        icon: String,
        kind: String,
        target: Target,
    },
    /// El tipo no se puede cambiar: sus registros dejarían de tener sentido.
    Update {
        habit: i64,
        name: String,
        icon: String,
        target: Target,
    },
    SetActive {
        habit: i64,
        active: bool,
    },
    SetArchived {
        habit: i64,
        archived: bool,
    },
    Reorder {
        habits: Vec<i64>,
    },
    /// Cierra la pantalla del primer inicio.
    Onboard {
        choices: Vec<Choice>,
    },
}

pub async fn list(pool: &SqlitePool) -> Result<Vec<Habit>> {
    sqlx::query_as(
        "SELECT id, name, icon, kind, unit, goal, step, active, archived
         FROM habits ORDER BY position, id",
    )
    .fetch_all(pool)
    .await
}

pub async fn onboarded(conn: &mut SqliteConnection) -> Result<bool> {
    sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM settings WHERE key = 'onboarded')")
        .fetch_one(conn)
        .await
}

pub async fn apply(conn: &mut SqliteConnection, date: &str, change: HabitsChange) -> Result<()> {
    match change {
        HabitsChange::Create {
            name,
            icon,
            kind,
            target,
        } => {
            let target = check(target)?;
            sqlx::query(
                "INSERT INTO habits (name, icon, kind, unit, goal, step, position)
                 SELECT ?, ?, ?, ?, ?, ?, COALESCE(MAX(position), 0) + 1 FROM habits",
            )
            .bind(text(&name, MAX_NAME)?)
            .bind(icon)
            .bind(kind)
            .bind(target.unit)
            .bind(target.goal)
            .bind(target.step)
            .execute(conn)
            .await?;
        }
        HabitsChange::Update {
            habit,
            name,
            icon,
            target,
        } => {
            sqlx::query("UPDATE habits SET name = ?, icon = ? WHERE id = ?")
                .bind(text(&name, MAX_NAME)?)
                .bind(icon)
                .bind(habit)
                .execute(&mut *conn)
                .await?;
            set_target(conn, date, habit, target).await?;
        }
        HabitsChange::SetActive { habit, active } => {
            set_active(conn, date, habit, active).await?;
        }
        HabitsChange::SetArchived { habit, archived } => {
            sqlx::query("UPDATE habits SET archived = ? WHERE id = ?")
                .bind(archived)
                .bind(habit)
                .execute(&mut *conn)
                .await?;
            // Al restaurarlo vuelve activo, que es para lo que se restaura.
            set_active(conn, date, habit, !archived).await?;
        }
        HabitsChange::Reorder { habits } => {
            for (position, habit) in (1_i64..).zip(habits) {
                sqlx::query("UPDATE habits SET position = ? WHERE id = ?")
                    .bind(position)
                    .bind(habit)
                    .execute(&mut *conn)
                    .await?;
            }
        }
        HabitsChange::Onboard { choices } => {
            for choice in choices {
                set_target(conn, date, choice.habit, choice.target).await?;
                set_active(conn, date, choice.habit, choice.active).await?;
            }
            sqlx::query("INSERT OR REPLACE INTO settings (key, value) VALUES ('onboarded', '1')")
                .execute(conn)
                .await?;
        }
    }
    Ok(())
}

/// Cambia la meta y la unidad desde hoy. Los días anteriores no se tocan.
async fn set_target(
    conn: &mut SqliteConnection,
    date: &str,
    habit: i64,
    target: Target,
) -> Result<()> {
    let target = check(target)?;
    sqlx::query("UPDATE habits SET goal = ?, step = ?, unit = ? WHERE id = ?")
        .bind(target.goal)
        .bind(target.step)
        .bind(&target.unit)
        .bind(habit)
        .execute(&mut *conn)
        .await?;
    // Sin cambio de unidad el valor se deja intacto, sin redondear.
    sqlx::query(
        "UPDATE entries SET goal = ?1, unit = ?2,
                value = CASE WHEN ?3 = 1.0 THEN value ELSE ROUND(value * ?3, 4) END
         WHERE habit_id = ?4 AND date = ?5",
    )
    .bind(target.goal)
    .bind(&target.unit)
    .bind(target.factor)
    .bind(habit)
    .bind(date)
    .execute(conn)
    .await?;
    Ok(())
}

async fn set_active(
    conn: &mut SqliteConnection,
    date: &str,
    habit: i64,
    active: bool,
) -> Result<()> {
    sqlx::query("UPDATE habits SET active = ? WHERE id = ?")
        .bind(active)
        .bind(habit)
        .execute(&mut *conn)
        .await?;
    if !active {
        sqlx::query("DELETE FROM timer_session WHERE habit_id = ?")
            .bind(habit)
            .execute(&mut *conn)
            .await?;
        // Sin avance, hoy deja de contar como meta pendiente.
        sqlx::query("DELETE FROM entries WHERE habit_id = ? AND date = ? AND value = 0")
            .bind(habit)
            .bind(date)
            .execute(conn)
            .await?;
    }
    Ok(())
}

fn text(value: &str, max: usize) -> Result<String> {
    let value = value.trim();
    if value.is_empty() || value.chars().count() > max {
        return Err(invalid("texto vacío o demasiado largo"));
    }
    Ok(value.to_owned())
}

fn check(target: Target) -> Result<Target> {
    let positive = |n: f64| n.is_finite() && n > 0.0;
    let unit = target.unit.trim().to_owned();
    if !positive(target.goal)
        || !positive(target.step)
        || !positive(target.factor)
        || unit.chars().count() > MAX_UNIT
    {
        return Err(invalid("meta o unidad no válida"));
    }
    Ok(Target { unit, ..target })
}

#[cfg(test)]
mod tests {
    use chrono_tz::Tz;

    use super::*;
    use crate::store::{
        Change, Store, Today,
        testing::{at, store},
    };

    const WATER: i64 = 1;
    const READ: i64 = 3;

    fn target(goal: f64, step: f64, unit: &str, factor: f64) -> Target {
        Target {
            goal,
            step,
            unit: unit.into(),
            factor,
        }
    }

    async fn apply(store: &Store<Tz>, now: i64, change: HabitsChange) -> Today {
        store.apply(now, Change::Habits(change)).await.unwrap()
    }

    async fn drink(store: &Store<Tz>, now: i64, glasses: usize) {
        for _ in 0..glasses {
            let step = Change::Step {
                habit: WATER,
                direction: 1,
            };
            store.apply(now, step).await.unwrap();
        }
    }

    fn water_in(target: Target) -> HabitsChange {
        HabitsChange::Update {
            habit: WATER,
            name: "Beber agua".into(),
            icon: "glass-water".into(),
            target,
        }
    }

    #[test]
    fn reads_changes_from_the_interface() {
        let parse = |json| serde_json::from_str::<Change>(json).unwrap();
        assert!(matches!(
            parse(r#"{"type":"step","habit":1,"direction":-1}"#),
            Change::Step {
                habit: 1,
                direction: -1
            }
        ));
        assert!(matches!(
            parse(r#"{"type":"pauseTimer"}"#),
            Change::PauseTimer
        ));
        assert!(matches!(
            parse(r#"{"type":"setArchived","habit":2,"archived":true}"#),
            Change::Habits(HabitsChange::SetArchived {
                habit: 2,
                archived: true
            })
        ));
        assert!(serde_json::from_str::<Change>(r#"{"type":"nada"}"#).is_err());
    }

    #[tokio::test]
    async fn changing_unit_converts_today_and_keeps_past_days() {
        let store = store().await;
        drink(&store, at(23, 10, 0, 0), 4).await;
        drink(&store, at(24, 10, 0, 0), 3).await;

        let today = apply(
            &store,
            at(24, 11, 0, 0),
            water_in(target(2.0, 0.25, "litros", 0.25)),
        )
        .await;
        let water = today.habit(WATER).unwrap();
        assert_eq!(
            (water.value, water.goal, water.unit.as_str()),
            (0.75, 2.0, "litros")
        );
        drink(&store, at(24, 12, 0, 0), 1).await;
        assert_eq!(
            store.today(at(24, 12, 0, 0)).await.unwrap().value(WATER),
            1.0
        );

        let past = store.today(at(23, 12, 0, 0)).await.unwrap();
        let water = past.habit(WATER).unwrap();
        assert_eq!(
            (water.value, water.goal, water.unit.as_str()),
            (4.0, 8.0, "vasos")
        );

        let back = apply(
            &store,
            at(24, 13, 0, 0),
            water_in(target(8.0, 1.0, "vasos", 4.0)),
        )
        .await;
        assert_eq!(back.value(WATER), 4.0);
    }

    #[tokio::test]
    async fn created_habit_appears_last_today() {
        let store = store().await;
        let create = |name: &str, goal| HabitsChange::Create {
            name: name.into(),
            icon: "pill".into(),
            kind: "counter".into(),
            target: target(goal, 1.0, "veces", 1.0),
        };
        let today = apply(&store, at(24, 10, 0, 0), create("  Vitaminas ", 2.0)).await;
        let last = today.habits.last().unwrap();
        assert_eq!(
            (last.name.as_str(), last.value, last.goal),
            ("Vitaminas", 0.0, 2.0)
        );
        for bad in [
            create(" ", 2.0),
            create("x", 0.0),
            create("x", f64::INFINITY),
        ] {
            assert!(
                store
                    .apply(at(24, 10, 0, 0), Change::Habits(bad))
                    .await
                    .is_err()
            );
        }
    }

    #[tokio::test]
    async fn deactivating_hides_the_habit_but_keeps_progress() {
        let store = store().await;
        let now = at(24, 10, 0, 0);
        drink(&store, now, 2).await;
        let set = |active| HabitsChange::SetActive {
            habit: WATER,
            active,
        };
        assert!(apply(&store, now, set(false)).await.habit(WATER).is_none());
        assert_eq!(apply(&store, now, set(true)).await.value(WATER), 2.0);
    }

    #[tokio::test]
    async fn archiving_stops_its_timer_and_keeps_history() {
        let store = store().await;
        let now = at(24, 10, 0, 0);
        store
            .apply(now, Change::StartTimer { habit: READ })
            .await
            .unwrap();
        let archive = |archived| HabitsChange::SetArchived {
            habit: READ,
            archived,
        };
        let today = apply(&store, now + 60_000, archive(true)).await;
        assert!(today.habit(READ).is_none() && today.timer.is_none());
        assert!(
            store
                .list_habits()
                .await
                .unwrap()
                .iter()
                .any(|h| h.id == READ && h.archived)
        );
        assert_eq!(
            apply(&store, now + 90_000, archive(false))
                .await
                .value(READ),
            60.0
        );
    }

    #[tokio::test]
    async fn reorder_changes_today() {
        let store = store().await;
        let order = vec![3, 1, 2, 4, 5, 6, 7];
        let change = HabitsChange::Reorder {
            habits: order.clone(),
        };
        let today = apply(&store, at(24, 10, 0, 0), change).await;
        assert_eq!(today.habits.iter().map(|h| h.id).collect::<Vec<_>>(), order);
    }

    #[tokio::test]
    async fn onboarding_applies_choices_once() {
        let store = store().await;
        let now = at(24, 10, 0, 0);
        assert!(!store.today(now).await.unwrap().onboarded);
        let choices = (1..=7)
            .map(|habit| Choice {
                habit,
                active: habit == WATER,
                target: target(1.5, 0.25, "litros", 0.25),
            })
            .collect();
        let today = apply(&store, now, HabitsChange::Onboard { choices }).await;
        assert!(today.onboarded);
        assert_eq!(today.habits.len(), 1);
        assert_eq!(today.habits[0].goal, 1.5);
    }

    #[tokio::test]
    async fn history_keeps_each_day_as_it_was() {
        let store = store().await;
        drink(&store, at(22, 10, 0, 0), 8).await;
        drink(&store, at(23, 10, 0, 0), 4).await;
        apply(
            &store,
            at(24, 10, 0, 0),
            water_in(target(2.0, 0.25, "litros", 0.25)),
        )
        .await;
        let archive = HabitsChange::SetArchived {
            habit: WATER,
            archived: true,
        };
        apply(&store, at(24, 11, 0, 0), archive).await;

        let from = |day| chrono::NaiveDate::from_ymd_opt(2026, 12, day).unwrap();
        let water: Vec<_> = store
            .history(from(22))
            .await
            .unwrap()
            .into_iter()
            .filter(|e| e.habit == WATER)
            .map(|e| (e.date, e.value, e.goal, e.unit))
            .collect();
        // Hoy no tenía avance al archivarlo, así que no cuenta.
        assert_eq!(
            water,
            [
                ("2026-12-22".into(), 8.0, 8.0, "vasos".into()),
                ("2026-12-23".into(), 4.0, 8.0, "vasos".into()),
            ]
        );
        assert!(
            store
                .history(from(23))
                .await
                .unwrap()
                .iter()
                .all(|e| e.date != "2026-12-22")
        );
    }
}
