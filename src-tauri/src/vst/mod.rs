mod bridge;
mod child;
mod host;
mod scan;
pub use bridge::{close_editor, load, open_editor, send_midi, shutdown, snapshot, unload};
pub use scan::{
    ScanCache, add_scan_path, cached_scan, effective_scan_paths, remove_scan_path,
    restore_extra_paths, scan_plugins,
};
pub fn run_host() {
    child::run();
}
pub fn init(app: tauri::AppHandle) {
    bridge::init(app);
}
