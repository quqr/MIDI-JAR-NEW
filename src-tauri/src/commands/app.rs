use crate::state::WindowState;
use tauri::AppHandle;
#[tauri::command]
pub fn get_app_version(app: AppHandle) -> String {
    app.config().version.clone().unwrap_or_default()
}
#[tauri::command]
pub fn get_platform() -> String {
    std::env::consts::OS.to_string()
}
#[tauri::command]
pub fn is_maximized(window: tauri::WebviewWindow) -> Result<bool, String> {
    window.is_maximized().map_err(|e| e.to_string())
}
#[tauri::command]
pub fn get_window_state(window: tauri::WebviewWindow) -> WindowState {
    WindowState::from_window(&window)
}
#[tauri::command]
pub fn set_always_on_top(window: tauri::WebviewWindow, flag: bool) -> Result<bool, String> {
    window.set_always_on_top(flag).map_err(|e| e.to_string())?;
    Ok(window.is_always_on_top().unwrap_or(false))
}
#[tauri::command]
pub async fn open_external(url: String, app: AppHandle) -> Result<(), String> {
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("access denied: only http:// and https:// URLs are allowed".into());
    }
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_url(url, None::<String>)
        .map_err(|e| e.to_string())
}
