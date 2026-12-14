<script setup lang="ts">
  import type { MedicalRecordDto } from '@medcore/shared/types';
  import { useQuery } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { apiFetch } from '~/utils/api';
  import { formatInr } from '~/utils/billing';
  import { labTestsQueryOptions } from '~/utils/queries';

  const props = defineProps<{
    record: MedicalRecordDto | null;
  }>();

  const emit = defineEmits<{
    close: [];
  }>();

  const toast = useToast();

  const testsQuery = useQuery(
    labTestsQueryOptions({
      activeOnly: true,
      enabled: computed(() => props.record !== null),
    }),
  );

  const selected = ref<string[]>([]);

  function toggleTest(testId: string, checked: boolean | 'indeterminate') {
    selected.value =
      checked === true
        ? [...new Set([...selected.value, testId])]
        : selected.value.filter((id) => id !== testId);
  }

  watch(
    () => props.record,
    (record) => {
      if (record) {
        selected.value = [];
      }
    },
  );

  const createMutation = useApiMutation({
    mutationFn: () =>
      apiFetch(`/api/medical-records/${encodeURIComponent(props.record!.id)}/lab-orders`, {
        method: 'POST',
        body: { items: selected.value.map((testId) => ({ testId })) },
      }),
    error: {
      title: 'Could not create lab order',
      fallback: 'Failed to create lab order',
    },
    invalidate: ['lab-orders'],
    onSuccess: () => {
      toast.add({
        color: 'success',
        title: 'Lab order created',
        description: 'The lab can now receive the sample.',
      });
      emit('close');
    },
  });
</script>

<template>
  <USlideover
    :open="record !== null"
    title="New lab order"
    description="Selected tests are sent to the laboratory queue."
    :ui="{ content: 'sm:max-w-2xl' }"
    @update:open="
      (open) => {
        if (!open) emit('close');
      }
    "
  >
    <template #body>
      <div v-if="record" class="space-y-4">
        <p v-if="testsQuery.isPending.value" class="text-sm text-muted">Loading lab tests…</p>
        <UAlert
          v-else-if="testsQuery.isError.value"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Could not load lab tests"
        />
        <UEmpty
          v-else-if="!testsQuery.data.value?.tests.length"
          icon="i-lucide-flask-conical"
          title="No lab tests configured"
          description="Ask the lab or hospital admin to add tests to the catalogue."
        />
        <div v-else class="space-y-2">
          <div
            v-for="test in testsQuery.data.value.tests"
            :key="test.id"
            class="flex items-center gap-3 rounded-md border border-default p-3"
          >
            <UCheckbox
              :model-value="selected.includes(test.id)"
              @update:model-value="toggleTest(test.id, $event)"
            />
            <span class="flex-1">
              <span class="font-medium">{{ test.name }}</span>
              <span class="block text-xs text-muted">
                {{ test.code }} · {{ test.unit }} · {{ formatInr(test.priceMinor) }}
              </span>
            </span>
          </div>
        </div>

        <p class="text-sm text-muted">{{ selected.length }} test(s) selected</p>

        <div class="flex justify-end gap-2">
          <UButton color="neutral" variant="ghost" label="Cancel" @click="emit('close')" />
          <UButton
            label="Create order"
            icon="i-lucide-flask-conical"
            :loading="createMutation.isPending.value"
            :disabled="!selected.length"
            @click="createMutation.mutate(undefined)"
          />
        </div>
      </div>
    </template>
  </USlideover>
</template>
