use std::{fs, path::PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

/// Tamaño del widget. La interfaz elige el diseño según las medidas de la ventana.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum View {
    Mini,
    #[default]
    Normal,
    Large,
}

impl View {
    /// Ancho y alto, antes de aplicar la escala de la pantalla.
    pub fn size(self) -> (f64, f64) {
        match self {
            Self::Mini => (340.0, 72.0),
            Self::Normal => (340.0, 440.0),
            Self::Large => (700.0, 440.0),
        }
    }
}

/// Ajustes de la ventana. Se leen antes de crearla, por eso no van en SQLite.
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub position_locked: bool,
    pub view: View,
}

fn path(app: &AppHandle) -> tauri::Result<PathBuf> {
    Ok(app.path().app_config_dir()?.join("window.json"))
}

pub fn load(app: &AppHandle) -> Settings {
    path(app)
        .ok()
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

pub fn save(app: &AppHandle, settings: &Settings) -> Result<(), Box<dyn std::error::Error>> {
    let path = path(app)?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    fs::write(path, serde_json::to_string_pretty(settings)?)?;
    Ok(())
}
