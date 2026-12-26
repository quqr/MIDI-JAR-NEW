<template>
  <SettingsPage
    :schema="quizPageSchema"
    i18n-prefix="settings.quizSettings"
  />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { quizPageSchema } from "./schema";
</script>
