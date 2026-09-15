use serde::Serialize;
use tauri::{AppHandle, Emitter};
use crate::vst;
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ScanProgress {
    phase: &'static str,
    count: usize,
}
#[tauri::command]
pub async fn scan_vst_plugins(app: AppHandle) -> Result<vst::ScanCache, String> {
    let handle = app.clone();
    let _ = handle.emit(
        "vst:scan-progress",
        ScanProgress {
            phase: "started",
            count: 0,
        },
    );
    let cache = tauri::async_runtime::spawn_blocking(vst::scan_plugins)
        .await
        .map_err(|e| format!("scan task failed: {e}"))?;
    let _ = handle.emit(
        "vst:scan-progress",
        ScanProgress {
            phase: "done",
            count: cache.plugins.len(),
        },
    );
    Ok(cache)
}
#[tauri::command]
pub fn get_vst_scan_cache() -> Option<vst::ScanCache> {
    vst::cached_scan()
}
#[tauri::command]
pub fn add_vst_scan_path(path: String) -> Vec<String> {
    vst::add_scan_path(path)
}
#[tauri::command]
pub fn remove_vst_scan_path(path: String) -> Vec<String> {
    vst::remove_scan_path(&path)
}
#[tauri::command]
pub fn restore_vst_scan_paths(paths: Vec<String>) -> Vec<String> {
    vst::restore_extra_paths(paths);
    vst::effective_scan_paths()
        .iter()
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}
#[tauri::command]
pub async fn load_vst_plugin(path: String, open_editor: bool) -> Result<(), String> {
    vst::load(path, open_editor)
}
#[tauri::command]
pub async fn unload_vst_plugin() -> Result<(), String> {
    vst::unload()
}
#[tauri::command]
pub async fn send_vst_midi(bytes: Vec<u8>) -> Result<(), String> {
    vst::send_midi(bytes)
}
#[tauri::command]
pub async fn open_vst_editor() -> Result<(), String> {
    vst::open_editor()
}
#[tauri::command]
pub async fn close_vst_editor() -> Result<(), String> {
    vst::close_editor()
}
#[tauri::command]
pub fn get_vst_status() -> VstSnapshot {
    VstSnapshot {
        snapshot: vst::snapshot(),
    }
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VstSnapshot {
    #[serde(flatten)]
    snapshot: serde_json::Value,
}
