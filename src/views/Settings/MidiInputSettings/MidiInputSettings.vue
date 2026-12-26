<template>
  <SettingsPage
    :schema="midiInputPageSchema"
    i18n-prefix="settings.midiInputSettings"
  />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { midiInputPageSchema } from "./schema";
</script>
