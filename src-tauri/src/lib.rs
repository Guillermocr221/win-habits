mod desktop;
mod placement;
mod settings;
mod tray;
mod widget;

use std::sync::{Mutex, atomic::AtomicBool};

use tauri::{Manager, State, WebviewWindow, WindowEvent};
use tauri_plugin_window_state::StateFlags;

use widget::WidgetState;

#[tauri::command]
fn position_locked(state: State<WidgetState>) -> bool {
    state.locked()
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
        .invoke_handler(tauri::generate_handler![
            position_locked,
            start_drag,
            focus_widget
        ])
        .setup(|app| {
            let app = app.handle();
            app.manage(WidgetState {
                settings: Mutex::new(settings::load(app)),
                hidden: AtomicBool::new(false),
            });
            desktop::listen(app)?;
            tray::create(app)?;
            widget::create(app)?;
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::Moved(_) => desktop::schedule_save(),
            // Alt + F4 oculta; solo "Salir" cierra la app.
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                widget::set_visible(window.app_handle(), false);
            }
            _ => {}
        })
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar la aplicación");
}
