<template>
  <SettingsPage
    :schema="dataPageSchema"
    i18n-prefix="settings.dataSettings"
  />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { dataPageSchema } from "./schema";
</script>
