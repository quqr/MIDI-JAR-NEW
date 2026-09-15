use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use serde_json::{Value, json};
use super::host::{EDITOR_SERVICE_INTERVAL_MS, VstManager, service_editor_once};
use super::scan::introspect_plugins;
#[cfg(windows)]
mod win_pump {
    use std::ptr;
    use winapi::um::winuser::{DispatchMessageW, MSG, PeekMessageW, TranslateMessage, PM_REMOVE};
    pub(crate) fn pump() {
        unsafe {
            let mut msg: MSG = std::mem::zeroed();
            while PeekMessageW(&mut msg, ptr::null_mut(), 0, 0, PM_REMOVE) != 0 {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
        }
    }
}
type StdoutLock = Mutex<()>;
pub(crate) fn run() {
    init_stderr_logger();
    let stdout_guard: Arc<StdoutLock> = Arc::new(Mutex::new(()));
    let (tx, rx) = mpsc::channel::<Value>();
    std::thread::spawn(move || {
        for line in BufReader::new(std::io::stdin())
            .lines()
            .map_while(Result::ok)
        {
            if line.trim().is_empty() {
                continue;
            }
            match serde_json::from_str::<Value>(&line) {
                Ok(msg) => {
                    if tx.send(msg).is_err() {
                        return;
                    }
                }
                Err(e) => {
                    log::warn!("vst-host: unparseable stdin line ({e}): {line}");
                }
            }
        }
        std::process::exit(0);
    });
    let mut mgr = VstManager::new();
    loop {
        #[cfg(windows)]
        win_pump::pump();
        let request = rx
            .recv_timeout(Duration::from_millis(EDITOR_SERVICE_INTERVAL_MS))
            .ok();
        if let Some(msg) = request {
            if handle_request(&mut mgr, &msg, &stdout_guard) == FlowControl::Shutdown {
                mgr.shutdown();
                return;
            }
        }
        if service_editor_once(&mut mgr) {
            send_event(&stdout_guard, "snapshot", &snapshot_value(&mgr));
        }
        #[cfg(windows)]
        win_pump::pump();
    }
}
#[derive(PartialEq)]
enum FlowControl {
    Continue,
    Shutdown,
}
fn handle_request(mgr: &mut VstManager, msg: &Value, stdout: &Arc<StdoutLock>) -> FlowControl {
    let cmd = msg.get("cmd").and_then(Value::as_str).unwrap_or("");
    let id = msg.get("id").and_then(Value::as_u64);
    let result: Result<Value, String> = match cmd {
        "load" => {
            let path = msg
                .get("path")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            let open_editor = msg
                .get("openEditor")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            mgr.load(&path, open_editor).map(|_| Value::Null)
        }
        "unload" => {
            mgr.unload();
            Ok(Value::Null)
        }
        "open_editor" => mgr.open_editor().map(|_| Value::Null),
        "close_editor" => mgr.close_editor().map(|_| Value::Null),
        "send_midi" => {
            if let Some(bytes) = msg.get("bytes").and_then(Value::as_array) {
                let bytes: Vec<u8> = bytes
                    .iter()
                    .filter_map(Value::as_u64)
                    .map(|b| b as u8)
                    .collect();
                if let Err(e) = mgr.send_midi(&bytes) {
                    log::debug!("vst-host: send_midi failed: {e}");
                }
            }
            return FlowControl::Continue;
        }
        "snapshot" => Ok(snapshot_value(mgr)),
        "scan" => {
            let paths: Vec<PathBuf> = msg
                .get("paths")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .filter_map(Value::as_str)
                        .map(PathBuf::from)
                        .collect()
                })
                .unwrap_or_default();
            let stdout = std::sync::Arc::clone(stdout);
            log::info!("vst-host: scan started ({} paths, background thread)", paths.len());
            std::thread::spawn(move || {
                let result = serde_json::to_value(introspect_plugins(&paths))
                    .map_err(|e| format!("serialize scan result: {e}"));
                respond(&stdout, id, result);
                log::info!("vst-host: scan finished");
            });
            return FlowControl::Continue;
        }
        "shutdown" => {
            respond(stdout, id, Ok(Value::Null));
            return FlowControl::Shutdown;
        }
        other => Err(format!("unknown command '{other}'")),
    };
    respond(stdout, id, result);
    send_event(stdout, "snapshot", &snapshot_value(mgr));
    FlowControl::Continue
}
fn snapshot_value(mgr: &VstManager) -> Value {
    json!({
        "status": mgr.status().to_payload(),
        "plugin": mgr.current_info(),
    })
}
fn respond(stdout: &Arc<StdoutLock>, id: Option<u64>, result: Result<Value, String>) {
    let Some(id) = id else {
        log::warn!("vst-host: response without request id dropped");
        return;
    };
    let line = match result {
        Ok(value) => json!({ "id": id, "ok": true, "result": value }),
        Err(error) => json!({ "id": id, "ok": false, "error": error }),
    };
    let _guard = stdout.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let _ = writeln!(std::io::stdout(), "{line}");
    let _ = std::io::stdout().flush();
}
fn send_event(stdout: &Arc<StdoutLock>, event: &str, payload: &Value) {
    let line = json!({ "event": event, "payload": payload });
    let _guard = stdout.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let _ = writeln!(std::io::stdout(), "{line}");
    let _ = std::io::stdout().flush();
}
fn init_stderr_logger() {
    struct StderrLogger;
    impl log::Log for StderrLogger {
        fn enabled(&self, metadata: &log::Metadata) -> bool {
            metadata.level() <= log::Level::Info
        }
        fn log(&self, record: &log::Record) {
            if self.enabled(record.metadata()) {
                eprintln!("[{}] {}", record.level(), record.args());
            }
        }
        fn flush(&self) {}
    }
    static LOGGER: StderrLogger = StderrLogger;
    let _ = log::set_logger(&LOGGER);
    log::set_max_level(log::LevelFilter::Info);
}
