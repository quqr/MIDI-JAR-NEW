use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter};
use super::scan::ScanCache;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(5);
const HEAVY_REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
const SCAN_REQUEST_TIMEOUT: Duration = Duration::from_secs(120);
const SHUTDOWN_TIMEOUT: Duration = Duration::from_secs(2);
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;
struct Bridge {
    child: Child,
}
static BRIDGE: Mutex<Option<Bridge>> = Mutex::new(None);
static CMD_TX: Mutex<Option<mpsc::Sender<String>>> = Mutex::new(None);
static NEXT_ID: AtomicU64 = AtomicU64::new(1);
static SPAWN_LOCK: Mutex<()> = Mutex::new(());
static PENDING: Mutex<Option<HashMap<u64, mpsc::SyncSender<Value>>>> = Mutex::new(None);
static SNAPSHOT: Mutex<Option<Value>> = Mutex::new(None);
static APP: OnceLock<AppHandle> = OnceLock::new();
pub fn init(app: AppHandle) {
    let _ = APP.set(app);
    *snapshot_slot() = Some(json!({
        "status": { "state": "empty", "message": null },
        "plugin": null,
    }));
}
fn snapshot_slot() -> std::sync::MutexGuard<'static, Option<Value>> {
    SNAPSHOT
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}
pub fn snapshot() -> Value {
    snapshot_slot()
        .clone()
        .unwrap_or_else(|| json!({ "status": { "state": "empty", "message": null }, "plugin": null }))
}
fn emit_status(status_payload: Value) {
    if let Some(app) = APP.get() {
        let _ = app.emit("vst:status", status_payload);
    }
}
fn write_line(stdin: &mut std::process::ChildStdin, line: &str) -> Result<(), String> {
    stdin
        .write_all(line.as_bytes())
        .and_then(|_| stdin.write_all(b"\n"))
        .and_then(|_| stdin.flush())
        .map_err(|e| format!("vst-host stdin write failed: {e}"))
}
fn ensure_child() -> Result<(), String> {
    if BRIDGE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .is_some()
    {
        return Ok(());
    }
    let _spawn_guard = SPAWN_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    if BRIDGE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .is_some()
    {
        return Ok(());
    }
    let exe = std::env::current_exe().map_err(|e| format!("cannot locate current exe: {e}"))?;
    let mut cmd = Command::new(&exe);
    cmd.arg("--vst-host")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = cmd.spawn().map_err(|e| format!("failed to spawn vst-host: {e}"))?;
    let stdin = child
        .stdin
        .take()
        .ok_or_else(|| "vst-host stdin unavailable".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "vst-host stdout unavailable".to_string())?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| "vst-host stderr unavailable".to_string())?;
    std::thread::spawn(move || {
        for line in BufReader::new(stderr).lines().map_while(Result::ok) {
            log::info!(target: "vst-host", "{line}");
        }
    });
    let (cmd_tx, cmd_rx) = mpsc::channel::<String>();
    std::thread::spawn(move || {
        let mut stdin = stdin;
        for line in cmd_rx.iter() {
            if write_line(&mut stdin, &line).is_err() {
                log::warn!("vst-host stdin writer stopped (pipe closed)");
                break;
            }
        }
    });
    std::thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            let Ok(msg) = serde_json::from_str::<Value>(&line) else {
                log::warn!(target: "vst-host", "unparseable stdout line: {line}");
                continue;
            };
            if let Some(id) = msg.get("id").and_then(Value::as_u64) {
                if let Some(pending) = PENDING
                    .lock()
                    .unwrap_or_else(|poisoned| poisoned.into_inner())
                    .as_mut()
                    .and_then(|map| map.remove(&id))
                {
                    let _ = pending.send(msg);
                }
            } else if let Some(event) = msg.get("event").and_then(Value::as_str) {
                match event {
                    "status" => {
                        if let Some(payload) = msg.get("payload") {
                            emit_status(payload.clone());
                        }
                    }
                    "snapshot" => {
                        if let Some(payload) = msg.get("payload") {
                            *snapshot_slot() = Some(payload.clone());
                            if let Some(status) = payload.get("status") {
                                emit_status(status.clone());
                            }
                        }
                    }
                    _ => {}
                }
            }
        }
        let crashed = {
            let mut slot = snapshot_slot();
            let was_running = slot
                .as_ref()
                .and_then(|s| s.get("status"))
                .and_then(|s| s.get("state"))
                .and_then(Value::as_str)
                .is_some_and(|state| state == "running");
            if was_running {
                *slot = Some(json!({
                    "status": {
                        "state": "error",
                        "message": "VST 插件进程已崩溃（vst-host exited unexpectedly）",
                    },
                    "plugin": null,
                }));
            }
            was_running
        };
        if crashed {
            log::warn!("vst-host process exited unexpectedly");
            if let Some(payload) = snapshot_slot()
                .as_ref()
                .and_then(|s| s.get("status"))
                .cloned()
            {
                emit_status(payload);
            }
        }
        if let Some(map) = PENDING
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .take()
        {
            for (_, pending) in map {
                let _ = pending.send(json!({
                    "ok": false,
                    "error": "vst-host process exited",
                }));
            }
        }
        *CMD_TX
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = None;
        let bridge = BRIDGE
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .take();
        if let Some(mut bridge) = bridge {
            let _ = bridge.child.wait();
        }
    });
    *BRIDGE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(Bridge { child });
    *CMD_TX
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(cmd_tx);
    let _ = request("snapshot", json!({}), REQUEST_TIMEOUT);
    Ok(())
}
fn request(cmd: &str, args: Value, timeout: Duration) -> Result<Value, String> {
    ensure_child()?;
    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    let mut msg = json!({ "id": id, "cmd": cmd });
    if let (Value::Object(dst), Value::Object(src)) = (&mut msg, args) {
        for (k, v) in src {
            dst.insert(k, v);
        }
    }
    let line = serde_json::to_string(&msg).map_err(|e| format!("serialize request: {e}"))?;
    let (tx, rx) = mpsc::sync_channel(1);
    PENDING
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .get_or_insert_with(HashMap::new)
        .insert(id, tx);
    let write_result = match CMD_TX
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .as_ref()
    {
        Some(sender) => sender
            .send(line)
            .map_err(|_| "vst-host command writer offline".to_string()),
        None => Err("vst-host not running".to_string()),
    };
    if let Err(e) = write_result {
        if let Some(map) = PENDING
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .as_mut()
        {
            map.remove(&id);
        }
        return Err(e);
    }
    let response = rx
        .recv_timeout(timeout)
        .map_err(|_| format!("vst-host did not answer '{cmd}' in time"))?;
    if response.get("ok").and_then(Value::as_bool) == Some(true) {
        Ok(response.get("result").cloned().unwrap_or(Value::Null))
    } else {
        Err(response
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("unknown vst-host error")
            .to_string())
    }
}
pub fn load(path: String, open_editor: bool) -> Result<(), String> {
    request(
        "load",
        json!({ "path": path, "openEditor": open_editor }),
        HEAVY_REQUEST_TIMEOUT,
    )
    .map(|_| ())
}
pub fn unload() -> Result<(), String> {
    let has_child = BRIDGE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .is_some();
    if !has_child {
        return Ok(());
    }
    request("unload", json!({}), REQUEST_TIMEOUT).map(|_| ())
}
pub fn open_editor() -> Result<(), String> {
    let has_child = BRIDGE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .is_some();
    if !has_child {
        return Err("no plugin loaded".to_string());
    }
    request("open_editor", json!({}), REQUEST_TIMEOUT).map(|_| ())
}
pub fn close_editor() -> Result<(), String> {
    let has_child = BRIDGE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .is_some();
    if !has_child {
        return Err("no plugin loaded".to_string());
    }
    request("close_editor", json!({}), REQUEST_TIMEOUT).map(|_| ())
}
pub fn send_midi(bytes: Vec<u8>) -> Result<(), String> {
    let line = serde_json::to_string(&json!({ "cmd": "send_midi", "bytes": bytes }))
        .map_err(|e| format!("serialize midi: {e}"))?;
    match CMD_TX
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .as_ref()
    {
        Some(sender) => sender
            .send(line)
            .map_err(|_| "vst-host midi writer offline".to_string()),
        None => Ok(()), // 子进程未运行：无插件可发声，静默丢弃
    }
}
pub fn introspect(paths: Vec<String>) -> Result<ScanCache, String> {
    let value = request("scan", json!({ "paths": paths }), SCAN_REQUEST_TIMEOUT)?;
    serde_json::from_value(value).map_err(|e| format!("invalid scan result: {e}"))
}
pub fn shutdown() {
    let has_child = BRIDGE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .is_some();
    if has_child
        && let Err(e) = request("shutdown", json!({}), SHUTDOWN_TIMEOUT)
    {
        log::debug!("vst-host graceful shutdown failed ({e}); killing");
    }
    *CMD_TX
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = None;
    if let Some(mut bridge) = BRIDGE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .take()
    {
        let _ = bridge.child.kill();
        let _ = bridge.child.wait();
    }
}
