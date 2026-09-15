use log::{Level, LevelFilter, Metadata, Record};
use std::io::Write;
use std::sync::{Arc, LazyLock, Mutex};
use tauri::{AppHandle, Emitter};
pub struct TauriLogSink {
    app_handle: Option<Arc<AppHandle>>,
}
impl TauriLogSink {
    pub fn new() -> Self {
        Self { app_handle: None }
    }
    pub fn set_app_handle(&mut self, app_handle: Arc<AppHandle>) {
        self.app_handle = Some(app_handle);
    }
}
impl log::Log for TauriLogSink {
    fn enabled(&self, metadata: &Metadata) -> bool {
        let level = if cfg!(debug_assertions) {
            LevelFilter::Debug
        } else {
            LevelFilter::Warn
        };
        metadata.level() <= level
    }
    fn log(&self, record: &Record) {
        if !self.enabled(record.metadata()) {
            return;
        }
        self.log_to_console(record);
        if let Some(app_handle) = &self.app_handle {
            self.log_to_frontend(record, app_handle);
        }
    }
    fn flush(&self) {
        let _ = std::io::stderr().flush();
    }
}
impl TauriLogSink {
    fn log_to_console(&self, record: &Record) {
        let level = record.level();
        let args = record.args();
        let color = match level {
            Level::Error => "\x1b[31m",   // 红色
            Level::Warn => "\x1b[33m",    // 黄色
            Level::Info => "\x1b[32m",    // 绿色
            Level::Debug => "\x1b[36m",   // 青色
            Level::Trace => "\x1b[90m",   // 灰色
        };
        let reset = "\x1b[0m";
        let module = record.module_path().unwrap_or("unknown");
        let file = record.file().unwrap_or("unknown");
        let line = record.line().unwrap_or(0);
        let output = if cfg!(debug_assertions) {
            format!(
                "{}[{} {}:{}:{}]{} {}",
                color, level, module, file, line, reset, args
            )
        } else {
            format!("{}[{}]{} {}", color, level, reset, args)
        };
        let _ = writeln!(std::io::stderr(), "{}", output);
    }
    fn log_to_frontend(&self, record: &Record, app_handle: &AppHandle) {
        let log_data = serde_json::json!({
            "level": record.level().to_string(),
            "message": format!("{}", record.args()),
            "module": record.module_path().unwrap_or("unknown"),
        });
        let _ = app_handle.emit("rust:log", log_data.to_string());
    }
}
struct LoggerWrapper {
    inner: Mutex<TauriLogSink>,
}
impl log::Log for LoggerWrapper {
    fn enabled(&self, metadata: &Metadata) -> bool {
        self.inner.lock().unwrap().enabled(metadata)
    }
    fn log(&self, record: &Record) {
        self.inner.lock().unwrap().log(record);
    }
    fn flush(&self) {
        self.inner.lock().unwrap().flush();
    }
}
static LOGGER: LazyLock<LoggerWrapper> = LazyLock::new(|| LoggerWrapper {
    inner: Mutex::new(TauriLogSink::new()),
});
pub fn init_logger() {
    log::set_logger(&*LOGGER)
        .map(|()| {
            let level = if cfg!(debug_assertions) {
                LevelFilter::Debug
            } else {
                LevelFilter::Warn
            };
            log::set_max_level(level)
        })
        .expect("Failed to set Tauri log sink");
}
pub fn set_app_handle(app_handle: Arc<AppHandle>) {
    LOGGER.inner.lock().unwrap().set_app_handle(app_handle);
}