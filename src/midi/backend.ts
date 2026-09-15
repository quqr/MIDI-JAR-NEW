import type { IMidiBackend } from "./IMidiBackend";
import { TauriMidiBackend } from "./TauriMidiBackend";
import { WebMidiBackend } from "./WebMidiBackend";
import { isTauri } from "@/utils/tauri";
import { createLogger } from "@/utils/logger";
const logger = createLogger("MidiBackend");
let backend: IMidiBackend | null = null;
export function createMidiBackend(): IMidiBackend {
  if (backend) return backend;
  if (isTauri()) {
    logger.info("Using TauriMidiBackend");
    backend = new TauriMidiBackend();
  } else {
    logger.info("Using WebMidiBackend");
    backend = new WebMidiBackend();
  }
  return backend;
}
export function getMidiBackend(): IMidiBackend {
  if (!backend) {
    throw new Error(
      "MidiBackend not initialized. Call createMidiBackend() first.",
    );
  }
  return backend;
}
export function resetMidiBackend(): void {
  if (backend) {
    backend.dispose();
    backend = null;
  }
}
