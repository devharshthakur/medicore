<script setup lang="ts">
  import { createMedicalRecordEntrySchema } from '@medcore/shared/schemas';
  import type { MedicalRecordDto, PatientDto } from '@medcore/shared/types';
  import { useQuery } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatDateTime } from '~/utils/dates';
  import { medicalRecordsQueryOptions } from '~/utils/queries';

  const props = defineProps<{
    patient: PatientDto | null;
    currentDoctorId: string | null;
    canReadRecords: boolean;
  }>();

  const emit = defineEmits<{
    close: [];
  }>();

  const toast = useToast();
  const { user } = useAuth();

  const recordsQuery = useQuery(
    medicalRecordsQueryOptions(
      () => props.patient?.id,
      () => props.canReadRecords && props.patient !== null,
    ),
  );

  const noteForm = reactive({ content: '' });

  watch(
    () => props.patient,
    (patient, previousPatient) => {
      if (patient && patient.id !== previousPatient?.id) {
        noteForm.content = '';
      }
    },
  );

  const noteMutation = useApiMutation({
    mutationFn: ({ recordId, content }: { recordId: string; content: string }) =>
      apiFetch<{ entry: unknown }>(`/api/medical-records/${encodeURIComponent(recordId)}/entries`, {
        method: 'POST',
        body: { content },
      }),
    error: {
      title: 'Could not save clinical note',
      fallback: 'Failed to save clinical note',
    },
    invalidate: ['medical-records'],
    onSuccess: () => {
      noteForm.content = '';
      toast.add({
        color: 'success',
        title: 'Clinical note saved',
        description: 'The note was appended to the medical record.',
      });
    },
  });

  const recordsError = computed(() =>
    recordsQuery.error.value
      ? extractApiError(recordsQuery.error.value, 'Could not load medical records').message
      : null,
  );

  function canAddNote(record: MedicalRecordDto) {
    return (
      user.value?.role === 'doctor' &&
      record.doctorId === props.currentDoctorId &&
      record.appointmentStatus === 'in_progress'
    );
  }

  function saveNote(recordId: string) {
    noteMutation.mutate({ recordId, content: noteForm.content.trim() });
  }
</script>

<template>
  <USlideover
    :open="patient !== null"
    :title="patient ? `Medical record · ${patient.name}` : 'Medical record'"
    :description="patient ? `${patient.mrn} · ${patient.hospitalName}` : undefined"
    :ui="{ content: 'sm:max-w-2xl' }"
    @update:open="
      (open) => {
        if (!open) emit('close');
      }
    "
  >
    <template #body>
      <div v-if="patient" class="space-y-4">
        <UAlert
          v-if="recordsError"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Could not load medical records"
          :description="recordsError"
        >
          <template #actions>
            <UButton
              label="Try again"
              color="error"
              variant="outline"
              size="xs"
              @click="recordsQuery.refetch()"
            />
          </template>
        </UAlert>

        <p v-else-if="recordsQuery.isPending.value" class="text-sm text-muted">
          Loading medical records…
        </p>

        <UEmpty
          v-else-if="!recordsQuery.data.value?.records.length"
          icon="i-lucide-clipboard-list"
          title="No medical records yet"
          description="A record is created when the assigned doctor starts a confirmed encounter."
        />

        <div v-else class="space-y-4">
          <UCard
            v-for="record in recordsQuery.data.value.records"
            :key="record.id"
            :ui="{ body: 'space-y-3 p-4' }"
          >
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p class="font-medium text-highlighted">{{ record.doctorName }}</p>
                <p class="text-xs text-muted">
                  {{ formatDateTime(record.appointmentStartsAt) }}
                </p>
              </div>
              <UBadge
                :label="record.appointmentStatus.replaceAll('_', ' ')"
                color="neutral"
                variant="subtle"
                size="sm"
                class="capitalize"
              />
            </div>

            <p v-if="!record.entries.length" class="text-sm text-muted">
              No notes recorded for this encounter.
            </p>
            <ul v-else class="space-y-3">
              <li
                v-for="entry in record.entries"
                :key="entry.id"
                class="rounded-md border border-default p-3"
              >
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span class="font-medium text-default">{{ entry.authorName }}</span>
                  <span>{{ formatDateTime(entry.createdAt) }}</span>
                </div>
                <p class="mt-2 text-sm whitespace-pre-wrap text-default">
                  {{ entry.content }}
                </p>
              </li>
            </ul>

            <div v-if="canAddNote(record)" class="border-t border-default pt-3">
              <UForm
                :schema="createMedicalRecordEntrySchema"
                :state="noteForm"
                class="space-y-2"
                @submit="saveNote(record.id)"
              >
                <UFormField
                  name="content"
                  label="Clinical note"
                  description="Notes are permanent and cannot be edited or deleted."
                  required
                >
                  <UTextarea
                    v-model="noteForm.content"
                    :rows="3"
                    placeholder="Add a clinical note…"
                    class="w-full"
                  />
                </UFormField>
                <div class="flex justify-end">
                  <UButton
                    type="submit"
                    label="Save note"
                    icon="i-lucide-save"
                    size="xs"
                    :loading="noteMutation.isPending.value"
                    :disabled="!noteForm.content.trim()"
                  />
                </div>
              </UForm>
            </div>
          </UCard>
        </div>
      </div>
    </template>
  </USlideover>
</template>
