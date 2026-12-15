<script setup lang="ts">
  import { PRESCRIPTION_FREQUENCIES, type PrescriptionFrequency } from '@medcore/shared/constants';
  import type { MedicalRecordDto } from '@medcore/shared/types';
  import { useQuery } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { apiFetch } from '~/utils/api';
  import { medicinesQueryOptions } from '~/utils/queries';

  const props = defineProps<{
    record: MedicalRecordDto | null;
  }>();

  const emit = defineEmits<{
    close: [];
  }>();

  const toast = useToast();

  const medicinesQuery = useQuery(
    medicinesQueryOptions({
      activeOnly: true,
      enabled: computed(() => props.record !== null),
    }),
  );

  const medicineOptions = computed(() =>
    (medicinesQuery.data.value?.medicines ?? []).map((medicine) => ({
      label: `${medicine.name} (${medicine.form})`,
      value: medicine.id,
    })),
  );

  interface ItemDraft {
    medicineId: string;
    dosage: string;
    frequency: PrescriptionFrequency;
    durationDays: string;
    instructions: string;
    quantity: string;
  }

  function emptyItem(): ItemDraft {
    return {
      medicineId: '',
      dosage: '',
      frequency: 'BD',
      durationDays: '5',
      instructions: '',
      quantity: '1',
    };
  }

  const items = ref<ItemDraft[]>([emptyItem()]);
  const signatureFile = ref<File | null>(null);

  watch(
    () => props.record,
    (record) => {
      if (record) {
        items.value = [emptyItem()];
        signatureFile.value = null;
      }
    },
  );

  const frequencyOptions = PRESCRIPTION_FREQUENCIES.map((frequency) => ({
    label: frequency,
    value: frequency,
  }));

  const createMutation = useApiMutation({
    mutationFn: async () => {
      if (signatureFile.value) {
        const form = new FormData();
        form.set('file', signatureFile.value);
        await apiFetch('/api/doctors/me/signature', { method: 'POST', body: form });
      }
      return apiFetch(
        `/api/medical-records/${encodeURIComponent(props.record!.id)}/prescriptions`,
        {
          method: 'POST',
          body: {
            items: items.value.map((item) => ({
              medicineId: item.medicineId,
              dosage: item.dosage.trim(),
              frequency: item.frequency,
              durationDays: Number(item.durationDays),
              instructions: item.instructions.trim() || null,
              quantity: Number(item.quantity),
            })),
          },
        },
      );
    },
    error: {
      title: 'Could not issue prescription',
      fallback: 'Failed to issue prescription',
    },
    invalidate: ['prescriptions'],
    onSuccess: () => {
      toast.add({
        color: 'success',
        title: 'Prescription issued',
        description: 'The pharmacist can now verify and dispense it.',
      });
      emit('close');
    },
  });

  function submit() {
    if (!props.record) return;
    if (items.value.some((item) => !item.medicineId || !item.dosage.trim())) {
      toast.add({
        color: 'error',
        title: 'Incomplete prescription',
        description: 'Every item needs a medicine and a dosage.',
      });
      return;
    }
    createMutation.mutate(undefined);
  }
</script>

<template>
  <USlideover
    :open="record !== null"
    title="New prescription"
    description="Items are filled from the pharmacy inventory."
    :ui="{ content: 'sm:max-w-2xl' }"
    @update:open="
      (open) => {
        if (!open) emit('close');
      }
    "
  >
    <template #body>
      <div v-if="record" class="space-y-4">
        <UAlert
          v-if="medicinesQuery.isError.value"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Could not load medicines"
          description="Add medicines and batches in the pharmacy module first."
        />
        <p v-else-if="medicinesQuery.isPending.value" class="text-sm text-muted">
          Loading medicines…
        </p>
        <UEmpty
          v-else-if="!medicinesQuery.data.value?.medicines.length"
          icon="i-lucide-pill"
          title="No medicines available"
          description="Ask the pharmacist to add medicines to the inventory."
        />

        <div
          v-for="(item, index) in items"
          :key="index"
          class="space-y-3 rounded-md border border-default p-3"
        >
          <div class="flex items-center justify-between">
            <p class="text-sm font-medium">Item {{ index + 1 }}</p>
            <UButton
              v-if="items.length > 1"
              size="xs"
              color="error"
              variant="ghost"
              icon="i-lucide-trash-2"
              aria-label="Remove item"
              @click="items.splice(index, 1)"
            />
          </div>
          <UFormField label="Medicine" required>
            <USelect
              v-model="item.medicineId"
              :items="medicineOptions"
              placeholder="Search medicines"
              class="w-full"
            />
          </UFormField>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <UFormField label="Dosage" required>
              <UInput v-model="item.dosage" placeholder="500 mg" class="w-full" />
            </UFormField>
            <UFormField label="Frequency">
              <USelect v-model="item.frequency" :items="frequencyOptions" class="w-full" />
            </UFormField>
            <UFormField label="Duration (days)">
              <UInput v-model="item.durationDays" type="number" min="1" class="w-full" />
            </UFormField>
            <UFormField label="Quantity">
              <UInput v-model="item.quantity" type="number" min="1" class="w-full" />
            </UFormField>
          </div>
          <UFormField label="Instructions">
            <UInput v-model="item.instructions" placeholder="Take after food" class="w-full" />
          </UFormField>
        </div>

        <UButton
          variant="soft"
          icon="i-lucide-plus"
          label="Add medicine"
          :disabled="items.length >= 30"
          @click="items.push(emptyItem())"
        />

        <UFormField
          label="Doctor signature (optional)"
          description="Stored once and printed on every prescription PDF."
        >
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            class="text-sm"
            @change="
              (event) => (signatureFile = (event.target as HTMLInputElement).files?.[0] ?? null)
            "
          />
        </UFormField>

        <div class="flex justify-end gap-2">
          <UButton color="neutral" variant="ghost" label="Cancel" @click="emit('close')" />
          <UButton
            label="Issue prescription"
            icon="i-lucide-send"
            :loading="createMutation.isPending.value"
            :disabled="!medicineOptions.length"
            @click="submit"
          />
        </div>
      </div>
    </template>
  </USlideover>
</template>
