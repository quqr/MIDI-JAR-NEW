<template>
  <SettingsPage
    :schema="soundPageSchema"
    i18n-prefix="settings.soundSettings"
  />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { soundPageSchema } from "./schema";
</script>
