<template>
  <SettingsPage
    :schema="generalPageSchema"
    i18n-prefix="settings.generalSettings"
  />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { generalPageSchema } from "./schema";
</script>
