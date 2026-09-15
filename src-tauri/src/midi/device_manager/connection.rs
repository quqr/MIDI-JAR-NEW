use log::{debug, error, info, trace, warn};
use midir::{MidiInput, MidiOutput};
use tauri::{AppHandle, Emitter};
use crate::midi::route::OutputTarget;
use super::{MidiDeviceManager, OutputEntry, MODULE_OUTPUTS};
pub(super) fn establish_group_connection(
    manager: &mut MidiDeviceManager,
    input_name: &str,
    targets: &[OutputTarget],
    app_handle: &AppHandle,
) {
    debug!(
        "establish_group_connection: input='{}' targets={:?}",
        input_name, targets
    );
    for target in targets {
        if let OutputTarget::Physical(output_name) = target
            && !manager
                .active_output_connections
                .lock()
                .unwrap()
                .contains_key(output_name)
        {
            connect_physical_output(manager, output_name);
        }
    }
    let midi_in = match MidiInput::new("midi-jar-route") {
        Ok(m) => m,
        Err(e) => {
            error!(
                "establish_group_connection: FAILED to create MidiInput for '{}': {:?}",
                input_name, e
            );
            if let Some(dev) = manager.inputs.get_mut(input_name) {
                dev.error = true;
            }
            return;
        }
    };
    let target_port = midi_in.ports().into_iter().find(|p| {
        midi_in.port_name(p).ok().as_deref() == Some(input_name)
    });
    let port = match target_port {
        Some(p) => {
            debug!("establish_group_connection: FOUND port for '{}'", input_name);
            p
        }
        None => {
            error!("establish_group_connection: PORT NOT FOUND for '{}'", input_name);
            error!("establish_group_connection: available ports:");
            if let Ok(midi_in2) = MidiInput::new("midi-jar-debug") {
                for p in midi_in2.ports() {
                    if let Ok(name) = midi_in2.port_name(&p) {
                        error!("  '{}'", name);
                    }
                }
            }
            if let Some(dev) = manager.inputs.get_mut(input_name) {
                dev.error = true;
            }
            return;
        }
    };
    let app_handle_clone = app_handle.clone();
    let input_name_clone = input_name.to_string();
    let dedup_clone = manager.dedup.clone();
    let output_connections_clone = manager.active_output_connections.clone();
    let physical_outputs: Vec<String> = targets
        .iter()
        .filter_map(|t| match t {
            OutputTarget::Physical(name) => Some(name.clone()),
            OutputTarget::Internal => None,
        })
        .collect();
    let has_internal = targets.iter().any(|t| matches!(t, OutputTarget::Internal));
    debug!(
        "establish_group_connection: calling midi_in.connect() for '{}'",
        input_name
    );
    let conn_result = midi_in.connect(
        &port,
        "midi-jar-route",
        move |stamp, message, _| {
            let timestamp = (stamp as f64) * 1000.0;
            {
                let mut dedup = dedup_clone.lock().unwrap();
                if dedup.is_duplicate(message, timestamp as u128) {
                    trace!(
                        ">>> DEDUP SKIP device='{}' message={:?}",
                        input_name_clone,
                        message
                    );
                    return;
                }
            }
            trace!(
                ">>> MIDI CALLBACK device='{}' timestamp={} message={:?}",
                input_name_clone,
                timestamp,
                message
            );
            if has_internal {
                for &module_name in MODULE_OUTPUTS {
                    let event_name = format!("midi:message:{}", module_name);
                    trace!(">>> emitting '{}' message={:?}", event_name, message);
                    let _ = app_handle_clone.emit(
                        &event_name,
                        serde_json::json!({
                            "message": message,
                            "timestamp": timestamp,
                            "device": &input_name_clone
                        }),
                    );
                }
            }
            if !physical_outputs.is_empty() {
                let mut connections = output_connections_clone.lock().unwrap();
                for output_name in &physical_outputs {
                    match connections.get_mut(output_name) {
                        Some(conn) => {
                            trace!(
                                ">>> sending to physical output '{}' message={:?}",
                                output_name,
                                message
                            );
                            if let Err(e) = conn.send(message) {
                                error!(">>> FAILED to send to '{}': {}", output_name, e);
                            }
                        }
                        None => warn!(">>> output connection '{}' not found", output_name),
                    }
                }
                drop(connections); // 先释放锁再 emit，避免回调内长持锁
            }
            let _ = app_handle_clone.emit(
                "midi:activity",
                serde_json::json!({
                    "latency": 0.0,
                    "device": &input_name_clone
                }),
            );
        },
        (),
    );
    match conn_result {
        Ok(conn) => {
            info!(
                "establish_group_connection: SUCCESS - connected to '{}'",
                input_name
            );
            manager.active_connections.insert(input_name.to_string(), conn);
            for wire in manager.wires.iter_mut() {
                if wire.route.input == input_name {
                    wire.connected = true;
                }
            }
            if let Some(dev) = manager.inputs.get_mut(input_name) {
                dev.opened = true;
                debug!(
                    "establish_group_connection: marked input '{}' as opened",
                    input_name
                );
            }
        }
        Err(e) => {
            error!(
                "establish_group_connection: FAILED to connect to '{}': {}",
                input_name, e
            );
            if let Some(dev) = manager.inputs.get_mut(input_name) {
                dev.error = true;
            }
        }
    }
}
fn connect_physical_output(manager: &mut MidiDeviceManager, output_name: &str) {
    debug!("connect_physical_output: connecting to '{}'", output_name);
    let midi_out = match MidiOutput::new("midi-jar-output") {
        Ok(m) => m,
        Err(e) => {
            error!("connect_physical_output: FAILED to create MidiOutput: {:?}", e);
            return;
        }
    };
    let out_port = midi_out
        .ports()
        .into_iter()
        .find(|p| midi_out.port_name(p).ok().as_deref() == Some(output_name));
    let Some(port_ref) = out_port else {
        warn!("connect_physical_output: output port '{}' not found", output_name);
        return;
    };
    match midi_out.connect(&port_ref, "midi-jar-output") {
        Ok(conn) => {
            info!(
                "connect_physical_output: SUCCESS - connected to output '{}'",
                output_name
            );
            manager
                .active_output_connections
                .lock()
                .unwrap()
                .insert(output_name.to_string(), conn);
            if let Some(OutputEntry::Physical(dev)) = manager.outputs.get_mut(output_name) {
                dev.opened = true;
            }
        }
        Err(e) => {
            error!(
                "connect_physical_output: FAILED to connect output '{}': {}",
                output_name, e
            );
        }
    }
}
