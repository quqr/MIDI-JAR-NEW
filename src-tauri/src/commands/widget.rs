//! 平台条件豁免：本文件的部分条目仅被桌面代码消费。
#![cfg_attr(not(desktop), allow(dead_code))]
use crate::state::{load_json, save_json, WidgetWindowState, WIDGET_STATE_FILE};
use serde::Deserialize;
use tauri::{AppHandle, Manager};
#[cfg(desktop)]
use tauri::{Emitter, WindowEvent};
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateWidgetParams {
    pub label: String,
    pub title: String,
    pub url: String,
    pub width: f64,
    pub height: f64,
    pub x: f64,
    pub y: f64,
    pub always_on_top: bool,
}
#[tauri::command]
pub async fn create_widget_window(app: AppHandle, params: CreateWidgetParams) -> Result<(), String> {
    {
        #[cfg(desktop)]
        {
            create_widget_window_desktop(app, params).await
        }
        #[cfg(not(desktop))]
        {
            let _ = (&app, params);
            Err("widget 窗口仅在桌面端可用".into())
        }
    }
}
/// 桌面实现：多窗口（WebviewWindowBuilder）在移动端不可用。
#[cfg(desktop)]
async fn create_widget_window_desktop(
    app: AppHandle,
    params: CreateWidgetParams,
) -> Result<(), String> {
    use tauri::{WebviewUrl, WebviewWindowBuilder};
    let CreateWidgetParams {
        label,
        title,
        url,
        width,
        height,
        x,
        y,
        always_on_top,
    } = params;
    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }
    let win = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App(url.into()))
        .title(&title)
        .inner_size(width, height)
        .position(x, y)
        .always_on_top(always_on_top)
        .decorations(false)
        .resizable(true)
        .min_inner_size(200.0, 150.0)
        .shadow(false)
        .visible(true)
        .build()
        .map_err(|e| e.to_string())?;
    let app_handle = app.clone();
    let label_clone = label.clone();
    win.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { .. } = event {
            let _ = app_handle.emit("widget:closed", &label_clone);
        }
    });
    Ok(())
}
#[tauri::command]
pub fn close_widget_window(app: AppHandle, label: String) -> Result<(), String> {
    {
        #[cfg(desktop)]
        {
            if let Some(win) = app.get_webview_window(&label) {
                win.close().map_err(|e| e.to_string())?;
            }
            Ok(())
        }
        #[cfg(not(desktop))]
        {
            let _ = (&app, &label);
            Err("widget 窗口仅在桌面端可用".into())
        }
    }
}
#[tauri::command]
pub fn get_widget_states(app: AppHandle) -> Vec<WidgetWindowState> {
    load_json(&app, WIDGET_STATE_FILE).unwrap_or_default()
}
#[tauri::command]
pub fn save_widget_states(app: AppHandle, states: Vec<WidgetWindowState>) -> Result<(), String> {
    save_json(&app, WIDGET_STATE_FILE, &states)
}
#[tauri::command]
pub fn get_all_widget_windows(app: AppHandle) -> Vec<String> {
    app.webview_windows()
        .keys()
        .filter(|k| k.starts_with("widget-"))
        .cloned()
        .collect()
}
