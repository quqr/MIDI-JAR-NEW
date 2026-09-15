export type MidiRoute = {
  input: string;
  output: string;
  type: "physical" | "internal";
  enabled: boolean;
};
export type MidiDevice = {
  name: string;
  opened: boolean;
  connected: boolean;
  error: boolean;
};
export type MidiInput = MidiDevice;
export type MidiOutput = MidiDevice & {
  type: "physical" | "internal" | "websocket";
};
export type MidiWire = {
  route: MidiRoute;
  connected: boolean;
};
export type InternalOutputInfo = {
  name: string;
  namespace: string[];
};
export type MidiMessageType = [number, number, number];
