<template>
  <SettingsPage
    :schema="scorePageSchema"
    i18n-prefix="settings.scoreSettings"
  />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { scorePageSchema } from "./schema";
</script>
