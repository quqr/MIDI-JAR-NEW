#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
fn main() {
    if std::env::args().any(|arg| arg == "--vst-host") {
        midi_jar_lib::run_vst_host();
        return;
    }
    midi_jar_lib::run()
}
