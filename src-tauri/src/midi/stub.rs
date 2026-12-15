//! 移动端（Android/iOS）MIDI 占位实现。
//!
//! midir 没有 Android/iOS 后端（移动平台也没有标准的 MIDI 路由 API），
//! 因此移动端保持与桌面 runtime.rs 相同的方法签名，但全部为空操作：
//! 命令层与 state.rs 无需感知平台差异，前端拿到空设备列表后会走各自的降级 UI。

use tauri::AppHandle;

use super::{ApiMidiInput, ApiMidiOutput, ApiMidiWire, MidiRouteRaw};

pub struct MidiManager;

impl MidiManager {
    pub fn new(_app_handle: AppHandle) -> Self {
        Self
    }

    pub fn refresh_devices(&mut self, app_handle: &AppHandle, _force: bool) {
        // 通知前端设备列表为空，让 UI 显示「无 MIDI 设备」的降级态
        let _ = app_handle.emit_batch_empty();
    }

    pub fn add_route(&mut self, _app_handle: &AppHandle, _raw: MidiRouteRaw) {}
    pub fn delete_route(&mut self, _app_handle: &AppHandle, _raw: MidiRouteRaw) {}
    pub fn clear_routes(&mut self, _app_handle: &AppHandle) {}
    pub fn sync_routes(&mut self, _app_handle: &AppHandle, _raw_routes: Vec<MidiRouteRaw>) {}

    pub fn get_inputs(&self) -> Vec<ApiMidiInput> {
        Vec::new()
    }
    pub fn get_outputs(&self) -> Vec<ApiMidiOutput> {
        Vec::new()
    }
    pub fn get_wires(&self) -> Vec<ApiMidiWire> {
        Vec::new()
    }
    pub fn stop_refresh_loop(&mut self) {}

    pub fn is_virtual_port_supported() -> bool {
        false
    }

    pub fn create_virtual_input(&mut self, _app: &AppHandle, _name: &str) -> Result<(), String> {
        Err("MIDI 虚拟端口在移动端不可用".into())
    }
    pub fn create_virtual_output(&mut self, _app: &AppHandle, _name: &str) -> Result<(), String> {
        Err("MIDI 虚拟端口在移动端不可用".into())
    }
    pub fn delete_virtual_input(&mut self, _app: &AppHandle, _name: &str) -> Result<(), String> {
        Err("MIDI 虚拟端口在移动端不可用".into())
    }
    pub fn delete_virtual_output(&mut self, _app: &AppHandle, _name: &str) -> Result<(), String> {
        Err("MIDI 虚拟端口在移动端不可用".into())
    }
    pub fn get_virtual_inputs(&self) -> Vec<String> {
        Vec::new()
    }
    pub fn get_virtual_outputs(&self) -> Vec<String> {
        Vec::new()
    }
}

trait EmitEmpty {
    fn emit_batch_empty(&self);
}

impl EmitEmpty for AppHandle {
    fn emit_batch_empty(&self) {
        use tauri::Emitter;
        let _ = self.emit("midi:inputs", Vec::<ApiMidiInput>::new());
        let _ = self.emit("midi:outputs", Vec::<ApiMidiOutput>::new());
        let _ = self.emit("midi:wires", Vec::<ApiMidiWire>::new());
    }
}
