mod input_device;
mod internal_output;
mod output_device;
mod route;
mod wire;
// device_manager 直接依赖 midir，而 midir 没有 Android/iOS 后端，
// 因此整块只在桌面平台编译；移动端由 stub.rs 提供同名 API。
#[cfg(desktop)]
mod device_manager;
#[cfg(desktop)]
mod runtime;
#[cfg(not(desktop))]
mod stub;

pub use input_device::ApiMidiInput;
pub use output_device::ApiMidiOutput;
#[cfg(desktop)]
pub use route::MidiRoute;
pub use route::MidiRouteRaw;
pub use wire::ApiMidiWire;

#[cfg(desktop)]
pub use runtime::MidiManager;
#[cfg(not(desktop))]
pub use stub::MidiManager;
