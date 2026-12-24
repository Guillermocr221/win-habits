//! Ciclo de vida de la ventana del widget.

use std::sync::{
    Mutex,
    atomic::{AtomicBool, Ordering},
};

use tauri::{AppHandle, Emitter, Manager, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

use crate::{
    desktop,
    placement::{self, Rect},
    settings::{self, Settings},
    tray,
};

pub const LABEL: &str = "main";

pub struct WidgetState {
    pub settings: Mutex<Settings>,
    pub hidden: AtomicBool,
}

impl WidgetState {
    pub fn locked(&self) -> bool {
        self.settings.lock().unwrap().position_locked
    }
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == LABEL)
        .expect("falta la ventana main en tauri.conf.json");
    let mut builder = WebviewWindowBuilder::from_config(app, config)?;
    // Posición inicial. El plugin window-state la sustituye por la guardada,
    // salvo que sea el primer inicio o que ese monitor ya no exista.
    if let Some(monitor) = app.primary_monitor()? {
        let scale = monitor.scale_factor();
        let size = Rect {
            x: 0,
            y: 0,
            w: (config.width * scale) as i32,
            h: (config.height * scale) as i32,
        };
        let (x, y) = placement::default_position(size, work_area(&monitor));
        builder = builder.position(f64::from(x) / scale, f64::from(y) / scale);
    }
    let window = builder.build()?;
    rescue(app);
    desktop::adopt(window.hwnd()?);
    window.show()?;
    Ok(())
}

pub fn set_visible(app: &AppHandle, visible: bool) {
    let state = app.state::<WidgetState>();
    state.hidden.store(!visible, Ordering::Relaxed);
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = if visible {
            window.show()
        } else {
            window.hide()
        };
    }
    tray::sync(app);
}

pub fn set_locked(app: &AppHandle, locked: bool) {
    let state = app.state::<WidgetState>();
    let settings = {
        let mut settings = state.settings.lock().unwrap();
        settings.position_locked = locked;
        settings.clone()
    };
    if let Err(error) = settings::save(app, &settings) {
        eprintln!("no se pudieron guardar los ajustes: {error}");
    }
    let _ = app.emit("position-locked", locked);
    tray::sync(app);
}

/// Devuelve el widget a una zona visible si su monitor ya no existe.
pub fn rescue(app: &AppHandle) {
    let Some(window) = app.get_webview_window(LABEL) else {
        return;
    };
    let (Ok(bounds), Ok(monitors)) = (bounds(&window), window.available_monitors()) else {
        return;
    };
    let areas: Vec<Rect> = monitors.iter().map(work_area).collect();
    if let Some((x, y)) = placement::rescue_position(bounds, &areas) {
        let _ = window.set_position(tauri::PhysicalPosition::new(x, y));
    }
}

pub fn save_position(app: &AppHandle) {
    if let Err(error) = app.save_window_state(StateFlags::POSITION) {
        eprintln!("no se pudo guardar la posición: {error}");
    }
}

fn bounds(window: &WebviewWindow) -> tauri::Result<Rect> {
    let position = window.outer_position()?;
    let size = window.outer_size()?;
    Ok(Rect {
        x: position.x,
        y: position.y,
        w: size.width as i32,
        h: size.height as i32,
    })
}

fn work_area(monitor: &tauri::Monitor) -> Rect {
    let area = monitor.work_area();
    Rect {
        x: area.position.x,
        y: area.position.y,
        w: area.size.width as i32,
        h: area.size.height as i32,
    }
}
