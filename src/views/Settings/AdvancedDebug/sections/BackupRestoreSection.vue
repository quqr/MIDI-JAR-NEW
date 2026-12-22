<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { Icon } from "@/components/Icon";
import { SettingsCollapse } from "@/components/Settings";
import { useFilePicker } from "@/composables/useFilePicker";
import {
  applyBackup,
  buildBackup,
  parseBackup,
  serializeBackup,
  type BackupFile,
  type BackupImportError,
} from "@/helpers/backup";
defineProps<{
  open: boolean;
  searchQuery?: string;
}>();
const emit = defineEmits<{
  (e: "update:open", value: boolean): void;
}>();
const { t, te } = useI18n();
const { openFile, saveFile } = useFilePicker();
const busy = ref(false);
const statusType = ref<"success" | "error" | "info">("info");
const statusMessage = ref("");
const pendingImport = ref<{
  file: BackupFile;
  fileName: string;
} | null>(null);
function backupFileName(): string {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\..+$/, "");
  return `midi-jar-backup-${stamp}.json`;
}
function setStatus(type: "success" | "error" | "info", message: string) {
  statusType.value = type;
  statusMessage.value = message;
}
function errorText(code: BackupImportError, keys: string[] = []): string {
  const key = `advancedDebug.backup.errors.${code}`;
  const base = te(key) ? t(key) : code;
  return keys.length > 0 ? `${base} (${keys.join(", ")})` : base;
}
async function handleExport() {
  if (busy.value) return;
  busy.value = true;
  try {
    const result = buildBackup();
    if (result.includedKeys.length === 0) {
      setStatus("info", t("advancedDebug.backup.exportEmpty"));
      return;
    }
    const name = backupFileName();
    await saveFile(
      name,
      new Blob([serializeBackup(result)], { type: "application/json" }),
      "application/json",
    );
    setStatus(
      "success",
      t("advancedDebug.backup.exportDone", {
        count: result.includedKeys.length,
        file: name,
      }),
    );
  } catch {
    setStatus("error", errorText("write"));
  } finally {
    busy.value = false;
  }
}
async function handlePickImport() {
  if (busy.value) return;
  busy.value = true;
  pendingImport.value = null;
  try {
    const picked = await openFile(".json");
    if (!picked) return;
    const text = new TextDecoder().decode(picked.data);
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      setStatus("error", errorText(parsed.error));
      return;
    }
    pendingImport.value = { file: parsed.file, fileName: picked.name };
  } catch {
    setStatus("error", t("advancedDebug.backup.errors.read"));
  } finally {
    busy.value = false;
  }
}
function confirmImport() {
  const pending = pendingImport.value;
  if (!pending) return;
  const result = applyBackup(pending.file);
  if (!result.ok) {
    const keys = result.invalidKeys ?? [];
    setStatus("error", errorText(result.error ?? "write", keys));
    pendingImport.value = null;
    return;
  }
  pendingImport.value = null;
  setStatus(
    "success",
    t("advancedDebug.backup.importDone", {
      applied: result.applied.length,
      skipped: result.skipped.length,
      missing: result.missing.length,
    }),
  );
}
function cancelImport() {
  pendingImport.value = null;
}
function reloadPage() {
  window.location.reload();
}
</script>
<template>
  <SettingsCollapse
    :open="open"
    :title="t('advancedDebug.backup.title')"
    @update:open="emit('update:open', $event)"
  >
    <div class="space-y-3">
      <p class="text-xs text-base-content/70">
        {{ t("advancedDebug.backup.description") }}
      </p>
      <div class="flex flex-wrap gap-2">
        <button
          class="btn btn-primary btn-sm gap-1"
          :disabled="busy"
          data-testid="backup-export"
          @click="handleExport"
        >
          <Icon name="download" :size="16" />
          <span>{{ t("advancedDebug.backup.export") }}</span>
        </button>
        <button
          class="btn btn-outline btn-sm gap-1"
          :disabled="busy"
          data-testid="backup-import"
          @click="handlePickImport"
        >
          <Icon name="upload" :size="16" />
          <span>{{ t("advancedDebug.backup.import") }}</span>
        </button>
      </div>

      <div
        v-if="pendingImport"
        class="rounded-lg border border-warning/50 bg-warning/10 p-3 space-y-2"
        role="alertdialog"
      >
        <p class="text-sm">
          {{
            t("advancedDebug.backup.importPreview", {
              file: pendingImport.fileName,
              time:
                pendingImport.file.exportedAt ||
                t("advancedDebug.backup.unknownTime"),
              count: Object.keys(pendingImport.file.data).length,
            })
          }}
        </p>
        <div class="flex gap-2">
          <button
            class="btn btn-warning btn-sm"
            data-testid="backup-confirm-import"
            @click="confirmImport"
          >
            {{ t("advancedDebug.backup.importConfirm") }}
          </button>
          <button class="btn btn-ghost btn-sm" @click="cancelImport">
            {{ t("common.cancel") }}
          </button>
        </div>
      </div>

      <div
        v-if="statusMessage"
        class="alert py-2 text-xs"
        :class="{
          'alert-success': statusType === 'success',
          'alert-error': statusType === 'error',
          'alert-info': statusType === 'info',
        }"
        role="status"
        data-testid="backup-status"
      >
        <span>{{ statusMessage }}</span>
        <button
          v-if="statusType === 'success'"
          class="btn btn-xs"
          data-testid="backup-reload"
          @click="reloadPage"
        >
          {{ t("advancedDebug.backup.reload") }}
        </button>
      </div>
    </div>
  </SettingsCollapse>
</template>
