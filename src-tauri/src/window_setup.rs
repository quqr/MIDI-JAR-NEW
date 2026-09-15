use crate::state::{save_json, WindowState, WINDOW_STATE_FILE};
use std::time::Duration;
use tauri::{AppHandle, WindowEvent};
pub(crate) fn spawn_debounced_window_state_saver(app: &AppHandle, window: &tauri::WebviewWindow) {
    use std::sync::mpsc;
    const DEBOUNCE: Duration = Duration::from_millis(300);
    let (tx, rx) = mpsc::channel::<()>();
    let app = app.clone();
    let save_window = window.clone();
    std::thread::spawn(move || {
        while rx.recv().is_ok() {
            while rx.recv_timeout(DEBOUNCE).is_ok() {}
            let state = WindowState::from_window(&save_window);
            let _ = save_json(&app, WINDOW_STATE_FILE, &state);
        }
    });
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Resized(_) | WindowEvent::Moved(_)) {
            let _ = tx.send(());
        }
    });
}
#[cfg(debug_assertions)]
pub(crate) fn spawn_dev_port_redirect(window: &tauri::WebviewWindow) {
    use std::fs;
    const CONFIGURED_PORT: u16 = 5173;
    const POLL_TIMES: u32 = 100;
    const POLL_INTERVAL: Duration = Duration::from_millis(100);
    let Ok(cwd) = std::env::current_dir() else {
        return;
    };
    let port_path = cwd.join("src-tauri").join("dev-server-port");
    let win = window.clone();
    std::thread::spawn(move || {
        for _ in 0..POLL_TIMES {
            if let Ok(s) = fs::read_to_string(&port_path)
                && let Ok(port) = s.trim().parse::<u16>()
            {
                if port != CONFIGURED_PORT
                    && let Ok(url) = tauri::Url::parse(&format!("http://localhost:{port}"))
                {
                    let _ = win.navigate(url);
                }
                break;
            }
            std::thread::sleep(POLL_INTERVAL);
        }
    });
}
