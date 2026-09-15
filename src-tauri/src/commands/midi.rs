use crate::midi::{self, MidiManager, MidiRouteRaw};
use crate::state::{with_midi_read, with_midi_write};
use tauri::AppHandle;
#[tauri::command]
pub fn refresh_devices(app: AppHandle) -> Result<(), String> {
    with_midi_write(&app, |midi| midi.refresh_devices(&app, true))
}
#[tauri::command]
pub fn clear_routes(app: AppHandle) -> Result<(), String> {
    with_midi_write(&app, |midi| midi.clear_routes(&app))
}
#[tauri::command]
pub fn add_route(app: AppHandle, route: MidiRouteRaw) -> Result<(), String> {
    with_midi_write(&app, |midi| midi.add_route(&app, route))
}
#[tauri::command]
pub fn delete_route(app: AppHandle, route: MidiRouteRaw) -> Result<(), String> {
    with_midi_write(&app, |midi| midi.delete_route(&app, route))
}
#[tauri::command]
pub fn sync_routes(app: AppHandle, routes: Vec<MidiRouteRaw>) -> Result<(), String> {
    with_midi_write(&app, |midi| midi.sync_routes(&app, routes))
}
#[tauri::command]
pub fn get_inputs(app: AppHandle) -> Result<Vec<midi::ApiMidiInput>, String> {
    with_midi_read(&app, |midi| midi.get_inputs())
}
#[tauri::command]
pub fn get_outputs(app: AppHandle) -> Result<Vec<midi::ApiMidiOutput>, String> {
    with_midi_read(&app, |midi| midi.get_outputs())
}
#[tauri::command]
pub fn get_wires(app: AppHandle) -> Result<Vec<midi::ApiMidiWire>, String> {
    with_midi_read(&app, |midi| midi.get_wires())
}
#[tauri::command]
pub fn is_virtual_port_supported() -> bool {
    MidiManager::is_virtual_port_supported()
}
#[tauri::command]
pub fn create_virtual_input(app: AppHandle, name: String) -> Result<(), String> {
    with_midi_write(&app, |midi| midi.create_virtual_input(&app, &name)).flatten()
}
#[tauri::command]
pub fn create_virtual_output(app: AppHandle, name: String) -> Result<(), String> {
    with_midi_write(&app, |midi| midi.create_virtual_output(&app, &name)).flatten()
}
#[tauri::command]
pub fn delete_virtual_input(app: AppHandle, name: String) -> Result<(), String> {
    with_midi_write(&app, |midi| midi.delete_virtual_input(&app, &name)).flatten()
}
#[tauri::command]
pub fn delete_virtual_output(app: AppHandle, name: String) -> Result<(), String> {
    with_midi_write(&app, |midi| midi.delete_virtual_output(&app, &name)).flatten()
}
#[tauri::command]
pub fn get_virtual_inputs(app: AppHandle) -> Result<Vec<String>, String> {
    with_midi_read(&app, |midi| midi.get_virtual_inputs())
}
#[tauri::command]
pub fn get_virtual_outputs(app: AppHandle) -> Result<Vec<String>, String> {
    with_midi_read(&app, |midi| midi.get_virtual_outputs())
}
