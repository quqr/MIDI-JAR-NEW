use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use serde::{Deserialize, Serialize};
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannedPlugin {
    pub path: String,
    pub name: String,
    pub vendor: String,
    pub version: String,
    pub category: String,
    pub uid: String,
    pub audio_inputs: u32,
    pub audio_outputs: u32,
    pub has_midi_input: bool,
    pub has_midi_output: bool,
    pub has_gui: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkippedPlugin {
    pub path: String,
    pub reason: String,
    pub detail: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanCache {
    pub paths: Vec<String>,
    pub plugins: Vec<ScannedPlugin>,
    pub skipped: Vec<SkippedPlugin>,
    pub error: Option<String>,
    pub scanned_at: u64,
}
static SCAN_CACHE: Mutex<Option<ScanCache>> = Mutex::new(None);
static EXTRA_PATHS: Mutex<Vec<String>> = Mutex::new(Vec::new());
fn path_string(path: &std::path::Path) -> String {
    path.to_string_lossy().into_owned()
}
fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}
fn to_scanned_plugin(info: &vst3_host::DetailedPluginInfo) -> ScannedPlugin {
    ScannedPlugin {
        path: path_string(&info.info.path),
        name: info.info.name.clone(),
        vendor: if info.factory.vendor.is_empty() {
            info.info.vendor.clone()
        } else {
            info.factory.vendor.clone()
        },
        version: info.info.version.clone(),
        category: info.info.category.clone(),
        uid: info.info.uid.clone(),
        audio_inputs: info.info.audio_inputs,
        audio_outputs: info.info.audio_outputs,
        has_midi_input: info.info.has_midi_input,
        has_midi_output: info.info.has_midi_output,
        has_gui: info.info.has_gui,
    }
}
pub fn effective_scan_paths() -> Vec<PathBuf> {
    let mut paths: Vec<PathBuf> = vst3_host::discovery::scan_standard_paths();
    if let Ok(extra) = EXTRA_PATHS.lock() {
        for path in extra.iter() {
            paths.push(PathBuf::from(path));
        }
    }
    let mut seen = std::collections::HashSet::new();
    paths.retain(|path| seen.insert(path_string(path)));
    paths
}
pub fn introspect_plugins(paths: &[PathBuf]) -> ScanCache {
    let mut plugins = Vec::new();
    let mut skipped = Vec::new();
    for path in paths {
        match vst3_host::get_detailed_plugin_info(path) {
            Ok(info) => plugins.push(to_scanned_plugin(&info)),
            Err(e) => {
                let detail = e.to_string();
                log::warn!("Skipping plugin {}: {detail}", path.display());
                skipped.push(SkippedPlugin {
                    path: path_string(path),
                    reason: "failed".to_string(),
                    detail: Some(detail),
                });
            }
        }
    }
    ScanCache {
        paths: paths.iter().map(|p| path_string(p)).collect(),
        plugins,
        skipped,
        error: None,
        scanned_at: now_millis(),
    }
}
pub fn scan_plugins() -> ScanCache {
    let paths = effective_scan_paths();
    let (plugin_paths, error) = match vst3_host::discovery::scan_directories(&paths) {
        Ok(found) => (found, None),
        Err(e) => {
            let message = format!("failed to enumerate plugins: {e}");
            log::warn!("VST scan could not enumerate directories: {message}");
            (Vec::new(), Some(message))
        }
    };
    let mut cache = match super::bridge::introspect(
        plugin_paths.iter().map(|p| path_string(p)).collect(),
    ) {
        Ok(mut c) => {
            c.paths = paths.iter().map(|p| path_string(p)).collect();
            c.error = error;
            c
        }
        Err(e) => {
            log::warn!("VST scan could not reach vst-host process: {e}");
            ScanCache {
                paths: paths.iter().map(|p| path_string(p)).collect(),
                plugins: Vec::new(),
                skipped: Vec::new(),
                error: Some(format!("vst host process unavailable: {e}")),
                scanned_at: now_millis(),
            }
        }
    };
    cache.scanned_at = now_millis();
    if let Ok(mut guard) = SCAN_CACHE.lock() {
        *guard = Some(cache.clone());
    }
    cache
}
pub fn cached_scan() -> Option<ScanCache> {
    SCAN_CACHE.lock().ok().and_then(|guard| guard.clone())
}
pub fn add_scan_path(path: String) -> Vec<String> {
    if let Ok(mut extra) = EXTRA_PATHS.lock() {
        if !extra.iter().any(|existing| existing == &path) {
            extra.push(path);
        }
    }
    effective_scan_paths()
        .iter()
        .map(|p| path_string(p))
        .collect()
}
pub fn remove_scan_path(path: &str) -> Vec<String> {
    if let Ok(mut extra) = EXTRA_PATHS.lock() {
        extra.retain(|existing| existing != path);
    }
    effective_scan_paths()
        .iter()
        .map(|p| path_string(p))
        .collect()
}
pub fn restore_extra_paths(paths: Vec<String>) {
    if let Ok(mut extra) = EXTRA_PATHS.lock() {
        *extra = paths;
    }
}
