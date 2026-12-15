import { describe, it, expect } from "vitest";
import { loadVexFlow } from "@/components/Notation/vexflow";
import {
  renderSingleStaff,
  renderGrandStaff,
} from "@/components/Notation/renderer";
import {
  mergeDisplayConfig,
  mergeStyleConfig,
} from "@/components/Notation/utils";

function makeHost(): HTMLDivElement {
  const div = document.createElement("div");
  document.body.appendChild(div);
  return div;
}

const layout = {
  totalWidth: 600,
  totalHeight: 400,
  staveWidth: 580,
  noteStartX: 20,
  singleY: 40,
  trebleY: 20,
  bassY: 200,
  scale: 1,
};

describe("VexFlow 懒加载后渲染管线", () => {
  it("loadVexFlow 之后单谱表能画出谱线与符头", async () => {
    const { Renderer } = await loadVexFlow();
    const div = makeHost();
    const renderer = new Renderer(div, Renderer.Backends.SVG);
    renderer.resize(600, 400);
    renderSingleStaff({
      context: renderer.getContext(),
      layout: layout as never,
      notes: ["C4", "E4", "G4"],
      staffClef: "treble",
      keySignatureTonic: "C",
      display: mergeDisplayConfig(),
      style: mergeStyleConfig(),
    });
    const paths = div.querySelectorAll("svg path");
    expect(paths.length).toBeGreaterThan(4);
  });

  it("双谱表可用", async () => {
    const { Renderer } = await loadVexFlow();
    const div = makeHost();
    const renderer = new Renderer(div, Renderer.Backends.SVG);
    renderer.resize(600, 400);
    renderGrandStaff({
      context: renderer.getContext(),
      layout: layout as never,
      notes: ["C4", "G3"],
      keySignatureTonic: "C",
      display: mergeDisplayConfig(),
      style: mergeStyleConfig(),
    });
    expect(div.querySelectorAll("svg path").length).toBeGreaterThan(8);
  });

  it("加载完成后 getVexFlow 不再抛错", async () => {
    const { getVexFlow, isVexFlowLoaded } =
      await import("@/components/Notation/vexflow");
    expect(isVexFlowLoaded()).toBe(true);
    expect(() => getVexFlow()).not.toThrow();
  });
});
