//! Ciclo de vida de la ventana del widget.

use std::sync::{
    Mutex,
    atomic::{AtomicBool, Ordering},
};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

use crate::{
    desktop,
    placement::{self, Anchor, Rect},
    settings::{self, Settings, Theme, View},
    tray,
};

pub const LABEL: &str = "main";

pub struct WidgetState {
    pub settings: Mutex<Settings>,
    pub hidden: AtomicBool,
    /// Última ventana colocada al cambiar de tamaño y su esquina fija. Mientras
    /// no se arrastre, se reutiliza para volver al mismo sitio.
    placed: Mutex<Option<(Rect, Anchor)>>,
}

impl WidgetState {
    pub fn new(settings: Settings) -> Self {
        Self {
            settings: Mutex::new(settings),
            hidden: AtomicBool::new(false),
            placed: Mutex::new(None),
        }
    }

    pub fn view(&self) -> View {
        self.settings.lock().unwrap().view
    }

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
    let (width, height) = app.state::<WidgetState>().view().size();
    let mut builder = WebviewWindowBuilder::from_config(app, config)?.inner_size(width, height);
    // Posición inicial. El plugin window-state la sustituye por la guardada,
    // salvo que sea el primer inicio o que ese monitor ya no exista.
    if let Some(monitor) = app.primary_monitor()? {
        let scale = monitor.scale_factor();
        let size = Rect {
            x: 0,
            y: 0,
            w: (width * scale) as i32,
            h: (height * scale) as i32,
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
    update(app, |settings| settings.position_locked = locked);
}

pub fn set_theme(app: &AppHandle, theme: Theme) {
    update(app, |settings| settings.theme = theme);
}

/// Cambia el tamaño del widget. Debe llamarse desde el hilo principal.
pub fn set_view(app: &AppHandle, view: View) {
    update(app, |settings| settings.view = view);
    if let Err(error) = resize(app, view) {
        eprintln!("no se pudo cambiar el tamaño: {error}");
    }
}

fn resize(app: &AppHandle, view: View) -> tauri::Result<()> {
    let Some(window) = app.get_webview_window(LABEL) else {
        return Ok(());
    };
    let areas: Vec<Rect> = window.available_monitors()?.iter().map(work_area).collect();
    let current = bounds(&window)?;
    let Some(area) = placement::nearest_area(current, &areas) else {
        return Ok(());
    };
    let state = app.state::<WidgetState>();
    let mut placed = state.placed.lock().unwrap();
    let anchor = match *placed {
        Some((rect, anchor)) if rect == current => anchor,
        _ => Anchor::new(current, area),
    };
    let scale = window.scale_factor()?;
    let (width, height) = view.size();
    let size = (
        (width * scale).round() as i32,
        (height * scale).round() as i32,
    );
    let target = anchor.place(size, area);
    *placed = Some((target, anchor));
    // Mover la ventana avisa a la app, que no debe encontrar el cerrojo tomado.
    drop(placed);
    desktop::set_bounds(window.hwnd()?, target);
    Ok(())
}

/// Cambia los ajustes, los guarda y avisa a la interfaz y a la bandeja.
fn update(app: &AppHandle, change: impl FnOnce(&mut Settings)) {
    let state = app.state::<WidgetState>();
    let settings = {
        let mut settings = state.settings.lock().unwrap();
        change(&mut settings);
        settings.clone()
    };
    if let Err(error) = settings::save(app, &settings) {
        eprintln!("no se pudieron guardar los ajustes: {error}");
    }
    announce(app);
}

/// Avisa a la interfaz y a la bandeja de los ajustes actuales.
pub fn announce(app: &AppHandle) {
    let _ = app.emit("settings", preferences(app));
    tray::sync(app);
}

/// Lo que muestra la pantalla de configuración.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Preferences {
    view: View,
    theme: Theme,
    position_locked: bool,
    autostart: bool,
}

pub fn preferences(app: &AppHandle) -> Preferences {
    let settings = app.state::<WidgetState>().settings.lock().unwrap().clone();
    Preferences {
        view: settings.view,
        theme: settings.theme,
        position_locked: settings.position_locked,
        autostart: app.autolaunch().is_enabled().unwrap_or(false),
    }
}

pub fn set_autostart(app: &AppHandle, enabled: bool) {
    let autolaunch = app.autolaunch();
    let result = if enabled {
        autolaunch.enable()
    } else {
        autolaunch.disable()
    };
    if let Err(error) = result {
        eprintln!("no se pudo cambiar el inicio con Windows: {error}");
    }
    // Refleja lo que realmente quedó configurado.
    announce(app);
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
