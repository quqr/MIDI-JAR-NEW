<template>
  <SettingsPage
    :schema="magicPageSchema"
    i18n-prefix="settings.magicSettings"
  />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { magicPageSchema } from "./schema";
</script>
