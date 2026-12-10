//! 移动端（Android/iOS）VST 占位模块。
//!
//! vst3-host 与 VST3 插件宿主在移动平台不可用（无宿主音频栈、无窗口消息泵、
//! 插件本身不面向移动平台编译）。本模块保持与桌面 vst 相同的公共 API，
//! 命令层（commands/vst.rs）无需感知平台差异；扫描类接口返回空结果，
//! 加载类接口返回明确错误，前端按平台隐藏 /vst 页面。

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::path::PathBuf;
use tauri::AppHandle;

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

const UNSUPPORTED: &str = "VST 仅在桌面端可用";

fn empty_cache() -> ScanCache {
    ScanCache {
        paths: Vec::new(),
        plugins: Vec::new(),
        skipped: Vec::new(),
        error: Some(UNSUPPORTED.into()),
        scanned_at: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0),
    }
}

pub fn scan_plugins() -> ScanCache {
    empty_cache()
}
pub fn cached_scan() -> Option<ScanCache> {
    None
}
pub fn add_scan_path(_path: String) -> Vec<String> {
    Vec::new()
}
pub fn remove_scan_path(_path: &str) -> Vec<String> {
    Vec::new()
}
pub fn restore_extra_paths(_paths: Vec<String>) {}
pub fn effective_scan_paths() -> Vec<PathBuf> {
    Vec::new()
}

pub fn load(_path: String, _open_editor: bool) -> Result<(), String> {
    Err(UNSUPPORTED.into())
}
pub fn unload() -> Result<(), String> {
    Err(UNSUPPORTED.into())
}
pub fn send_midi(_bytes: Vec<u8>) -> Result<(), String> {
    Err(UNSUPPORTED.into())
}
pub fn open_editor() -> Result<(), String> {
    Err(UNSUPPORTED.into())
}
pub fn close_editor() -> Result<(), String> {
    Err(UNSUPPORTED.into())
}
pub fn snapshot() -> Value {
    json!({ "status": { "state": "empty", "message": UNSUPPORTED } })
}

pub fn init(_app: AppHandle) {}
pub fn shutdown() {}
pub fn run_host() {}
