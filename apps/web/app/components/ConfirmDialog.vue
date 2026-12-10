<script setup lang="ts">
  import type { ConfirmDialogOptions } from '~/composables/useConfirmDialog';

  const props = defineProps<ConfirmDialogOptions>();

  const emit = defineEmits<{
    close: [confirmed: boolean];
  }>();

  const open = defineModel<boolean>('open', { default: false });
  const loading = shallowRef(false);

  function cancel() {
    emit('close', false);
  }

  async function handleConfirm() {
    loading.value = true;

    try {
      await props.onConfirm?.();
      emit('close', true);
    } catch {
      // The caller reports the failure; leave the dialog open for retry or cancel.
    } finally {
      loading.value = false;
    }
  }
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :description="description"
    :close="false"
    :dismissible="false"
    :ui="{ footer: 'justify-end' }"
  >
    <template #footer>
      <UButton
        label="Cancel"
        color="neutral"
        variant="outline"
        :disabled="loading"
        @click="cancel"
      />
      <UButton
        :label="confirmLabel"
        :color="confirmColor ?? 'error'"
        :icon="confirmIcon"
        :loading="loading"
        @click="handleConfirm"
      />
    </template>
  </UModal>
</template>
