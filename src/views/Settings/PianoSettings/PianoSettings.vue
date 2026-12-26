<template>
  <SettingsPage
    :schema="pianoPageSchema"
    i18n-prefix="settings.pianoSettings"
  />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { pianoPageSchema } from "./schema";
</script>
