use serde::{Deserialize, Serialize};
use super::route::{MidiRoute, MidiRouteRaw};
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiMidiWire {
    pub route: MidiRouteRaw,
    pub connected: bool,
}
pub struct MidiWire {
    pub route: MidiRoute,
    pub connected: bool,
}
impl MidiWire {
    pub fn to_api(&self) -> ApiMidiWire {
        ApiMidiWire {
            route: self.route.to_api(),
            connected: self.connected,
        }
    }
}
