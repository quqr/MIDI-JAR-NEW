import type { RuleCatalogEntry, RuleGroup, RuleSeverity } from "../types";

/**
 * 内置规则目录（67 条）。
 * 元数据由源项目 `rules/groups/**` 的 `catalogNumber / id / group / defaultSeverity` 提取；
 * 编号缺口（C.4、H.1–H.12）在源项目中同样不存在。
 * V1 全部为 `not-ported`：目录可见、严重度只读锁定，运行时只产生 skip（见 ADR 0038）。
 * 用元组表压缩行数，避免单文件超过 500 行上限。
 */
type CatalogRow = readonly [string, string, RuleGroup, RuleSeverity];

const ROWS: readonly CatalogRow[] = [
  ["A.1", "voice.range", "voice", "warning"],
  ["A.2", "voice.polyphonic-overlap", "voice", "error"],
  ["A.3", "voice.crossing", "voice", "error"],
  ["A.4", "voice.upper-spacing", "voice", "warning"],
  ["A.5", "voice.incomplete-satb", "voice", "suggestion"],
  ["B.1", "melody.leap-over-octave", "melody", "error"],
  ["B.2", "melody.large-leap", "melody", "suggestion"],
  ["B.3", "melody.augmented-interval", "melody", "warning"],
  ["B.4", "melody.diminished-interval", "melody", "warning"],
  ["B.5", "melody.tritone", "melody", "warning"],
  ["B.6", "melody.leap-recovery", "melody", "off"],
  ["B.7", "melody.consecutive-leaps", "melody", "suggestion"],
  ["C.1", "voice-leading.overlap", "voiceLeading", "warning"],
  ["C.2", "voice-leading.parallel-fifths", "voiceLeading", "error"],
  ["C.3", "voice-leading.parallel-octaves", "voiceLeading", "error"],
  ["C.5", "voice-leading.hidden-fifth", "voiceLeading", "warning"],
  ["C.6", "voice-leading.hidden-octave", "voiceLeading", "warning"],
  [
    "C.7",
    "voice-leading.cross-relation-simultaneous",
    "voiceLeading",
    "warning",
  ],
  [
    "C.8",
    "voice-leading.cross-relation-successive",
    "voiceLeading",
    "suggestion",
  ],
  ["C.9", "voice-leading.all-voices-similar", "voiceLeading", "suggestion"],
  ["D.1", "chord.unclassified-nonchord-tone", "chord", "warning"],
  ["D.2", "chord.incomplete-members", "chord", "warning"],
  ["D.3", "chord.inversion-bass", "chord", "error"],
  ["D.4", "chord.interpretation-identity-conflict", "chord", "error"],
  ["D.5", "chord.triad-root-position-doubling", "chord", "suggestion"],
  ["D.6", "chord.first-inversion-doubling", "chord", "suggestion"],
  ["D.7", "chord.second-inversion-voicing", "chord", "warning"],
  ["D.8", "chord.doubled-leading-tone", "chord", "error"],
  ["D.9", "chord.doubled-seventh", "chord", "error"],
  ["D.10", "chord.doubled-altered-tendency-tone", "chord", "error"],
  ["D.11", "chord.dominant-ninth-voicing", "chord", "error"],
  ["D.12", "chord.dominant-ninth-root-spacing", "chord", "error"],
  ["D.13", "chord.augmented-sixth-voicing", "chord", "error"],
  ["E.1", "resolution.leading-tone", "resolution", "warning"],
  ["E.2", "resolution.chord-seventh", "resolution", "warning"],
  ["E.3", "resolution.dominant-ninth", "resolution", "warning"],
  ["E.4", "resolution.altered-tone", "resolution", "warning"],
  ["E.5", "resolution.augmented-sixth", "resolution", "error"],
  ["E.6", "resolution.altered-dominant-fifth", "resolution", "warning"],
  ["F.1", "nonchord.passing-tone", "nonchord", "warning"],
  ["F.2", "nonchord.neighbor-tone", "nonchord", "warning"],
  ["F.3", "nonchord.suspension-preparation", "nonchord", "warning"],
  ["F.4", "nonchord.suspension-resolution", "nonchord", "warning"],
  ["F.5", "nonchord.retardation", "nonchord", "warning"],
  ["F.6", "nonchord.appoggiatura", "nonchord", "warning"],
  ["F.7", "nonchord.anticipation", "nonchord", "warning"],
  ["F.8", "nonchord.pedal-point", "nonchord", "warning"],
  ["G.1", "function.retrogression", "function", "warning"],
  ["G.2", "function.applied-dominant-target", "function", "warning"],
  ["G.3", "function.double-dominant-target", "function", "warning"],
  ["G.4", "function.cadential64-target", "function", "error"],
  ["G.5", "function.deceptive-cadence-target", "function", "warning"],
  ["G.6", "function.ambiguous-connection", "function", "suggestion"],
  ["H.13", "connection.second-inversion-context", "connection", "warning"],
  ["I.1", "connection.common-tone-fourth-fifth", "connection", "suggestion"],
  [
    "I.2",
    "connection.second-relation-contrary-motion",
    "connection",
    "suggestion",
  ],
  ["I.3", "connection.common-tone-third", "connection", "suggestion"],
  ["I.4", "connection.nonparsimonious-motion", "connection", "suggestion"],
  ["J.1", "rhythm.harmonic-syncopation", "rhythm", "warning"],
  ["J.2", "cadence.cadential64-metric-position", "cadence", "warning"],
  ["J.3", "cadence.bass-formula", "cadence", "warning"],
  ["J.4", "cadence.perfect-authentic-soprano", "cadence", "warning"],
  ["J.5", "cadence.unstable-ending", "cadence", "warning"],
  ["K.1", "tonality.unmarked-key-change", "tonality", "suggestion"],
  ["K.2", "tonality.pivot-reinterpretation", "tonality", "error"],
  ["K.3", "tonality.tonicization-modulation-conflict", "tonality", "warning"],
  ["K.4", "tonality.mixture-source", "tonality", "error"],
];

export const RULE_CATALOG: readonly RuleCatalogEntry[] = ROWS.map(
  ([catalogNumber, id, group, defaultSeverity]) => ({
    catalogNumber,
    id,
    group,
    defaultSeverity,
    labelKey: "satb.catalog." + catalogNumber.replace(".", "_") + ".name",
    status: "not-ported",
  }),
);

export const RULE_CATALOG_BY_NUMBER: ReadonlyMap<string, RuleCatalogEntry> =
  new Map(RULE_CATALOG.map((entry) => [entry.catalogNumber, entry]));

export const RULE_CATALOG_BY_ID: ReadonlyMap<string, RuleCatalogEntry> =
  new Map(RULE_CATALOG.map((entry) => [entry.id, entry]));
