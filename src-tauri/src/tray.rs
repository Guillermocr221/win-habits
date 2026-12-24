use std::sync::atomic::Ordering;

use tauri::{
    AppHandle, Manager, Wry,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::TrayIconBuilder,
};

use crate::widget::{self, WidgetState};

struct TrayItems {
    toggle: MenuItem<Wry>,
    lock: CheckMenuItem<Wry>,
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let toggle = MenuItem::with_id(app, "toggle", "Ocultar", true, None::<&str>)?;
    let locked = app.state::<WidgetState>().locked();
    let lock =
        CheckMenuItem::with_id(app, "lock", "Bloquear posición", true, locked, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&toggle, &lock, &separator, &quit])?;

    TrayIconBuilder::with_id("main")
        .icon(app.default_window_icon().expect("falta el ícono").clone())
        .tooltip("Hábitos")
        .menu(&menu)
        .on_menu_event(|app, event| {
            let state = app.state::<WidgetState>();
            match event.id().as_ref() {
                "toggle" => widget::set_visible(app, state.hidden.load(Ordering::Relaxed)),
                "lock" => widget::set_locked(app, !state.locked()),
                "quit" => app.exit(0),
                _ => {}
            }
        })
        .build(app)?;
    app.manage(TrayItems { toggle, lock });
    Ok(())
}

/// Refleja en el menú el estado actual del widget.
pub fn sync(app: &AppHandle) {
    let state = app.state::<WidgetState>();
    if let Some(items) = app.try_state::<TrayItems>() {
        let hidden = state.hidden.load(Ordering::Relaxed);
        let _ = items
            .toggle
            .set_text(if hidden { "Mostrar" } else { "Ocultar" });
        let _ = items.lock.set_checked(state.locked());
    }
}
