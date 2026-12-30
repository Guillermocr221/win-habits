//! Racha y días cumplidos de un hábito.

use chrono::{Days, NaiveDate};
use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Period {
    /// Días con la meta cumplida.
    pub met: u32,
    /// Días que cuentan: menos que el periodo si el hábito es más nuevo.
    pub days: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Stats {
    /// Días seguidos cumplidos. Hoy no la rompe mientras quede día por delante.
    pub streak: u32,
    pub best: u32,
    pub week: Period,
    pub month: Period,
}

/// `days` son los registros del hábito por fecha ascendente, con si se cumplió
/// la meta. Un día sin registro corta la racha y cuenta como no cumplido.
pub fn stats(days: &[(NaiveDate, bool)], today: NaiveDate) -> Stats {
    let mut best = 0;
    let mut run = 0;
    let mut last_met = None;
    for &(date, _) in days.iter().filter(|(date, met)| *met && *date <= today) {
        let follows = last_met.is_some_and(|last: NaiveDate| last + Days::new(1) == date);
        run = if follows { run + 1 } else { 1 };
        best = best.max(run);
        last_met = Some(date);
    }
    let alive = last_met.is_some_and(|last| last + Days::new(1) >= today);

    let period = |length: u32| {
        let from = today - Days::new(u64::from(length) - 1);
        let within = |date: NaiveDate| date >= from && date <= today;
        let age = days
            .first()
            .map_or(0, |(first, _)| (today - *first).num_days() + 1);
        Period {
            met: days
                .iter()
                .filter(|(date, met)| *met && within(*date))
                .count() as u32,
            days: age.clamp(0, i64::from(length)) as u32,
        }
    };
    Stats {
        streak: if alive { run } else { 0 },
        best,
        week: period(7),
        month: period(30),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(d: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, d).unwrap()
    }

    /// Un carácter por día desde el 1 de diciembre: `x` cumplido, `.` no
    /// cumplido y espacio sin registro.
    fn of(pattern: &str, today: u32) -> Stats {
        let days: Vec<_> = (1..)
            .zip(pattern.chars())
            .filter(|(_, c)| *c != ' ')
            .map(|(d, c)| (day(d), c == 'x'))
            .collect();
        stats(&days, day(today))
    }

    #[test]
    fn streak_includes_today_once_met() {
        assert_eq!(of(".xxx", 4).streak, 3);
    }

    #[test]
    fn pending_today_keeps_the_streak() {
        assert_eq!(of("xxx.", 4).streak, 3);
        assert_eq!(of("xxx", 4).streak, 3);
    }

    #[test]
    fn missed_or_missing_day_breaks_the_streak() {
        assert_eq!(of("xxx..", 5).streak, 0);
        assert_eq!(of("xx xx", 5).streak, 2);
        assert_eq!(of("xx", 5).streak, 0);
    }

    #[test]
    fn best_streak_is_remembered() {
        let stats = of("xxxx.xx", 7);
        assert_eq!((stats.streak, stats.best), (2, 4));
    }

    #[test]
    fn streak_crosses_months() {
        let nov = |d| NaiveDate::from_ymd_opt(2026, 11, d).unwrap();
        let days = [(nov(29), true), (nov(30), true), (day(1), true)];
        assert_eq!(stats(&days, day(1)).streak, 3);
    }

    #[test]
    fn periods_count_only_since_the_first_entry() {
        let new = of("x.x", 3);
        assert_eq!(new.week, Period { met: 2, days: 3 });
        assert_eq!(new.month, Period { met: 2, days: 3 });
    }

    #[test]
    fn periods_leave_out_older_days() {
        let stats = of("xxx.x xxxx", 10);
        assert_eq!(stats.week, Period { met: 5, days: 7 });
        assert_eq!(stats.month, Period { met: 8, days: 10 });
    }

    #[test]
    fn no_entries() {
        let empty = Period { met: 0, days: 0 };
        assert_eq!(
            stats(&[], day(1)),
            Stats {
                streak: 0,
                best: 0,
                week: empty,
                month: empty
            }
        );
    }
}
