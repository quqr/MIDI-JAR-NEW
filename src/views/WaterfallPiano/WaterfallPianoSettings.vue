<template>
  <SettingsPage :schema="waterfallPageSchema" i18n-prefix="WaterfallPiano" />
</template>
<script setup lang="ts">
import { SettingsPage } from "@/components/Settings";
import { waterfallPageSchema } from "./pageSchema";
</script>
