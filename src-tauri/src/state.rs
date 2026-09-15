use crate::midi::MidiManager;
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::RwLock,
};
use tauri::{AppHandle, Manager};
pub(crate) const APP_DATA_SUBDIR: &str = "app-data";
pub(crate) const WINDOW_STATE_FILE: &str = "window-state.json";
pub(crate) const WIDGET_STATE_FILE: &str = "widget-state.json";
pub(crate) const DEFAULT_WIDTH: f64 = 1280.0;
pub(crate) const DEFAULT_HEIGHT: f64 = 720.0;
pub(crate) struct AppState {
    midi: RwLock<MidiManager>,
}
impl AppState {
    pub(crate) fn new(midi: MidiManager) -> Self {
        Self {
            midi: RwLock::new(midi),
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub(crate) struct WindowState {
    pub(crate) x: Option<f64>,
    pub(crate) y: Option<f64>,
    pub(crate) width: Option<f64>,
    pub(crate) height: Option<f64>,
    pub(crate) is_maximized: bool,
}
impl Default for WindowState {
    fn default() -> Self {
        Self {
            x: None,
            y: None,
            width: Some(DEFAULT_WIDTH),
            height: Some(DEFAULT_HEIGHT),
            is_maximized: false,
        }
    }
}
impl WindowState {
    pub(crate) fn from_window(window: &tauri::WebviewWindow) -> Self {
        let position = window.outer_position().ok();
        let size = window.inner_size().ok();
        Self {
            x: position.map(|p| p.x as f64),
            y: position.map(|p| p.y as f64),
            width: size.map(|s| s.width as f64),
            height: size.map(|s| s.height as f64),
            is_maximized: window.is_maximized().unwrap_or(false),
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub(crate) struct WidgetWindowState {
    pub(crate) id: String,
    pub(crate) widget_type: String,
    pub(crate) module_id: String,
    pub(crate) label: String,
    pub(crate) x: f64,
    pub(crate) y: f64,
    pub(crate) width: f64,
    pub(crate) height: f64,
    pub(crate) is_maximized: bool,
    pub(crate) opacity: f64,
    pub(crate) always_on_top: bool,
    pub(crate) auto_hide: bool,
    pub(crate) position_locked: bool,
}
pub(crate) fn state_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("failed to resolve app data dir: {e}"))?
        .join(APP_DATA_SUBDIR);
    fs::create_dir_all(&dir).map_err(|e| format!("failed to create app data dir: {e}"))?;
    Ok(dir)
}
pub(crate) fn load_json<T: DeserializeOwned>(app: &AppHandle, file_name: &str) -> Option<T> {
    let path = state_dir(app).ok()?.join(file_name);
    let content = fs::read_to_string(path).ok()?;
    serde_json::from_str(&content).ok()
}
pub(crate) fn save_json<T: Serialize>(
    app: &AppHandle,
    file_name: &str,
    value: &T,
) -> Result<(), String> {
    let path = state_dir(app)?.join(file_name);
    let content = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    fs::write(path, content).map_err(|e| e.to_string())
}
pub(crate) fn resolve_within(app_data: &Path, target: &str) -> Result<PathBuf, String> {
    let rel = Path::new(target);
    if rel.is_absolute() {
        return Err("absolute paths are not allowed".into());
    }
    if rel
        .components()
        .any(|c| matches!(c, std::path::Component::ParentDir))
    {
        return Err("path traversal is not allowed".into());
    }
    Ok(app_data.join(rel))
}
pub(crate) fn with_midi_read<R>(
    app: &AppHandle,
    f: impl FnOnce(&MidiManager) -> R,
) -> Result<R, String> {
    let state: tauri::State<'_, AppState> = app.state();
    let midi = state
        .midi
        .read()
        .map_err(|_| "midi manager lock poisoned".to_string())?;
    Ok(f(&midi))
}
pub(crate) fn with_midi_write<R>(
    app: &AppHandle,
    f: impl FnOnce(&mut MidiManager) -> R,
) -> Result<R, String> {
    let state: tauri::State<'_, AppState> = app.state();
    let mut midi = state
        .midi
        .write()
        .map_err(|_| "midi manager lock poisoned".to_string())?;
    Ok(f(&mut midi))
}
