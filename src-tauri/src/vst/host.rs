use std::sync::{Arc, Mutex};
use log::{debug, info, warn};
use vst3_host::{Plugin, PluginWindow};
pub(crate) const EDITOR_SERVICE_INTERVAL_MS: u64 = 16;
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum VstStatus {
    Empty,
    Running,
    Error(String),
}
impl VstStatus {
    pub fn to_payload(&self) -> serde_json::Value {
        match self {
            Self::Empty => serde_json::json!({ "state": "empty", "message": null }),
            Self::Running => serde_json::json!({ "state": "running", "message": null }),
            Self::Error(msg) => {
                serde_json::json!({ "state": "error", "message": msg })
            }
        }
    }
}
struct LoadedPlugin {
    path: String,
    name: String,
    vendor: String,
    plugin: Arc<Mutex<Plugin>>,
    window: Option<PluginWindow>,
    audio: Option<vst3_host::AudioHandle>,
    editor_serviced: bool,
}
pub struct VstManager {
    current: Option<LoadedPlugin>,
    status: VstStatus,
}
impl VstManager {
    pub fn new() -> Self {
        Self {
            current: None,
            status: VstStatus::Empty,
        }
    }
    pub fn status(&self) -> VstStatus {
        self.status.clone()
    }
    pub fn current_info(&self) -> Option<serde_json::Value> {
        self.current.as_ref().map(|p| {
            serde_json::json!({
                "path": p.path,
                "name": p.name,
                "vendor": p.vendor,
                "editorOpen": p.window.as_ref().map(|w| w.is_open()).unwrap_or(false),
                "audioRunning": p.audio.is_some(),
            })
        })
    }
    pub fn unload(&mut self) {
        if let Some(mut p) = self.current.take() {
            info!("vst: unloading plugin '{}'", p.name);
            p.audio = None;
            if let Some(mut w) = p.window.take() {
                w.close();
            }
            drop(p);
        }
        self.status = VstStatus::Empty;
    }
    pub fn load(&mut self, path: &str, should_open_editor: bool) -> Result<(), String> {
        self.unload();
        match self.load_inner(path, should_open_editor) {
            Ok(()) => Ok(()),
            Err(e) => {
                warn!("vst: load failed for '{path}': {e}");
                self.status = VstStatus::Error(e.clone());
                Err(e)
            }
        }
    }
    fn load_inner(&mut self, path: &str, should_open_editor: bool) -> Result<(), String> {
        let mut host = vst3_host::Vst3Host::builder()
            .sample_rate(44100.0)
            .block_size(512)
            .input_channels(0)
            .output_channels(2)
            .build()
            .map_err(|e| format!("failed to build VST host: {e}"))?;
        let plugin = host
            .load_plugin(path)
            .map_err(|e| format!("failed to load plugin '{path}': {e}"))?;
        let info = plugin.info().clone();
        let name = info.name.clone();
        let vendor = info.vendor.clone();
        info!("vst: loaded plugin '{}' by '{}'", name, vendor);
        let audio = host
            .play(plugin)
            .map_err(|e| format!("failed to start audio: {e}"))?;
        info!("vst: audio stream started for '{}'", name);
        let plugin = audio.plugin();
        self.current = Some(LoadedPlugin {
            path: path.to_string(),
            name,
            vendor,
            plugin,
            window: None,
            audio: Some(audio),
            editor_serviced: false,
        });
        self.status = VstStatus::Running;
        if should_open_editor
            && let Err(e) = self.open_editor()
        {
            warn!("vst: plugin loaded but editor unavailable: {e}");
        }
        Ok(())
    }
    pub fn open_editor(&mut self) -> Result<(), String> {
        let Some(p) = self.current.as_mut() else {
            return Err("no plugin loaded".to_string());
        };
        if let Some(w) = p.window.as_ref() {
            if w.is_open() {
                return Ok(());
            }
            if let Some(mut old) = p.window.take() {
                old.close();
            }
        }
        let mut w = PluginWindow::new(Arc::clone(&p.plugin));
        w.open().map_err(|e| {
            let msg = format!("failed to open editor: {e}");
            warn!("vst: {msg}");
            msg
        })?;
        info!("vst: editor window opened for '{}'", p.name);
        p.window = Some(w);
        p.editor_serviced = true;
        Ok(())
    }
    pub fn close_editor(&mut self) -> Result<(), String> {
        let Some(p) = self.current.as_mut() else {
            return Err("no plugin loaded".to_string());
        };
        match p.window.take() {
            Some(mut w) => {
                w.close();
                p.editor_serviced = false;
                info!("vst: editor window closed for '{}'", p.name);
                Ok(())
            }
            None => Ok(()), // 本就未打开
        }
    }
    pub fn send_midi(&mut self, bytes: &[u8]) -> Result<(), String> {
        let Some(p) = self.current.as_mut() else {
            return Err("no plugin loaded".to_string());
        };
        let Some(audio) = p.audio.as_ref() else {
            return Err("plugin has no audio stream".to_string());
        };
        let Some(event) = parse_midi_bytes(bytes) else {
            debug!("vst: ignored unparseable midi bytes {:?}", bytes);
            return Ok(());
        };
        if !audio.send_midi(event) {
            warn!("vst: midi command ring full, event dropped");
        }
        Ok(())
    }
    pub fn shutdown(&mut self) {
        self.unload();
    }
}
impl Default for VstManager {
    fn default() -> Self {
        Self::new()
    }
}
fn parse_midi_bytes(bytes: &[u8]) -> Option<vst3_host::midi::MidiEvent> {
    use vst3_host::midi::{MidiChannel, MidiEvent};
    if bytes.len() < 2 {
        return None;
    }
    let status = bytes[0];
    let raw_channel = status & 0x0F;
    let channel = MidiChannel::from_index(raw_channel)?;
    let kind = status & 0xF0;
    match kind {
        0x80 => Some(MidiEvent::NoteOff {
            channel,
            note: *bytes.get(1)?,
            velocity: *bytes.get(2).unwrap_or(&0),
        }),
        0x90 => {
            let note = *bytes.get(1)?;
            let velocity = *bytes.get(2).unwrap_or(&0);
            if velocity == 0 {
                Some(MidiEvent::NoteOff {
                    channel,
                    note,
                    velocity: 0,
                })
            } else {
                Some(MidiEvent::NoteOn {
                    channel,
                    note,
                    velocity,
                })
            }
        }
        0xB0 => Some(MidiEvent::ControlChange {
            channel,
            controller: *bytes.get(1)?,
            value: *bytes.get(2).unwrap_or(&0),
        }),
        0xC0 => Some(MidiEvent::ProgramChange {
            channel,
            program: *bytes.get(1)?,
        }),
        0xE0 => {
            let lsb = *bytes.get(1)? as u16;
            let msb = *bytes.get(2).unwrap_or(&0) as u16;
            Some(MidiEvent::PitchBend {
                channel,
                value: (msb << 7) | lsb,
            })
        }
        0xD0 => Some(MidiEvent::ChannelAftertouch {
            channel,
            pressure: *bytes.get(1)?,
        }),
        _ => None,
    }
}
pub(crate) fn service_editor_once(mgr: &mut VstManager) -> bool {
    let Some(p) = mgr.current.as_mut() else {
        return false;
    };
    let dismissed = p
        .window
        .as_ref()
        .map(|w| w.closed_by_user())
        .unwrap_or(false);
    if dismissed {
        info!("vst: editor window closed by user (plugin stays loaded)");
        if let Some(mut w) = p.window.take() {
            w.close();
        }
        p.editor_serviced = false;
        return true;
    }
    if let Some(w) = p.window.as_ref()
        && let Err(e) = w.service_platform_events()
    {
        warn!("vst: service_platform_events failed: {e}");
    }
    false
}
