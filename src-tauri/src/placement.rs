//! Cálculo de posición, sin depender de Tauri para poder probarlo.

/// Alto de la cabecera, la única zona desde la que se arrastra el widget.
const HEADER: i32 = 40;
/// Ancho mínimo de cabecera que debe quedar a la vista para poder agarrarla.
const MIN_GRAB: i32 = 80;
const MARGIN: i32 = 24;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

impl Rect {
    fn overlap(&self, other: &Rect) -> (i32, i32) {
        let w = (self.x + self.w).min(other.x + other.w) - self.x.max(other.x);
        let h = (self.y + self.h).min(other.y + other.h) - self.y.max(other.y);
        (w.max(0), h.max(0))
    }

    fn distance_sq(&self, other: &Rect) -> i64 {
        let gap = |a: i32, a_len: i32, b: i32, b_len: i32| {
            i64::from((b - (a + a_len)).max(a - (b + b_len)).max(0))
        };
        let dx = gap(self.x, self.w, other.x, other.w);
        let dy = gap(self.y, self.h, other.y, other.h);
        dx * dx + dy * dy
    }
}

/// Posición inicial: esquina superior derecha del área de trabajo.
pub fn default_position(window: Rect, area: Rect) -> (i32, i32) {
    (area.x + area.w - window.w - MARGIN, area.y + MARGIN)
}

/// Devuelve la nueva posición si la cabecera no se puede alcanzar en ningún
/// monitor, o `None` si la ventana está bien donde está.
pub fn rescue_position(window: Rect, areas: &[Rect]) -> Option<(i32, i32)> {
    let header = Rect {
        h: HEADER,
        ..window
    };
    let reachable = areas.iter().any(|area| {
        let (w, h) = header.overlap(area);
        w >= MIN_GRAB && h >= HEADER / 2
    });
    if reachable {
        return None;
    }
    let area = areas.iter().min_by_key(|area| window.distance_sq(area))?;
    let fit = |pos: i32, len: i32, start: i32, total: i32| {
        pos.min(start + total - len - MARGIN).max(start + MARGIN)
    };
    Some((
        fit(window.x, window.w, area.x, area.w),
        fit(window.y, window.h, area.y, area.h),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    const MAIN: Rect = Rect {
        x: 0,
        y: 0,
        w: 1920,
        h: 1040,
    };
    const LEFT: Rect = Rect {
        x: -1920,
        y: 0,
        w: 1920,
        h: 1080,
    };

    fn at(x: i32, y: i32) -> Rect {
        Rect {
            x,
            y,
            w: 340,
            h: 440,
        }
    }

    #[test]
    fn visible_window_stays_put() {
        assert_eq!(rescue_position(at(1500, 100), &[MAIN]), None);
        assert_eq!(rescue_position(at(-900, 100), &[MAIN, LEFT]), None);
    }

    #[test]
    fn missing_monitor_moves_to_nearest() {
        assert_eq!(rescue_position(at(-900, 100), &[MAIN]), Some((24, 100)));
        assert_eq!(
            rescue_position(at(5000, 900), &[MAIN, LEFT]),
            Some((1556, 576))
        );
    }

    #[test]
    fn unreachable_header_is_rescued_even_if_body_is_visible() {
        assert_eq!(rescue_position(at(500, -200), &[MAIN]), Some((500, 24)));
        assert_eq!(rescue_position(at(1900, 100), &[MAIN]), Some((1556, 100)));
    }

    #[test]
    fn no_monitors_does_nothing() {
        assert_eq!(rescue_position(at(5000, 0), &[]), None);
    }

    #[test]
    fn default_is_top_right() {
        assert_eq!(default_position(at(0, 0), MAIN), (1556, 24));
    }
}
