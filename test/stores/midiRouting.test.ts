import { describe, it, expect, beforeEach, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import type { IMidiBackend } from "@/midi/IMidiBackend";
import type { MidiRoute } from "@/types/midi";

const syncRoutes = vi.fn(async (_routes: MidiRoute[]): Promise<void> => {});
const clearRoutes = vi.fn(async (): Promise<void> => {});

const fakeBackend = {
  initialize: vi.fn(async () => {}),
  isSupported: () => true,
  getInputs: async () => [
    { name: "KeyStep", opened: true, connected: true, error: false },
  ],
  getOutputs: async () => [
    {
      name: "internal",
      type: "internal" as const,
      opened: true,
      connected: true,
      error: false,
    },
  ],
  getWires: async () => [],
  onMidiMessage: async () => () => {},
  onInputsChange: () => () => {},
  onOutputsChange: () => () => {},
  onWiresChange: () => () => {},
  refreshDevices: async () => {},
  syncRoutes,
  clearRoutes,
  isVirtualPortSupported: () => false,
  createVirtualInput: async () => {},
  createVirtualOutput: async () => {},
  deleteVirtualInput: async () => {},
  deleteVirtualOutput: async () => {},
  dispose: () => {},
} satisfies IMidiBackend;

vi.mock("@/midi/backend", () => ({
  createMidiBackend: () => fakeBackend,
}));

describe("midiRouting store", () => {
  beforeEach(() => {
    localStorage.clear();
    syncRoutes.mockClear();
    clearRoutes.mockClear();
    setActivePinia(createPinia());
  });

  it("通过后端契约初始化设备列表，不再依赖 window.tauriAPI", async () => {
    const { useMidiRoutingStore } = await import("@/stores/midiRouting");
    const store = useMidiRoutingStore();
    await store.initialize();

    expect(store.inputs.map((i) => i.name)).toEqual(["KeyStep"]);
    expect(store.internalOutputs.map((o) => o.name)).toEqual(["internal"]);
    expect(store.initialized).toBe(true);
    expect(store.error).toBeNull();
  });

  it("首个输入存在时建立指向 internal 的默认路由并同步给后端", async () => {
    const { useMidiRoutingStore } = await import("@/stores/midiRouting");
    const store = useMidiRoutingStore();
    await store.initialize();

    expect(store.routes).toEqual([
      { input: "KeyStep", output: "internal", type: "internal", enabled: true },
    ]);
    expect(syncRoutes).toHaveBeenCalledTimes(1);
    expect(syncRoutes.mock.calls[0][0]).toEqual(store.routes);
  });

  it("addRoute 相同路由只落一次并只同步一次", async () => {
    const { useMidiRoutingStore } = await import("@/stores/midiRouting");
    const store = useMidiRoutingStore();
    await store.initialize();
    syncRoutes.mockClear();

    const route = {
      input: "KeyStep",
      output: "KeyStep Out",
      type: "physical" as const,
      enabled: true,
    };
    await store.addRoute(route);
    await store.addRoute(route);

    expect(store.routes).toHaveLength(2);
    expect(syncRoutes).toHaveBeenCalledTimes(1);
  });

  it("clearRoutes 调用后端清空并保留空路由表", async () => {
    const { useMidiRoutingStore } = await import("@/stores/midiRouting");
    const store = useMidiRoutingStore();
    await store.initialize();

    await store.clearRoutes();

    expect(store.routes).toEqual([]);
    expect(clearRoutes).toHaveBeenCalledTimes(1);
    expect(
      JSON.parse(localStorage.getItem("midi-jar-routes") ?? "null"),
    ).toEqual([]);
  });
});
