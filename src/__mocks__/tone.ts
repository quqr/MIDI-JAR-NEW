import { vi } from "vitest";
export const mockTransport = {
  bpm: { value: 120 },
  seconds: 0,
  position: "0:0:0",
  state: "stopped" as "started" | "stopped" | "paused",
  loop: false,
  loopStart: 0,
  loopEnd: 0,
  start: vi.fn(),
  stop: vi.fn(),
  pause: vi.fn(),
  cancel: vi.fn(),
  scheduleRepeat: vi.fn(() => 0),
  scheduleOnce: vi.fn(() => 0),
  schedule: vi.fn(() => 0),
  clear: vi.fn(),
  unsync: vi.fn(),
};
export const mockContext = {
  state: "running",
  resume: vi.fn(),
  rawContext: { resume: vi.fn() },
};
export const mockDestination = {
  volume: { value: 0 },
  connect: vi.fn(),
  disconnect: vi.fn(),
};
const Tone = {
  Transport: mockTransport,
  Context: vi.fn(() => mockContext),
  Destination: mockDestination,
  getTransport: () => mockTransport,
  start: vi.fn(),
  setContext: vi.fn(),
};
export default Tone;
