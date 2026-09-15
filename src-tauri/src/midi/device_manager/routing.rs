use std::collections::HashSet;
use log::debug;
use crate::midi::route::{diff_groups, group_routes_by_input, MidiRoute, OutputTarget};
use crate::midi::wire::{ApiMidiWire, MidiWire};
use super::connection::establish_group_connection;
use super::MidiDeviceManager;
impl MidiDeviceManager {
    pub fn route_midi(&mut self, routes: &[MidiRoute], app_handle: &tauri::AppHandle) -> Vec<ApiMidiWire> {
        let new_groups = group_routes_by_input(routes);
        let old_groups = {
            let old_routes: Vec<MidiRoute> = self.wires.iter().map(|w| w.route.clone()).collect();
            group_routes_by_input(&old_routes)
        };
        let diff = diff_groups(&old_groups, &new_groups);
        debug!(
            "route_midi: {} routes, {} groups (rebuild={}, kept={}, removed={})",
            routes.len(),
            new_groups.len(),
            diff.to_rebuild.len(),
            diff.kept.len(),
            diff.removed.len()
        );
        for input in diff.removed.iter().chain(&diff.to_rebuild) {
            self.active_connections.remove(input);
        }
        let referenced_outputs: HashSet<String> = new_groups
            .values()
            .flatten()
            .filter_map(|t| match t {
                OutputTarget::Physical(name) => Some(name.clone()),
                OutputTarget::Internal => None,
            })
            .collect();
        self.active_output_connections
            .lock()
            .unwrap()
            .retain(|name, _| referenced_outputs.contains(name));
        let kept: HashSet<&String> = diff.kept.iter().collect();
        let was_connected: HashSet<(String, String, String)> = self
            .wires
            .iter()
            .filter(|w| w.connected)
            .map(|w| {
                (
                    w.route.input.clone(),
                    w.route.output.clone(),
                    w.route.route_type.clone(),
                )
            })
            .collect();
        self.wires = routes
            .iter()
            .filter(|r| r.enabled)
            .map(|r| MidiWire {
                route: r.clone(),
                connected: kept.contains(&r.input)
                    && was_connected.contains(&(
                        r.input.clone(),
                        r.output.clone(),
                        r.route_type.clone(),
                    )),
            })
            .collect();
        for input in &diff.to_rebuild {
            if let Some(targets) = new_groups.get(input) {
                debug!("route_midi: rebuilding group '{}' -> {:?}", input, targets);
                establish_group_connection(self, input, targets, app_handle);
            }
        }
        debug!("route_midi: {} wires final", self.wires.len());
        self.get_wires()
    }
}
