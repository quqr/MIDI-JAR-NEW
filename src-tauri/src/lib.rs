mod commands;
mod midi;
mod state;
mod tauri_log_sink;
// VST 宿主依赖 vst3-host（桌面专属 crate）：桌面走真实实现，
// 移动端挂载同路径的占位模块，命令层签名保持一致。
#[cfg(desktop)]
mod vst;
#[cfg(not(desktop))]
#[path = "vst/stub.rs"]
mod vst;
// 窗口状态持久化（位置/尺寸/最大化）只对桌面窗口有意义。
#[cfg(desktop)]
mod window_setup;
use midi::MidiManager;
use state::{with_midi_write, AppState};
#[cfg(desktop)]
use state::{WINDOW_STATE_FILE, WindowState, load_json, save_json};
use tauri::{Emitter, Manager, RunEvent};
#[cfg(desktop)]
use tauri::WindowEvent;

/// 桌面专属的窗口配置：无边框、位置/尺寸记忆、最大化事件广播。
#[cfg(desktop)]
fn configure_desktop_window(
    app_handle: &tauri::AppHandle,
    app: &tauri::App,
) -> Result<(), Box<dyn std::error::Error>> {
    use std::sync::atomic::{AtomicBool, Ordering};
    let window = app
        .get_webview_window("main")
        .ok_or("no main window")?;
    let _ = window.set_decorations(false);
    #[cfg(debug_assertions)]
    window_setup::spawn_dev_port_redirect(&window);
    window_setup::spawn_debounced_window_state_saver(app_handle, &window);
    let last_maximized = AtomicBool::new(window.is_maximized().unwrap_or(false));
    let emit_handle = app_handle.clone();
    let max_window = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Resized(_) = event {
            let now = max_window.is_maximized().unwrap_or(false);
            if last_maximized.swap(now, Ordering::Relaxed) != now {
                let _ = emit_handle.emit("window:on-maximized-changed", now);
            }
        }
    });
    if load_json::<WindowState>(app_handle, WINDOW_STATE_FILE)
        .map(|s| s.is_maximized)
        .unwrap_or(false)
    {
        let _ = window.maximize();
    }
    Ok(())
}

pub fn run() {
    tauri_log_sink::init_logger();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_handle = app.handle().clone();
            tauri_log_sink::set_app_handle(std::sync::Arc::new(app_handle.clone()));
            let midi_manager = MidiManager::new(app_handle.clone());
            app.manage(AppState::new(midi_manager));
            vst::init(app_handle.clone());
            #[cfg(desktop)]
            configure_desktop_window(&app_handle, app)?;
            let _ = app_handle.emit("app:on-ready", ());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_version,
            commands::get_platform,
            commands::is_maximized,
            commands::set_always_on_top,
            commands::open_file_dialog,
            commands::open_directory_dialog,
            commands::save_file_dialog,
            commands::read_file,
            commands::read_file_bytes,
            commands::write_temp_file,
            commands::move_file,
            commands::open_external,
            commands::create_widget_window,
            commands::close_widget_window,
            commands::get_widget_states,
            commands::save_widget_states,
            commands::get_all_widget_windows,
            commands::refresh_devices,
            commands::clear_routes,
            commands::add_route,
            commands::delete_route,
            commands::sync_routes,
            commands::get_inputs,
            commands::get_outputs,
            commands::get_wires,
            commands::is_virtual_port_supported,
            commands::create_virtual_input,
            commands::create_virtual_output,
            commands::delete_virtual_input,
            commands::delete_virtual_output,
            commands::get_virtual_inputs,
            commands::get_virtual_outputs,
            commands::scan_vst_plugins,
            commands::get_vst_scan_cache,
            commands::add_vst_scan_path,
            commands::remove_vst_scan_path,
            commands::restore_vst_scan_paths,
            commands::load_vst_plugin,
            commands::unload_vst_plugin,
            commands::send_vst_midi,
            commands::open_vst_editor,
            commands::close_vst_editor,
            commands::get_vst_status,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if let RunEvent::ExitRequested { .. } = event {
                #[cfg(desktop)]
                save_desktop_window_state(app_handle);
                let _ = with_midi_write(app_handle, |m| m.stop_refresh_loop());
                vst::shutdown();
                let _ = app_handle.emit("app:on-before-quit", ());
            }
        });
}

#[cfg(desktop)]
fn save_desktop_window_state(app_handle: &tauri::AppHandle) {
    if let Some(window) = app_handle.get_webview_window("main") {
        let state = WindowState::from_window(&window);
        let _ = save_json(app_handle, WINDOW_STATE_FILE, &state);
    }
}

pub fn run_vst_host() {
    vst::run_host();
}
