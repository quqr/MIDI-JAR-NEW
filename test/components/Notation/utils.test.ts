import { describe, it, expect, beforeAll } from "vitest";
import { StaveNote } from "vexflow";
import { getVoice, noteToVex } from "@/components/Notation/utils";
import { loadVexFlow } from "@/components/Notation/vexflow";

// getVoice 改为从懒加载器取 VexFlow 运行时，测试需先备好引擎
beforeAll(async () => {
  await loadVexFlow();
});

describe("noteToVex", () => {
  it("解析带八度音名（含升号）", () => {
    const vn = noteToVex("C#4");
    expect(vn).not.toBeNull();
    expect(vn!.key).toBe("c#/4");
    expect(vn!.clef).toBe("treble");
  });
  it("缺八度返回 null（防止 undefined 溜进数据链）", () => {
    expect(noteToVex("C#")).toBeNull();
  });
});

describe("getVoice sequential", () => {
  it("每音独立 StaveNote（和弦模式则是单 StaveNote 多 key）", () => {
    const notes = ["C4", "E4", "G4"];
    const seq = getVoice(notes, "treble", false, "1", true);
    const chord = getVoice(notes, "treble", false, "1", false);
    expect(seq).not.toBeNull();
    expect(chord).not.toBeNull();
    const seqNotes = seq!.getTickables();
    const chordNotes = chord!.getTickables();
    // 序列：3 个独立音符
    expect(seqNotes).toHaveLength(3);
    // 和弦：1 个音符含 3 个 key
    expect(chordNotes).toHaveLength(1);
    const staveChord = chordNotes[0] as StaveNote;
    expect(staveChord.getKeys()).toHaveLength(3);
  });
  it("全音符时长强制转四分音符（多音挤爆 stave 修复）", () => {
    const scale = ["C4", "D4", "E4", "F4", "G4", "A4", "B4"];
    const voice = getVoice(scale, "treble", false, "1", true)!;
    for (const tickable of voice.getTickables()) {
      expect((tickable as StaveNote).getDuration()).toBe("4");
    }
  });
});
