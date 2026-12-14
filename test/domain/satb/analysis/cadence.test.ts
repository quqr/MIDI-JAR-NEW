import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import {
  resolveChordIdentity,
  semanticsFromChordDraft,
  type ChordDraft,
  type ChordIdentity,
  type KeyReference,
} from "@/domain/satb/model/chord";
import { spellMidi } from "@/domain/satb/model/pitch";
import {
  createEmptySession,
  getVoiceTrack,
  type ChordRegion,
  type NoteEvent,
  type SatbSession,
} from "@/domain/satb/model/session";
import { detectProjectCadences } from "@/domain/satb/harmony/cadence";
import {
  annotationFromCadenceCandidate,
  matchingObservedCadence,
  reviewObservedCadenceAnnotation,
} from "@/domain/satb/harmony/cadence/model";
import { authenticBassFormula } from "@/domain/satb/harmony/cadence/bassFormula";
import type { CadenceAnnotation } from "@/domain/satb/model/cadence";
import { phraseInferenceFingerprint } from "@/domain/satb/harmony/phrase/fingerprint";
import { phraseInputOf } from "@/domain/satb/harmony/phrase/input";

/**
 * 终止式检测的会话级断言。
 * 来源：SATB-Master `harmony/cadence/__tests__/detect.test.ts` 等文件中
 * 只依赖「空工程 + 音符网格 + 和弦区段」的用例。
 *
 * 其余四分之三的源用例（K46 准备左界、顿奏稀疏收束、多利亚变格、局部调性等）
 * 全部以 `.satbt` 文本编译器（`compileScoreText`）构造谱面；该子系统尚未移植，
 * 属于后续里程碑，这里不重写其断言。
 */

const C_MAJOR: KeyReference = { tonic: { step: "C", alter: 0 }, mode: "major" };

function chord(
  id: string,
  startTick: number,
  draft: Partial<ChordDraft> = {},
): ChordRegion {
  const resolved: ChordDraft = {
    degree: 1,
    degreeAlteration: 0,
    quality: "major",
    inversion: 0,
    localKey: C_MAJOR,
    source: "manual",
    confidence: "certain",
    ...draft,
  };
  return {
    id,
    startTick,
    durationTicks: PPQ,
    identity: resolveChordIdentity(resolved, C_MAJOR),
    semantics: semanticsFromChordDraft(resolved),
    locked: false,
  };
}

function note(
  id: string,
  startTick: number,
  midi: number,
  duration = PPQ,
): NoteEvent {
  return {
    id,
    startTick,
    durationTicks: duration,
    pitch: spellMidi(midi),
    velocity: 88,
    locked: false,
    spellingSource: "manual",
  };
}

/** V–I 两拍，四声部完整（目标工程原生会话）。 */
function dominantToTonic(): SatbSession {
  const session = createEmptySession();
  session.lengthTicks = PPQ * 2;
  getVoiceTrack(session, "soprano")!.notes = [
    note("s-v", 0, 74),
    note("s-i", PPQ, 72),
  ];
  getVoiceTrack(session, "alto")!.notes = [
    note("a-v", 0, 67),
    note("a-i", PPQ, 67),
  ];
  getVoiceTrack(session, "tenor")!.notes = [
    note("t-v", 0, 59),
    note("t-i", PPQ, 64),
  ];
  getVoiceTrack(session, "bass")!.notes = [
    note("b-v", 0, 43),
    note("b-i", PPQ, 36),
  ];
  session.chordTrack.regions = [
    chord("dominant", 0, { degree: 5 }),
    chord("tonic", PPQ, { degree: 1 }),
  ];
  return session;
}

describe("终止候选检测", () => {
  it("只在乐句末端识别 D -> T 为全终止", () => {
    const candidates = detectProjectCadences(dominantToTonic());

    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      kind: "full",
      form: "authentic",
      completion: "perfect",
      fromTick: 0,
      toTick: PPQ * 2,
      confidence: "certain",
    });
  });

  it("终止随真实谱尾定位，未标和声的后续音符不能算作尾部静音", () => {
    const session = dominantToTonic();
    session.lengthTicks += PPQ;
    expect(detectProjectCadences(session)).toMatchObject([
      { kind: "full", toTick: 2 * PPQ },
    ]);

    getVoiceTrack(session, "soprano")!.notes.push(note("extra", 2 * PPQ, 60));
    expect(detectProjectCadences(session)).toEqual([]);
  });

  it("乐句中间的 D -> T 不产生全终止，而前半句停在属上", () => {
    const session = dominantToTonic();
    session.phraseBoundaries = [
      { id: "middle", tick: PPQ, source: "manual", confidence: "certain" },
    ];
    const candidates = detectProjectCadences(session);

    expect(candidates.some((item) => item.kind === "full")).toBe(false);
    expect(candidates.find((item) => item.kind === "half")).toMatchObject({
      form: "authentic",
      toTick: PPQ,
    });
  });

  it("乐句置信度会限制终止置信度", () => {
    const session = dominantToTonic();
    session.phraseBoundaries = [
      {
        id: "probable",
        tick: PPQ,
        source: "inferred",
        confidence: "probable",
        inferenceFingerprint: phraseInferenceFingerprint(
          phraseInputOf(session),
        ),
      },
    ];
    const candidates = detectProjectCadences(session);

    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.every((item) => item.confidence !== "certain")).toBe(
      true,
    );
  });
});

