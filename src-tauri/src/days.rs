//! Fechas locales y reparto del tiempo entre días. Recibe siempre la hora y la
//! zona como parámetros, para poder probarlo sin tocar el reloj del equipo.

use chrono::{DateTime, Days, Duration, NaiveDate, NaiveTime, TimeZone};

fn at<Tz: TimeZone>(ms: i64, tz: &Tz) -> DateTime<Tz> {
    tz.timestamp_millis_opt(ms)
        .single()
        .expect("marca de tiempo fuera de rango")
}

/// Fecha local de un instante (ms UTC).
pub fn local_day<Tz: TimeZone>(ms: i64, tz: &Tz) -> NaiveDate {
    at(ms, tz).date_naive()
}

/// Instante (ms UTC) en que empieza el siguiente día local.
pub fn next_day_start<Tz: TimeZone>(ms: i64, tz: &Tz) -> i64 {
    let midnight = (local_day(ms, tz) + Days::new(1)).and_time(NaiveTime::MIN);
    // En algunos países el cambio de hora se salta la medianoche: ese día
    // empieza a la primera hora que existe.
    (0..=12)
        .find_map(|quarter| {
            tz.from_local_datetime(&(midnight + Duration::minutes(15 * quarter)))
                .earliest()
        })
        .map_or(ms + 86_400_000, |start| start.timestamp_millis())
}

/// Reparte el intervalo `from..to` en milisegundos por día local.
pub fn split_by_day<Tz: TimeZone>(from: i64, to: i64, tz: &Tz) -> Vec<(NaiveDate, i64)> {
    let mut parts = Vec::new();
    let mut start = from;
    while start < to {
        let end = next_day_start(start, tz).min(to);
        parts.push((local_day(start, tz), end - start));
        start = end;
    }
    parts
}

#[cfg(test)]
mod tests {
    use chrono_tz::{America::Lima, America::Santiago, Europe::Madrid, Tz};

    use super::*;

    fn ms(tz: Tz, y: i32, m: u32, d: u32, h: u32, min: u32, s: u32) -> i64 {
        tz.with_ymd_and_hms(y, m, d, h, min, s)
            .earliest()
            .unwrap()
            .timestamp_millis()
    }

    fn date(y: i32, m: u32, d: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, d).unwrap()
    }

    #[test]
    fn uses_local_date_not_utc() {
        // Las 20:00 en Lima ya son el día siguiente en UTC.
        assert_eq!(
            local_day(ms(Lima, 2026, 12, 24, 20, 0, 0), &Lima),
            date(2026, 12, 24)
        );
    }

    #[test]
    fn day_changes_exactly_at_midnight() {
        let midnight = next_day_start(ms(Lima, 2026, 12, 31, 9, 0, 0), &Lima);
        assert_eq!(midnight, ms(Lima, 2027, 1, 1, 0, 0, 0));
        assert_eq!(local_day(midnight - 1, &Lima), date(2026, 12, 31));
        assert_eq!(local_day(midnight, &Lima), date(2027, 1, 1));
        assert_eq!(
            next_day_start(midnight, &Lima),
            ms(Lima, 2027, 1, 2, 0, 0, 0)
        );
    }

    #[test]
    fn days_with_clock_changes() {
        // Madrid: el 29-03-2026 dura 23 h y el 25-10-2026, 25 h.
        let spring = ms(Madrid, 2026, 3, 29, 0, 0, 0);
        assert_eq!(next_day_start(spring, &Madrid) - spring, 23 * 3_600_000);
        let autumn = ms(Madrid, 2026, 10, 25, 0, 0, 0);
        assert_eq!(next_day_start(autumn, &Madrid) - autumn, 25 * 3_600_000);
        // Santiago: el 06-09-2026 empieza a la 01:00.
        assert_eq!(
            next_day_start(ms(Santiago, 2026, 9, 5, 23, 0, 0), &Santiago),
            ms(Santiago, 2026, 9, 6, 1, 0, 0)
        );
    }

    #[test]
    fn splits_across_midnight() {
        let from = ms(Lima, 2026, 12, 24, 23, 59, 40);
        assert_eq!(
            split_by_day(from, from + 60_000, &Lima),
            vec![(date(2026, 12, 24), 20_000), (date(2026, 12, 25), 40_000)]
        );
        assert_eq!(
            split_by_day(from, from + 5_000, &Lima),
            vec![(date(2026, 12, 24), 5_000)]
        );
        assert!(split_by_day(from, from, &Lima).is_empty());
        assert!(split_by_day(from, from - 1, &Lima).is_empty());
    }
}
