//! 平台条件豁免：本文件的部分条目仅被桌面代码消费。
#![cfg_attr(not(desktop), allow(dead_code))]
use tauri::AppHandle;
#[derive(serde::Deserialize)]
pub struct DialogFilter {
    pub name: String,
    pub extensions: Vec<String>,
}
impl DialogFilter {
    fn apply<R: tauri::Runtime>(
        &self,
        dialog: tauri_plugin_dialog::FileDialogBuilder<R>,
    ) -> tauri_plugin_dialog::FileDialogBuilder<R> {
        let exts: Vec<&str> = self.extensions.iter().map(|s| s.as_str()).collect();
        dialog.add_filter(&self.name, &exts)
    }
}
fn default_filters() -> Vec<DialogFilter> {
    vec![
        DialogFilter {
            name: "MIDI Files".into(),
            extensions: vec!["mid".into(), "midi".into()],
        },
        DialogFilter {
            name: "All Files".into(),
            extensions: vec!["*".into()],
        },
    ]
}
#[tauri::command]
pub async fn open_file_dialog(
    app: AppHandle,
    filters: Option<Vec<DialogFilter>>,
) -> Result<Option<Vec<String>>, String> {
    {
        #[cfg(desktop)]
        {
            open_file_dialog_desktop(app, filters).await
        }
        #[cfg(not(desktop))]
        {
            let _ = (&app, &filters);
            Err("系统文件对话框仅在桌面端可用".into())
        }
    }
}
#[cfg(desktop)]
async fn open_file_dialog_desktop(
    app: AppHandle,
    filters: Option<Vec<DialogFilter>>,
) -> Result<Option<Vec<String>>, String> {
    use tauri_plugin_dialog::DialogExt;
    let mut dialog = app.dialog().file();
    for f in filters.unwrap_or_else(default_filters) {
        dialog = f.apply(dialog);
    }
    tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_files())
    .await
    .map_err(|e| format!("dialog task failed: {e}"))?
    .map(|paths| paths.iter().map(|p| p.to_string()).collect::<Vec<_>>())
    .pipe(Ok)
}
#[tauri::command]
pub async fn open_directory_dialog(app: AppHandle) -> Result<Option<String>, String> {
    {
        #[cfg(desktop)]
        {
            open_directory_dialog_desktop(app).await
        }
        #[cfg(not(desktop))]
        {
            let _ = &app;
            Err("系统文件对话框仅在桌面端可用".into())
        }
    }
}
#[cfg(desktop)]
async fn open_directory_dialog_desktop(app: AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    tauri::async_runtime::spawn_blocking(move || {
        app.dialog().file().blocking_pick_folder()
    })
    .await
    .map_err(|e| format!("dialog task failed: {e}"))?
    .map(|p| p.to_string())
    .pipe(Ok)
}
#[tauri::command]
pub async fn save_file_dialog(
    app: AppHandle,
    file_name: Option<String>,
    filters: Option<Vec<DialogFilter>>,
) -> Result<Option<String>, String> {
    {
        #[cfg(desktop)]
        {
            save_file_dialog_desktop(app, file_name, filters).await
        }
        #[cfg(not(desktop))]
        {
            let _ = (&app, &file_name, &filters);
            Err("系统文件对话框仅在桌面端可用".into())
        }
    }
}
#[cfg(desktop)]
async fn save_file_dialog_desktop(
    app: AppHandle,
    file_name: Option<String>,
    filters: Option<Vec<DialogFilter>>,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let mut dialog = app.dialog().file();
    for f in filters.unwrap_or_else(default_filters) {
        dialog = f.apply(dialog);
    }
    dialog = dialog.set_file_name(&file_name.unwrap_or_else(|| "untitled.mid".into()));
    tauri::async_runtime::spawn_blocking(move || dialog.blocking_save_file())
    .await
    .map_err(|e| format!("dialog task failed: {e}"))?
    .map(|p| p.to_string())
    .pipe(Ok)
}
trait Pipe<T> {
    fn pipe<F, U>(self, f: F) -> U
    where
        F: FnOnce(T) -> U;
}
impl<T> Pipe<T> for T {
    fn pipe<F, U>(self, f: F) -> U
    where
        F: FnOnce(T) -> U,
    {
        f(self)
    }
}
