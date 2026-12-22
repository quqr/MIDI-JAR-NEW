use std::fs;
/// 读取任意路径的文本文件。
///
/// 不做 app_data_dir 限定：本命令的唯一消费方是文件对话框流程
/// （open_file_dialog 返回的路径在应用数据目录之外，属用户主动授权的读取）。
/// 仅限文本（UTF-8），二进制文件请走 write_temp_file / move_file 管线。
#[tauri::command]
pub fn read_file(file_path: String) -> Result<String, String> {
    fs::read_to_string(&file_path).map_err(|e| e.to_string())
}

/// 读取任意路径的二进制文件（用户通过文件对话框主动授权）。
///
/// 文件对话框可能返回 `.mid`、`.mxl`、图片等二进制文件；这些文件不能按 UTF-8
/// 文本读取。仅用于 `open_file_dialog` 返回的路径，不做目录限定。
#[tauri::command]
pub fn read_file_bytes(file_path: String) -> Result<Vec<u8>, String> {
    fs::read(&file_path).map_err(|e| e.to_string())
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
