<template>
  <SettingsPage
    :schema="cursorPageSchema"
    i18n-prefix="settings.cursorSettings"
  />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { cursorPageSchema } from "./schema";
</script>
