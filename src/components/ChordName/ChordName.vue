<template>
  <div
    v-if="displaySymbol"
    class="inline-flex items-end text-accent"
    style="line-height: 1.2; vertical-align: baseline"
  >
    <span :class="[sizeClass.root, 'font-bold']">
      {{ latinSharpsFlats ? tonicPart : formatSharpsFlats(tonicPart) }}
    </span>

    <span
      :class="[sizeClass.quality, 'font-bold italic']"
      style="line-height: inherit"
    >
      <span
        :class="{ 'rounded bg-error/20': highlightAlterations }"
        style="margin: 0 0.05em"
      >
        {{ formatQuality(firstToken) }}
      </span>
      <template v-for="(part, index) in restTokens" :key="`${part}_${index}`">
        <sup
          :class="[
            sizeClass.sup,
            'italic',
            { 'rounded bg-info/20': highlightAlterations },
          ]"
          style="margin: 0 0.05em; font-weight: inherit"
        >
          {{ latinSharpsFlats ? part : formatSharpsFlats(part) }}
        </sup>
      </template>
    </span>

    <span
      v-if="!hideRoot && resolvedChord?.root"
      :class="[sizeClass.bass]"
      style="line-height: inherit; opacity: 0.5; margin-left: 0.25em"
    >
      /{{
        latinSharpsFlats
          ? resolvedChord.root
          : formatSharpsFlats(resolvedChord.root)
      }}
    </span>
  </div>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { get as resolveTonalChord, type Chord } from "@tonaljs/chord";
import {
  formatSharpsFlats,
  tokenizeChord,
  tokenizeChordType,
  formatQuality,
  ALIAS_NOTATION,
} from "@/helpers";
export type ChordNameSize = "sm" | "xl" | "2xl" | "6xl";
export interface ChordNameProps {
  chord: Chord | string | null;
  className?: string;
  notation?: "long" | "short" | "symbol" | "preferred" | number;
  hideRoot?: boolean;
  highlightAlterations?: boolean;
  latinSharpsFlats?: boolean;
  size?: ChordNameSize;
}
const props = withDefaults(defineProps<ChordNameProps>(), {
  className: "",
  notation: "preferred",
  hideRoot: false,
  highlightAlterations: false,
  latinSharpsFlats: undefined,
  chord: null,
  size: "xl",
});
type SizeClass = { root: string; quality: string; sup: string; bass: string };
const FONT_SIZE_MAP: Record<ChordNameSize, SizeClass> = {
  sm: {
    root: "text-sm",
    quality: "text-xs",
    sup: "text-[9px]",
    bass: "text-[10px]",
  },
  xl: { root: "text-xl", quality: "text-lg", sup: "text-sm", bass: "text-sm" },
  "2xl": {
    root: "text-3xl",
    quality: "text-2xl",
    sup: "text-base",
    bass: "text-base",
  },
  "6xl": {
    root: "text-6xl",
    quality: "text-4xl",
    sup: "text-2xl",
    bass: "text-2xl",
  },
};
const sizeClass = computed<SizeClass>(() => {
  return FONT_SIZE_MAP[props.size] ?? FONT_SIZE_MAP.xl;
});
const defaultNotation = ALIAS_NOTATION.short;
function getChordSymbol(
  chord: Chord,
  notation: "long" | "short" | "symbol" | number,
): string {
  if (!chord) return "";
  if (typeof notation === "string") {
    const aliasKey = ALIAS_NOTATION[notation as keyof typeof ALIAS_NOTATION];
    if (aliasKey !== undefined && chord.aliases[aliasKey] !== undefined) {
      return chord.tonic + chord.aliases[aliasKey];
    }
  } else if (
    typeof notation === "number" &&
    chord.aliases[notation] !== undefined
  ) {
    return chord.tonic + chord.aliases[notation];
  }
  const shortAliasKey = ALIAS_NOTATION.short;
  if (chord.aliases[shortAliasKey] !== undefined) {
    return chord.tonic + chord.aliases[shortAliasKey];
  }
  return chord.symbol;
}
const resolvedChord = computed<Chord | null>(() => {
  const raw = props.chord;
  if (!raw) return null;
  const chord = typeof raw === "string" ? resolveTonalChord(raw) : raw;
  return chord && !chord.empty ? chord : null;
});
const displaySymbol = computed(() => {
  const chord = resolvedChord.value;
  if (!chord) return "";
  if (props.notation === "preferred") {
    return chord.symbol || getChordSymbol(chord, defaultNotation);
  }
  return getChordSymbol(chord, props.notation);
});
const tonicPart = computed(() => {
  if (!displaySymbol.value) return "";
  const [tonic] = tokenizeChord(displaySymbol.value);
  return tonic;
});
const chordTokens = computed(() => {
  if (!displaySymbol.value) return [];
  const [, type] = tokenizeChord(displaySymbol.value);
  return tokenizeChordType(type);
});
const firstToken = computed(() => chordTokens.value[0] || "");
const restTokens = computed(() => chordTokens.value.slice(1));
</script>
