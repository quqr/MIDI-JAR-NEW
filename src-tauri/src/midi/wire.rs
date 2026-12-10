//! 平台条件豁免：本文件的部分条目仅被桌面代码消费。
#![cfg_attr(not(desktop), allow(dead_code))]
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
