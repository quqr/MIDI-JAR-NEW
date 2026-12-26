<template>
  <SettingsPage
    :schema="chordDictionaryPageSchema"
    i18n-prefix="settings.chordDictionarySettings"
  />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { chordDictionaryPageSchema } from "./schema";
</script>
