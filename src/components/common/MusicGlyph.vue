<script setup lang="ts">
import { computed } from "vue";
import { SMUFL_GLYPHS } from "./musicGlyphs";
import type { MusicGlyphName } from "./musicGlyphs";
const props = withDefaults(
  defineProps<{
    name: MusicGlyphName;
    size?: number;
    label?: string;
  }>(),
  { size: 16, label: undefined },
);
const char = computed(() => SMUFL_GLYPHS[props.name]);
const style = computed(() => ({ fontSize: `${props.size}px` }));
</script>
<template>
  <span
    class="music-glyph"
    :style="style"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
    >{{ char }}</span
  >
</template>
