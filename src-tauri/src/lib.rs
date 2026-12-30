mod alerts;
mod days;
mod desktop;
mod habits;
mod journal;
mod placement;
mod reminders;
mod settings;
mod stats;
mod store;
mod system;
mod tray;
mod widget;

use tauri::{AppHandle, Manager, RunEvent, State, WebviewWindow, WindowEvent};
use tauri_plugin_window_state::StateFlags;

use settings::{Theme, View};
use system::Timer;
use widget::{Preferences, WidgetState};

#[tauri::command]
fn get_settings(app: AppHandle) -> Preferences {
    widget::preferences(&app)
}

#[tauri::command]
fn set_view(app: AppHandle, view: View) {
    widget::set_view(&app, view);
}

#[tauri::command]
fn set_theme(app: AppHandle, theme: Theme) {
    widget::set_theme(&app, theme);
}

#[tauri::command]
fn set_position_locked(app: AppHandle, locked: bool) {
    widget::set_locked(&app, locked);
}

#[tauri::command]
fn set_autostart(app: AppHandle, enabled: bool) {
    widget::set_autostart(&app, enabled);
}

#[tauri::command]
fn start_drag(window: WebviewWindow, state: State<WidgetState>) -> tauri::Result<()> {
    if state.locked() {
        return Ok(());
    }
    window.start_dragging()
}

/// La interfaz la llama en cada clic, para poder usar el teclado.
#[tauri::command]
fn focus_widget(window: WebviewWindow) -> tauri::Result<()> {
    if !window.is_focused()? {
        desktop::allow_focus(window.hwnd()?);
        window.set_focus()?;
    }
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        // Debe ser el primer plugin registrado.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            widget::set_visible(app, true);
        }))
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(StateFlags::POSITION)
                .build(),
        )
        .plugin(
            tauri_plugin_sql::Builder::new()
                .add_migrations(store::DB_URL, store::migrations())
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            get_settings,
            set_view,
            set_theme,
            set_position_locked,
            set_autostart,
            start_drag,
            focus_widget,
            journal::get_today,
            journal::apply_change,
            journal::list_habits,
            journal::get_history,
            journal::get_stats,
            alerts::notifications_blocked,
            alerts::open_notification_settings
        ])
        .setup(|app| {
            let app = app.handle();
            app.manage(WidgetState::new(settings::load(app)));
            system::listen(app)?;
            journal::setup(app)?;
            tray::create(app)?;
            widget::create(app)?;
            alerts::setup(app);
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::Moved(_) => system::schedule(Timer::SavePosition, 500),
            // Alt + F4 oculta; solo "Salir" cierra la app.
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                widget::set_visible(window.app_handle(), false);
            }
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("no se pudo iniciar la aplicación")
        .run(|app, event| {
            // En `Exit` el plugin SQL ya está cerrando la base de datos.
            if let RunEvent::ExitRequested { .. } = event {
                journal::pause_now(app);
            }
        });
}
