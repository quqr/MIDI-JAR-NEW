<template>
  <SettingsSection>
    <div class="grid grid-cols-1 gap-4 m-4">
      <BackupRestoreSection v-model:open="backupOpen" />
      <CacheManagementSection v-model:open="cacheOpen" />
    </div>
  </SettingsSection>
</template>
<script setup lang="ts">
import { ref } from "vue";
import { SettingsSection } from "@/components/Settings";
import BackupRestoreSection from "./sections/BackupRestoreSection.vue";
import CacheManagementSection from "./sections/CacheManagementSection.vue";
const backupOpen = ref(true);
const cacheOpen = ref(true);
</script>
