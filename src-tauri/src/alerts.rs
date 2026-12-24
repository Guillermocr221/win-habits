//! Envía los recordatorios. Un único temporizador espera hasta el próximo, sin
//! depender de que la interfaz esté activa.

use std::sync::Mutex;

use tauri::{AppHandle, Manager, async_runtime};
use tauri_plugin_notification::NotificationExt;
use windows::{
    UI::Notifications::{NotificationSetting, ToastNotificationManager},
    Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL},
    core::{HSTRING, w},
};

use crate::{
    journal::{AppStore, now},
    store::HabitDay,
    system::{self, Timer},
};

const MAX_WAIT_MS: i64 = 86_400_000;
/// Identidad con la que se avisa en desarrollo, sin la app instalada.
const POWERSHELL_ID: &str =
    r"{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe";

/// Última comprobación. Al arrancar es la hora actual: lo que tocaba con la app
/// cerrada no se envía.
struct LastCheck(Mutex<i64>);

pub fn setup(app: &AppHandle) {
    app.manage(LastCheck(Mutex::new(now())));
    reschedule(app);
}

/// Programa el próximo aviso. Hay que llamarla cuando cambian los hábitos.
pub fn reschedule(app: &AppHandle) {
    let app = app.clone();
    async_runtime::spawn(async move {
        let next = match app.state::<AppStore>().next_reminder(now()).await {
            Ok(next) => next,
            Err(error) => return eprintln!("no se pudieron leer los recordatorios: {error}"),
        };
        let _ = app.run_on_main_thread(move || match next {
            Some(next) => {
                // El margen evita despertar unos milisegundos antes.
                let wait = (next - now() + 50).clamp(50, MAX_WAIT_MS);
                system::schedule(Timer::Reminder, wait as u32);
            }
            None => system::cancel(Timer::Reminder),
        });
    });
}

/// Envía lo que toque ahora y programa el siguiente.
pub fn check(app: &AppHandle) {
    let Some(last) = app.try_state::<LastCheck>() else {
        return;
    };
    let now = now();
    let since = std::mem::replace(&mut *last.0.lock().unwrap(), now);
    let app = app.clone();
    async_runtime::spawn(async move {
        match app.state::<AppStore>().due_reminders(since, now).await {
            Ok(habits) => habits.iter().for_each(|habit| notify(&app, habit)),
            Err(error) => eprintln!("no se pudieron comprobar los recordatorios: {error}"),
        }
        reschedule(&app);
    });
}

/// Tras una suspensión o un cambio de hora: descarta lo atrasado.
pub fn skip_missed(app: &AppHandle) {
    if let Some(last) = app.try_state::<LastCheck>() {
        *last.0.lock().unwrap() = now();
        reschedule(app);
    }
}

fn notify(app: &AppHandle, habit: &HabitDay) {
    let result = app
        .notification()
        .builder()
        .title(&habit.name)
        .body(message(habit))
        // Sin indicarlo, el aviso se envía en silencio.
        .sound("Default")
        .show();
    if let Err(error) = result {
        eprintln!("no se pudo mostrar el aviso: {error}");
    }
}

/// Si Windows tiene desactivados los avisos, para esta app o para todas. Al
/// enviarlos no da ningún error, así que hay que preguntarlo aparte.
#[tauri::command]
pub fn notifications_blocked(app: AppHandle) -> bool {
    let setting = |id: &str| {
        ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(id))?.Setting()
    };
    setting(&app.config().identifier)
        .or_else(|_| setting(POWERSHELL_ID))
        .is_ok_and(|setting| setting != NotificationSetting::Enabled)
}

#[tauri::command]
pub fn open_notification_settings() {
    unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            w!("ms-settings:notifications"),
            None,
            None,
            SW_SHOWNORMAL,
        );
    }
}

fn number(value: f64) -> String {
    let text = format!("{value:.2}");
    text.trim_end_matches('0')
        .trim_end_matches('.')
        .replace('.', ",")
}

fn message(habit: &HabitDay) -> String {
    if habit.kind == "check" {
        return "Aún no lo has marcado hoy".into();
    }
    let (value, goal) = if habit.kind == "timer" {
        ((habit.value / 60.0).floor(), habit.goal / 60.0)
    } else {
        (habit.value, habit.goal)
    };
    let goal = format!("{} {}", number(goal), habit.unit);
    if value > 0.0 {
        format!("Llevas {} de {}", number(value), goal.trim_end())
    } else {
        format!("Meta de hoy: {}", goal.trim_end())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn habit(kind: &str, value: f64, goal: f64, unit: &str) -> HabitDay {
        HabitDay {
            id: 1,
            name: "Hábito".into(),
            icon: String::new(),
            kind: kind.into(),
            unit: unit.into(),
            step: 1.0,
            value,
            goal,
        }
    }

    #[test]
    fn messages_show_progress() {
        let text = |kind, value, goal, unit| message(&habit(kind, value, goal, unit));
        assert_eq!(text("counter", 0.0, 8.0, "vasos"), "Meta de hoy: 8 vasos");
        assert_eq!(
            text("counter", 0.75, 2.0, "litros"),
            "Llevas 0,75 de 2 litros"
        );
        assert_eq!(
            text("amount", 3000.0, 6000.0, "pasos"),
            "Llevas 3000 de 6000 pasos"
        );
        assert_eq!(text("timer", 750.0, 1200.0, "min"), "Llevas 12 de 20 min");
        assert_eq!(text("timer", 30.0, 1200.0, "min"), "Meta de hoy: 20 min");
        assert_eq!(text("counter", 1.0, 2.0, ""), "Llevas 1 de 2");
        assert_eq!(text("check", 0.0, 1.0, ""), "Aún no lo has marcado hoy");
    }
}