function identity(
  degree: 1 | 5,
  quality: "major" | "minor" | "dominant7",
  bass?: ChordIdentity["bass"],
): ChordIdentity {
  const draft: ChordDraft = {
    degree,
    degreeAlteration: 0,
    quality,
    inversion: 0,
    localKey: C_MAJOR,
    source: "manual",
    confidence: "certain",
  };
  const resolved = resolveChordIdentity(draft, C_MAJOR);
  return bass ? { ...resolved, bass } : resolved;
}

describe("正格低音公式", () => {
  const g = { step: "G", alter: 0 } as const;
  const c = { step: "C", alter: 0 } as const;
  const b = { step: "B", alter: 0 } as const;
  const e = { step: "E", alter: 0 } as const;

  it("原位 V–I 判为根音进行，转位属判为倒置", () => {
    const dominant = identity(5, "major");
    const tonic = identity(1, "major");
    expect(authenticBassFormula(C_MAJOR, dominant, tonic, g, c)).toBe("root");
    expect(
      authenticBassFormula(C_MAJOR, { ...dominant, bass: b }, tonic, b, c),
    ).toBe("inverted");
  });

  it("实写低音与标记低音不符时不作判定", () => {
    const dominant = identity(5, "major");
    const tonic = identity(1, "major");
    expect(
      authenticBassFormula(C_MAJOR, dominant, tonic, e, c),
    ).toBeUndefined();
  });

  it("属和弦根音不是五级、主和弦根音不是主音时都不算正格公式", () => {
    const tonic = identity(1, "major");
    expect(
      authenticBassFormula(C_MAJOR, identity(1, "major"), tonic, c, c),
    ).toBeUndefined();
    expect(
      authenticBassFormula(
        C_MAJOR,
        identity(5, "major"),
        identity(5, "major"),
        g,
        g,
      ),
    ).toBeUndefined();
  });

  it("主和弦为第二转位时拒绝判定，六三转位仍算倒置", () => {
    const dominant = identity(5, "dominant7");
    const tonic = identity(1, "major");
    expect(
      authenticBassFormula(C_MAJOR, dominant, { ...tonic, bass: g }, g, g),
    ).toBeUndefined();
    expect(
      authenticBassFormula(C_MAJOR, dominant, { ...tonic, bass: e }, g, e),
    ).toBe("inverted");
  });
});

describe("终止标注与候选的对应", () => {
  const candidate = {
    id: "cadence:p1:full:s1:s2",
    phraseId: "p1",
    fromTick: 0,
    landingTick: PPQ,
    toTick: PPQ * 2,
    observedLandingTick: PPQ,
    kind: "full" as const,
    form: "authentic" as const,
    completion: "perfect" as const,
    confidence: "certain" as const,
    score: 96,
    spanIds: ["s1", "s2"],
    chordIds: ["c1", "c2"],
    evidence: [],
  };

  it("被接受的候选写回后与候选一一对应", () => {
    const annotation = annotationFromCadenceCandidate(candidate, "a1");
    expect(annotation).toMatchObject({
      id: "a1",
      source: "accepted-candidate",
      observedLandingTick: PPQ,
      confidence: "certain",
      locked: false,
    });
    expect(matchingObservedCadence(annotation, [candidate])?.id).toBe(
      candidate.id,
    );
  });

  it("候选消失后标注转为过期，候选回来后又恢复", () => {
    const annotation = annotationFromCadenceCandidate(candidate, "a1");
    const stale = reviewObservedCadenceAnnotation(annotation, []);
    expect(stale.stale).toBe(true);
    expect(reviewObservedCadenceAnnotation(stale, [candidate]).stale).toBe(
      false,
    );
  });

  it("人工标注不参与候选匹配", () => {
    const manual: CadenceAnnotation = {
      id: "m1",
      phraseId: "p1",
      fromTick: 0,
      toTick: PPQ,
      kind: "half",
      source: "manual",
      confidence: "probable",
      locked: true,
      observedLandingTick: PPQ,
    };
    expect(matchingObservedCadence(manual, [candidate])).toBeUndefined();
    // 人工标注通常不带 observedLandingTick；带了就不再被接受为候选范围。
    expect(reviewObservedCadenceAnnotation(manual, []).stale).toBe(true);
  });
});
