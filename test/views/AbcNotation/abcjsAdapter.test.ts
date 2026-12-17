import { describe, expect, it } from "vitest";
import { Midi } from "@tonejs/midi";
import {
  exportMidiBytes,
  extractNotes,
  renderAbcTune,
  toArrayBuffer,
} from "@/views/AbcNotation/abcjsAdapter";
import { DEFAULT_ABC } from "@/views/AbcNotation/constants";

const C_MAJOR_ABC =
  "X:1\nT:T\nM:4/4\nL:1/4\nQ:1/4=120\nK:C\nC D E F | A G B c |\n";

describe("extractNotes", () => {
  it("8/4 拍 120bpm 的四个四分音符各 0.5 秒", async () => {
    const r = await extractNotes(C_MAJOR_ABC);
    expect(r.notes.map((n) => n.midi)).toEqual([
      60, 62, 64, 65, 69, 67, 71, 72,
    ]);
    expect(r.notes[0].startSec).toBeCloseTo(0, 6);
    expect(r.notes[1].startSec).toBeCloseTo(0.5, 6);
    expect(r.notes[0].durationSec).toBeCloseTo(0.5, 6);
  });

  it("读取拍号与速度", async () => {
    const r = await extractNotes(C_MAJOR_ABC);
    expect(r.meterNum).toBe(4);
    expect(r.meterDen).toBe(4);
    expect(r.bpm).toBe(120);
  });

  it("力度归一化到 0-1（abcjs 原始值是 0-127）", async () => {
    const r = await extractNotes(C_MAJOR_ABC);
    for (const n of r.notes) {
      expect(n.velocity).toBeGreaterThan(0);
      expect(n.velocity).toBeLessThanOrEqual(1);
    }
  });

  it("音符按 起始秒→音高 排序（和弦音 abcjs 输出无序）", async () => {
    const r = await extractNotes('X:1\nK:C\n"CEG"\n');
    const chord = r.notes.filter((n) => n.startSec === 0).map((n) => n.midi);
    expect(chord).toEqual([...chord].sort((a, b) => a - b));
  });

  it("低音区 ABC 记号正确解析（上游 binary 导出在此区间有 bug）", async () => {
    const r = await extractNotes("X:1\nK:C\nC,,,,E|\n");
    expect(r.notes.map((n) => n.midi)).toEqual([12, 64]);
  });

  it("非法 ABC 不抛异常，错误落warnings", async () => {
    const r = await extractNotes('X:1\nK:C\nQ "@@@"\nC ??? D |\n');
    expect(r.warnings.length).toBeGreaterThan(0);
    // abcjs 会尽力渲染出能识别的部分
    expect(r.notes.length).toBeGreaterThan(0);
  });

  it("warnings 已剥除 HTML 标签", async () => {
    const r = await extractNotes('X:1\nK:C\nQ "@@@"\n');
    expect(r.warnings.join("")).not.toContain("<span");
  });

  it("空串返回空结果且不抛", async () => {
    const r = await extractNotes("");
    expect(r.notes).toEqual([]);
    expect(r.bpm).toBe(120);
  });

  it("无曲头的纯文本不抛异常", async () => {
    await expect(extractNotes("这不是 ABC 记谱法")).resolves.toBeTruthy();
  });
});

describe("exportMidiBytes", () => {
  it("产出以 MThd 开头的标准 MIDI 文件", async () => {
    const bytes = await exportMidiBytes(await extractNotes(C_MAJOR_ABC), "T");
    expect(bytes).not.toBeNull();
    expect(Array.from(bytes!.slice(0, 4))).toEqual([0x4d, 0x54, 0x68, 0x64]);
  });

  it("音符与 tempo 可回读（往返一致）", async () => {
    const result = await extractNotes(C_MAJOR_ABC);
    const bytes = (await exportMidiBytes(result, "T"))!;
    const back = new Midi(toArrayBuffer(bytes));
    expect(back.tracks[0].notes.map((n) => n.midi)).toEqual(
      result.notes.map((n) => n.midi),
    );
    expect(back.header.tempos[0].bpm).toBeCloseTo(result.bpm, 0);
  });

  it("低音区音高不经错位（复现上游 binary 导出缺陷的那一区间）", async () => {
    const result = await extractNotes("X:1\nK:C\nC,,,,E|\n");
    const bytes = (await exportMidiBytes(result, "low"))!;
    const back = new Midi(toArrayBuffer(bytes));
    expect(back.tracks[0].notes.map((n) => n.midi)).toEqual([12, 64]);
  });

  it("无音符时返回 null", async () => {
    expect(await exportMidiBytes(await extractNotes(""), "x")).toBeNull();
  });
});

describe("renderAbcTune", () => {
  it("产出 SVG 子节点", async () => {
    const el = document.createElement("div");
    const tune = await renderAbcTune(el, C_MAJOR_ABC, "#000");
    expect(tune).not.toBeNull();
    expect(el.querySelector("svg")).not.toBeNull();
  });

  it("空串时清空容器并返回 null", async () => {
    const el = document.createElement("div");
    el.innerHTML = "<svg></svg>";
    expect(await renderAbcTune(el, "   ", "#000")).toBeNull();
    expect(el.childElementCount).toBe(0);
  });

  it("非法 ABC 不抛异常，且仍渲染出 tune（错误只进 warnings）", async () => {
    const el = document.createElement("div");
    const tune = await renderAbcTune(el, 'X:1\nK:C\nQ "@@@"\n', "#000");
    expect(tune).not.toBeNull();
    expect(tune?.warnings?.length).toBeGreaterThan(0);
  });
});

describe("DEFAULT_ABC", () => {
  it("含X: 曲头", () => {
    expect(DEFAULT_ABC).toMatch(/^X:/m);
  });

  it("能解析出非空音符（示例曲不得腐坏）", async () => {
    const r = await extractNotes(DEFAULT_ABC);
    expect(r.notes.length).toBeGreaterThan(0);
    expect(r.warnings).toEqual([]);
  });
});
