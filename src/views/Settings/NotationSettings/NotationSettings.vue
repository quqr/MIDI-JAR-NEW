<template>
  <SettingsPage
    :schema="notationPageSchema"
    i18n-prefix="settings.notationSettings"
  />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { notationPageSchema } from "./schema";
</script>
