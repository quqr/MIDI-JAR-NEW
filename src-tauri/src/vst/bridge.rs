use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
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
/// 主动退出流程中（shutdown() 已发出）子进程退出不算崩溃
static SHUTDOWN_REQUESTED: AtomicBool = AtomicBool::new(false);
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
fn pending_slot() -> std::sync::MutexGuard<'static, Option<HashMap<u64, mpsc::SyncSender<Value>>>> {
    PENDING.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}
/// 从 pending 表移除请求：超时、写失败、响应到达都走这里
fn remove_pending(id: u64) {
    if let Some(map) = pending_slot().as_mut() {
        map.remove(&id);
    }
}
/// 取出并移除 pending 请求；找不到（已超时/取消）时返回 None，迟到响应据此丢弃
fn take_pending(id: u64) -> Option<mpsc::SyncSender<Value>> {
    pending_slot().as_mut().and_then(|map| map.remove(&id))
}
/// 把桥接层错误写入快照状态并广播给前端，让 UI 能显示 error 而不是只写日志
fn report_bridge_error(message: &str) {
    {
        let mut slot = snapshot_slot();
        *slot = Some(json!({
            "status": { "state": "error", "message": message },
            "plugin": null,
        }));
    }
    emit_status(json!({ "state": "error", "message": message }));
}
/// 子进程退出（stdout EOF）后的错误上报：非主动 shutdown 一律进入 error 并通知前端
fn report_child_exit() {
    if !SHUTDOWN_REQUESTED.load(Ordering::SeqCst) {
        log::warn!("vst-host process exited unexpectedly");
        report_bridge_error("VST 插件进程已崩溃（vst-host exited unexpectedly）");
    }
}
fn wait_for_response(
    rx: &mpsc::Receiver<Value>,
    timeout: Duration,
    id: u64,
    cmd: &str,
) -> Result<Value, String> {
    match rx.recv_timeout(timeout) {
        Ok(response) => Ok(response),
        Err(_) => {
            // 超时后立即清理 pending，迟到响应因 id 不存在被丢弃，pending 不会持续增长
            remove_pending(id);
            let message = format!("vst-host did not answer '{cmd}' in time");
            if cmd != "shutdown" {
                report_bridge_error(&message);
            }
            Err(message)
        }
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
                // 迟到响应：请求已因超时从 pending 移除，take_pending 返回 None 直接忽略
                if let Some(pending) = take_pending(id) {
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
        // 非主动 shutdown 的退出都视为崩溃：无论退出前状态如何都进入 error 并通知前端
        report_child_exit();
        if let Some(map) = pending_slot().take() {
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
    pending_slot()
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
        remove_pending(id);
        return Err(e);
    }
    let response = wait_for_response(&rx, timeout, id, cmd)?;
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
    // 标记主动退出，避免子进程正常结束被误报为崩溃
    SHUTDOWN_REQUESTED.store(true, Ordering::SeqCst);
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

#[cfg(test)]
mod tests {
    use super::*;
    /// 串行化会触碰全局 PENDING/SNAPSHOT 的用例
    static TEST_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn timeouts_clean_pending_and_late_responses_are_dropped() {
        let _guard = TEST_LOCK
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        // 连续 100 次超时：每次都在 wait_for_response 内移除 pending，表不会增长
        for id in 1..=100u64 {
            let (tx, rx) = mpsc::sync_channel(1);
            pending_slot().get_or_insert_with(HashMap::new).insert(id, tx);
            let result = wait_for_response(&rx, Duration::from_millis(1), id, "snapshot");
            assert!(result.is_err());
            assert!(
                pending_slot().as_ref().is_none_or(|map| !map.contains_key(&id)),
                "pending 中的 {id} 应在超时后移除"
            );
            // 未发送过的响应等价于迟到响应：id 已移除，take_pending 返回 None 被丢弃
            assert!(take_pending(id).is_none());
        }
        assert!(pending_slot().as_ref().is_none_or(|map| map.is_empty()));
        assert_eq!(
            snapshot()["status"]["state"],
            Value::String("error".to_string()),
            "超时后状态应进入 error 供 UI 显示"
        );
    }

    #[test]
    fn shutdown_timeout_does_not_report_error() {
        let _guard = TEST_LOCK
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        *snapshot_slot() = Some(json!({
            "status": { "state": "running", "message": null },
            "plugin": null,
        }));
        let id = 9_999u64;
        let (tx, rx) = mpsc::sync_channel(1);
        pending_slot().get_or_insert_with(HashMap::new).insert(id, tx);
        let result = wait_for_response(&rx, Duration::from_millis(1), id, "shutdown");
        assert!(result.is_err());
        assert!(pending_slot().as_ref().is_none_or(|map| map.is_empty()));
        assert_eq!(snapshot()["status"]["state"], Value::String("running".to_string()));
    }

    #[test]
    fn unexpected_child_exit_marks_error_even_when_idle() {
        let _guard = TEST_LOCK
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        SHUTDOWN_REQUESTED.store(false, Ordering::SeqCst);
        *snapshot_slot() = Some(json!({
            "status": { "state": "empty", "message": null },
            "plugin": null,
        }));
        report_child_exit();
        assert_eq!(
            snapshot()["status"]["state"],
            Value::String("error".to_string())
        );
        assert!(snapshot()["status"]["message"].is_string());
    }
}
