use super::MidiDeviceManager;
use tauri::AppHandle;
#[cfg(not(target_os = "windows"))]
use midir::os::unix::{VirtualInput, VirtualOutput};
#[cfg(not(target_os = "windows"))]
use midir::{MidiInput, MidiOutput};
#[cfg(not(target_os = "windows"))]
use crate::midi::input_device::MidiInputDevice;
#[cfg(not(target_os = "windows"))]
use crate::midi::output_device::MidiOutputDevice;
#[cfg(not(target_os = "windows"))]
use super::{OutputEntry, MODULE_OUTPUTS};
impl MidiDeviceManager {
    pub fn is_virtual_port_supported() -> bool {
        #[cfg(target_os = "windows")]
        {
            false
        }
        #[cfg(not(target_os = "windows"))]
        {
            true
        }
    }
    pub fn get_virtual_inputs(&self) -> Vec<String> {
        #[cfg(target_os = "windows")]
        {
            Vec::new()
        }
        #[cfg(not(target_os = "windows"))]
        {
            self.virtual_inputs.keys().cloned().collect()
        }
    }
    pub fn get_virtual_outputs(&self) -> Vec<String> {
        #[cfg(target_os = "windows")]
        {
            Vec::new()
        }
        #[cfg(not(target_os = "windows"))]
        {
            self.virtual_outputs.keys().cloned().collect()
        }
    }
    #[cfg(not(target_os = "windows"))]
    pub fn create_virtual_input(&mut self, name: &str, app_handle: &AppHandle) -> Result<(), String> {
        if self.virtual_inputs.contains_key(name) {
            return Err(format!("Virtual input '{}' already exists", name));
        }
        let midi_in = MidiInput::new("midi-jar-virtual-input")
            .map_err(|e| format!("Failed to create MidiInput: {}", e))?;
        let app_handle_clone = app_handle.clone();
        let name_clone = name.to_string();
        let dedup_clone = self.dedup.clone();
        let conn = midi_in
            .create_virtual(
                name,
                move |stamp, message, _| {
                    let timestamp = (stamp as f64) * 1000.0;
                    {
                        let mut dedup = dedup_clone.lock().unwrap();
                        if dedup.is_duplicate(message, timestamp as u128) {
                            return;
                        }
                    }
                    for &module_name in MODULE_OUTPUTS {
                        let event_name = format!("midi:message:{}", module_name);
                        let _ = app_handle_clone.emit(
                            &event_name,
                            serde_json::json!({
                                "message": message,
                                "timestamp": timestamp,
                                "device": &name_clone
                            }),
                        );
                    }
                    let _ = app_handle_clone.emit(
                        "midi:activity",
                        serde_json::json!({
                            "latency": 0.0,
                            "device": &name_clone
                        }),
                    );
                },
                (),
            )
            .map_err(|e| format!("Failed to create virtual input: {}", e))?;
        self.virtual_inputs.insert(name.to_string(), conn);
        self.inputs
            .insert(name.to_string(), MidiInputDevice::new(name.to_string(), true));
        Ok(())
    }
    #[cfg(target_os = "windows")]
    pub fn create_virtual_input(&mut self, _name: &str, _app_handle: &AppHandle) -> Result<(), String> {
        Err("Virtual ports are not supported on Windows".to_string())
    }
    #[cfg(not(target_os = "windows"))]
    pub fn create_virtual_output(&mut self, name: &str) -> Result<(), String> {
        if self.virtual_outputs.contains_key(name) {
            return Err(format!("Virtual output '{}' already exists", name));
        }
        let midi_out = MidiOutput::new("midi-jar-virtual-output")
            .map_err(|e| format!("Failed to create MidiOutput: {}", e))?;
        let conn = midi_out
            .create_virtual(name)
            .map_err(|e| format!("Failed to create virtual output: {}", e))?;
        self.virtual_outputs.insert(name.to_string(), conn);
        self.outputs.insert(
            name.to_string(),
            OutputEntry::Physical(MidiOutputDevice::new(name.to_string(), true)),
        );
        Ok(())
    }
    #[cfg(target_os = "windows")]
    pub fn create_virtual_output(&mut self, _name: &str) -> Result<(), String> {
        Err("Virtual ports are not supported on Windows".to_string())
    }
    #[cfg(not(target_os = "windows"))]
    pub fn delete_virtual_input(&mut self, name: &str) -> Result<(), String> {
        if self.virtual_inputs.remove(name).is_some() {
            self.inputs.remove(name);
            Ok(())
        } else {
            Err(format!("Virtual input '{}' not found", name))
        }
    }
    #[cfg(target_os = "windows")]
    pub fn delete_virtual_input(&mut self, _name: &str) -> Result<(), String> {
        Err("Virtual ports are not supported on Windows".to_string())
    }
    #[cfg(not(target_os = "windows"))]
    pub fn delete_virtual_output(&mut self, name: &str) -> Result<(), String> {
        if self.virtual_outputs.remove(name).is_some() {
            self.outputs.remove(name);
            Ok(())
        } else {
            Err(format!("Virtual output '{}' not found", name))
        }
    }
    #[cfg(target_os = "windows")]
    pub fn delete_virtual_output(&mut self, _name: &str) -> Result<(), String> {
        Err("Virtual ports are not supported on Windows".to_string())
    }
}
