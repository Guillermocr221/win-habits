//! Cuándo toca cada recordatorio. Cálculo puro: la hora y la zona llegan como
//! parámetros.

use chrono::{Days, Duration, NaiveTime, TimeZone};
use serde::{Deserialize, Serialize};

use crate::days::local_day;

/// Un aviso con más retraso ya no se envía: el equipo estaba suspendido.
const GRACE_MS: i64 = 60_000;
const DAY: u32 = 24 * 60;
const MIN_EVERY: u32 = 15;

/// Horas en minutos desde la medianoche local.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "mode", rename_all = "camelCase")]
pub enum Reminder {
    /// Cada `every` minutos entre `start` y `end`, ambos incluidos.
    Interval {
        every: u32,
        start: u32,
        end: u32,
    },
    Fixed {
        at: u32,
    },
}

impl Reminder {
    pub fn is_valid(&self) -> bool {
        match *self {
            Self::Interval { every, start, end } => {
                (MIN_EVERY..DAY).contains(&every) && start < end && end < DAY
            }
            Self::Fixed { at } => at < DAY,
        }
    }

    fn minutes(&self) -> Vec<u32> {
        match *self {
            Self::Interval { every, start, end } => {
                (start..=end).step_by(every.max(1) as usize).collect()
            }
            Self::Fixed { at } => vec![at],
        }
    }

    /// Primer aviso estrictamente posterior a `after` (ms UTC).
    pub fn next_after<Tz: TimeZone>(&self, after: i64, tz: &Tz) -> Option<i64> {
        let today = local_day(after, tz);
        let minutes = self.minutes();
        // Dos días bastan salvo que un cambio de hora elimine la hora elegida.
        (0..3).find_map(|offset| {
            let midnight = (today + Days::new(offset)).and_time(NaiveTime::MIN);
            minutes.iter().find_map(|&minute| {
                let time = midnight + Duration::minutes(i64::from(minute));
                let ms = tz.from_local_datetime(&time).earliest()?.timestamp_millis();
                (ms > after).then_some(ms)
            })
        })
    }

    /// Si toca avisar ahora, sabiendo que la última comprobación fue en `last`.
    pub fn is_due<Tz: TimeZone>(&self, last: i64, now: i64, tz: &Tz) -> bool {
        self.next_after(last.max(now - GRACE_MS), tz)
            .is_some_and(|next| next <= now)
    }
}

#[cfg(test)]
mod tests {
    use chrono_tz::{America::Lima, Europe::Madrid, Tz};

    use super::*;

    const WATER: Reminder = Reminder::Interval {
        every: 120,
        start: 9 * 60,
        end: 21 * 60,
    };
    const NIGHT: Reminder = Reminder::Fixed { at: 22 * 60 + 30 };

    fn at(tz: Tz, m: u32, d: u32, h: u32, min: u32, s: u32) -> i64 {
        tz.with_ymd_and_hms(2026, m, d, h, min, s)
            .earliest()
            .unwrap()
            .timestamp_millis()
    }

    fn lima(d: u32, h: u32, min: u32, s: u32) -> i64 {
        at(Lima, 12, d, h, min, s)
    }

    #[test]
    fn interval_stays_inside_its_hours() {
        let next = |from| WATER.next_after(from, &Lima).unwrap();
        assert_eq!(next(lima(24, 3, 0, 0)), lima(24, 9, 0, 0));
        assert_eq!(next(lima(24, 9, 0, 0)), lima(24, 11, 0, 0));
        assert_eq!(next(lima(24, 12, 34, 0)), lima(24, 13, 0, 0));
        // El último del día es a las 21:00; después, a la mañana siguiente.
        assert_eq!(next(lima(24, 20, 59, 59)), lima(24, 21, 0, 0));
        assert_eq!(next(lima(24, 21, 0, 0)), lima(25, 9, 0, 0));
    }

    #[test]
    fn interval_that_does_not_fit_exactly_stops_before_the_end() {
        let every_five_hours = Reminder::Interval {
            every: 300,
            start: 540,
            end: 1260,
        };
        let next = |from| every_five_hours.next_after(from, &Lima).unwrap();
        assert_eq!(next(lima(24, 14, 0, 0)), lima(24, 19, 0, 0));
        assert_eq!(next(lima(24, 19, 0, 0)), lima(25, 9, 0, 0));
    }

    #[test]
    fn fixed_time_is_once_a_day() {
        let next = |from| NIGHT.next_after(from, &Lima).unwrap();
        assert_eq!(next(lima(24, 8, 0, 0)), lima(24, 22, 30, 0));
        assert_eq!(next(lima(24, 22, 30, 0)), lima(25, 22, 30, 0));
    }

    #[test]
    fn a_whole_day_gives_each_reminder_once() {
        let (mut now, end) = (lima(24, 0, 0, 0), lima(25, 0, 0, 0));
        let mut fired = 0;
        while let Some(next) = WATER.next_after(now, &Lima).filter(|&next| next < end) {
            // El temporizador de Windows despierta un poco tarde.
            assert!(WATER.is_due(now, next + 80, &Lima));
            assert!(
                !WATER.is_due(next + 80, next + 500, &Lima),
                "aviso repetido"
            );
            now = next + 80;
            fired += 1;
        }
        assert_eq!(fired, 7);
    }

    #[test]
    fn early_wake_up_does_not_fire() {
        assert!(!WATER.is_due(lima(24, 10, 0, 0), lima(24, 10, 59, 59), &Lima));
    }

    #[test]
    fn reminders_missed_during_sleep_are_dropped() {
        let asleep = lima(24, 10, 30, 0);
        // Tres avisos perdidos (11, 13 y 15 h): no se envía ninguno.
        assert!(!WATER.is_due(asleep, lima(24, 16, 10, 0), &Lima));
        assert_eq!(
            WATER.next_after(lima(24, 16, 10, 0), &Lima),
            Some(lima(24, 17, 0, 0))
        );
        // Suspendido toda la noche.
        assert!(!NIGHT.is_due(lima(24, 22, 0, 0), lima(25, 7, 0, 0), &Lima));
    }

    #[test]
    fn skips_an_hour_removed_by_clock_change() {
        // Madrid, 29-03-2026: de las 02:00 se pasa a las 03:00.
        let reminder = Reminder::Fixed { at: 150 };
        let next = reminder.next_after(at(Madrid, 3, 28, 12, 0, 0), &Madrid);
        assert_eq!(next, Some(at(Madrid, 3, 30, 2, 30, 0)));
    }

    #[test]
    fn rejects_impossible_schedules() {
        let interval = |every, start, end| Reminder::Interval { every, start, end };
        assert!(WATER.is_valid() && NIGHT.is_valid());
        for bad in [
            interval(0, 540, 1260),
            interval(14, 540, 1260),
            interval(120, 1260, 540),
            interval(120, 540, 1440),
            Reminder::Fixed { at: 1440 },
        ] {
            assert!(!bad.is_valid(), "{bad:?}");
        }
    }
}
