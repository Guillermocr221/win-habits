use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{
    AppHandle, Manager, Wry,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::TrayIconBuilder,
};
use tauri_plugin_autostart::ManagerExt;

use crate::{
    journal,
    widget::{self, WidgetState},
};

struct TrayItems {
    toggle: MenuItem<Wry>,
    lock: CheckMenuItem<Wry>,
    mute: CheckMenuItem<Wry>,
    muted: AtomicBool,
    autostart: CheckMenuItem<Wry>,
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let toggle = MenuItem::with_id(app, "toggle", "Ocultar", true, None::<&str>)?;
    let locked = app.state::<WidgetState>().locked();
    let lock =
        CheckMenuItem::with_id(app, "lock", "Bloquear posición", true, locked, None::<&str>)?;
    let mute = CheckMenuItem::with_id(
        app,
        "mute",
        "Silenciar avisos por hoy",
        true,
        false,
        None::<&str>,
    )?;
    let starts = app.autolaunch().is_enabled().unwrap_or(false);
    if starts && !cfg!(debug_assertions) {
        // Actualiza la ruta, por si apuntaba a otra copia de la app.
        let _ = app.autolaunch().enable();
    }
    let autostart = CheckMenuItem::with_id(
        app,
        "autostart",
        "Iniciar con Windows",
        true,
        starts,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&toggle, &lock, &mute, &autostart, &separator, &quit])?;

    TrayIconBuilder::with_id("main")
        .icon(app.default_window_icon().expect("falta el ícono").clone())
        .tooltip("Hábitos")
        .menu(&menu)
        .on_menu_event(|app, event| {
            let state = app.state::<WidgetState>();
            match event.id().as_ref() {
                "toggle" => widget::set_visible(app, state.hidden.load(Ordering::Relaxed)),
                "lock" => widget::set_locked(app, !state.locked()),
                "mute" => {
                    let muted = app.state::<TrayItems>().muted.load(Ordering::Relaxed);
                    journal::set_muted(app, !muted);
                }
                "autostart" => toggle_autostart(app),
                "quit" => app.exit(0),
                _ => {}
            }
        })
        .build(app)?;
    app.manage(TrayItems {
        toggle,
        lock,
        mute,
        muted: AtomicBool::new(false),
        autostart,
    });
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

pub fn sync_muted(app: &AppHandle, muted: bool) {
    if let Some(items) = app.try_state::<TrayItems>()
        && items.muted.swap(muted, Ordering::Relaxed) != muted
    {
        let _ = items.mute.set_checked(muted);
    }
}

fn toggle_autostart(app: &AppHandle) {
    let autolaunch = app.autolaunch();
    let result = if autolaunch.is_enabled().unwrap_or(false) {
        autolaunch.disable()
    } else {
        autolaunch.enable()
    };
    if let Err(error) = result {
        eprintln!("no se pudo cambiar el inicio con Windows: {error}");
    }
    // Refleja lo que realmente quedó configurado.
    let enabled = autolaunch.is_enabled().unwrap_or(false);
    let _ = app.state::<TrayItems>().autostart.set_checked(enabled);
}
