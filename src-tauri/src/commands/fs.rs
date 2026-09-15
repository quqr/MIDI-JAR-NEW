use crate::state::resolve_within;
use std::fs;
use tauri::{AppHandle, Manager};
#[tauri::command]
pub fn read_file(file_path: String, app: AppHandle) -> Result<String, String> {
    let allowed_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let resolved = resolve_within(&allowed_dir, &file_path)?;
    fs::read_to_string(&resolved).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn write_file(file_path: String, content: String, app: AppHandle) -> Result<(), String> {
    let allowed_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let resolved = resolve_within(&allowed_dir, &file_path)?;
    fs::write(&resolved, content).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn write_temp_file(request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let bytes = match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => bytes.clone(),
        _ => return Err("write_temp_file: expected raw binary body".into()),
    };
    let tmp_dir = std::env::temp_dir();
    let unique = format!(
        "midi-jar-write-{}-{}.bin",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(|e| e.to_string())?
            .as_nanos()
    );
    let dest = tmp_dir.join(unique);
    let dest2 = dest.clone();
    tauri::async_runtime::spawn_blocking(move || fs::write(dest2, bytes).map_err(|e| e.to_string()))
        .await
        .map_err(|e| format!("write_temp_file task failed: {e}"))??;
    Ok(dest.to_string_lossy().into_owned())
}
#[tauri::command]
pub async fn move_file(from: String, to: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let from = std::path::PathBuf::from(&from);
        let to = std::path::PathBuf::from(&to);
        if let Some(parent) = to.parent() {
            let _ = fs::create_dir_all(parent);
        }
        match fs::rename(&from, &to) {
            Ok(()) => Ok(()),
            Err(_) => {
                fs::copy(&from, &to).map_err(|e| e.to_string())?;
                fs::remove_file(&from).map_err(|e| e.to_string())
            }
        }
    })
    .await
    .map_err(|e| format!("move_file task failed: {e}"))?
}
