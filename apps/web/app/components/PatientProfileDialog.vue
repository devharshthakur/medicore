<script setup lang="ts">
  import {
    createPatientSchema,
    updatePatientSchema,
    type CreatePatientInput,
    type UpdatePatientInput,
  } from '@medcore/shared/schemas';
  import type { CandidateUserDto, PatientDto, PatientResponse } from '@medcore/shared/types';
  import type { FormSubmitEvent } from '@nuxt/ui';
  import PatientProfileFields from '~/components/PatientProfileFields.vue';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { apiFetch } from '~/utils/api';
  import { createPatientFormState, toPatientProfileInput } from '~/utils/clinical';

  const props = defineProps<{
    patient: PatientDto | null;
    candidates: CandidateUserDto[];
    candidatesPending: boolean;
    isSuperAdmin: boolean;
  }>();

  const emit = defineEmits<{
    saved: [patient: PatientDto];
  }>();

  const open = defineModel<boolean>('open', { default: false });

  const toast = useToast();

  const form = reactive({ ...createPatientFormState(), userId: '', mrn: '' });

  function initializeForm() {
    Object.assign(form, createPatientFormState(props.patient), {
      userId: props.candidates[0]?.id ?? '',
      mrn: props.patient?.mrn ?? '',
    });
  }

  watch(open, (isOpen) => {
    if (isOpen) {
      initializeForm();
    }
  });

  const candidateItems = computed(() =>
    props.candidates.map((candidate) => ({
      label: props.isSuperAdmin
        ? `${candidate.name} (${candidate.hospitalName})`
        : `${candidate.name} (${candidate.email})`,
      value: candidate.id,
    })),
  );

  const formState = computed(() => ({
    ...toPatientProfileInput(form),
    mrn: form.mrn,
    ...(props.patient ? {} : { userId: form.userId }),
  }));

  const createMutation = useApiMutation({
    mutationFn: (payload: CreatePatientInput) =>
      apiFetch<PatientResponse>('/api/patients', {
        method: 'POST',
        body: payload,
      }),
    error: {
      title: 'Could not create patient profile',
      fallback: 'Failed to create patient profile',
    },
    invalidate: ['patients'],
    onSuccess: (data) => {
      open.value = false;
      toast.add({
        color: 'success',
        title: 'Patient profile created',
        description: `${data.patient.name} registered under MRN ${data.patient.mrn}.`,
      });
    },
  });

  const updateMutation = useApiMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdatePatientInput }) =>
      apiFetch<PatientResponse>(`/api/patients/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: payload,
      }),
    error: {
      title: 'Could not update patient profile',
      fallback: 'Failed to update patient profile',
    },
    invalidate: ['patients'],
    onSuccess: (data) => {
      emit('saved', data.patient);
      open.value = false;
      toast.add({
        color: 'success',
        title: 'Patient profile updated',
        description: `Saved updates for ${data.patient.name}.`,
      });
    },
  });

  const isSaving = computed(() => createMutation.isPending.value || updateMutation.isPending.value);

  function onSubmit({ data }: FormSubmitEvent<CreatePatientInput | UpdatePatientInput>) {
    if (props.patient) {
      updateMutation.mutate({
        id: props.patient.id,
        payload: data as UpdatePatientInput,
      });
      return;
    }

    createMutation.mutate(data as CreatePatientInput);
  }
</script>

<template>
  <UModal
    v-model:open="open"
    :title="patient ? 'Edit patient profile' : 'New patient profile'"
    :description="
      patient
        ? `Update clinical demographics for ${patient.name}.`
        : 'Register clinical demographics, emergency contact, and optional address for a patient account.'
    "
    :ui="{ content: 'sm:max-w-2xl', footer: 'justify-end' }"
  >
    <template #body>
      <UAlert
        v-if="!patient && !candidatesPending && candidates.length === 0"
        color="warning"
        variant="subtle"
        icon="i-lucide-user-plus"
        title="No eligible patient accounts found"
        description="Every active patient account in scope already has a clinical profile, or none have signed up yet."
      >
        <template #actions>
          <UButton
            to="/invitations"
            label="Invite a patient"
            color="warning"
            variant="outline"
            size="xs"
          />
        </template>
      </UAlert>

      <UForm
        v-else
        id="patient-form"
        :schema="patient ? updatePatientSchema : createPatientSchema"
        :state="formState"
        class="space-y-5"
        @submit="onSubmit"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField v-if="!patient" name="userId" label="Patient account" required>
            <USelect
              v-model="form.userId"
              :items="candidateItems"
              value-key="value"
              label-key="label"
              placeholder="Select a patient user"
              class="w-full"
            />
          </UFormField>

          <UFormField
            name="mrn"
            label="Medical Record Number (MRN)"
            :required="patient !== null"
            :hint="patient ? undefined : 'Optional'"
            :description="patient ? undefined : 'Leave blank to auto-generate.'"
          >
            <UInput
              v-model="form.mrn"
              :placeholder="patient ? undefined : 'e.g. MRN-10042'"
              class="w-full"
            />
          </UFormField>
        </div>

        <PatientProfileFields :state="form" />
      </UForm>
    </template>

    <template #footer="{ close }">
      <UButton
        label="Cancel"
        color="neutral"
        variant="outline"
        :disabled="isSaving"
        @click="close"
      />
      <UButton
        v-if="patient || candidates.length > 0"
        type="submit"
        form="patient-form"
        :label="patient ? 'Save changes' : 'Create patient profile'"
        :loading="isSaving"
      />
    </template>
  </UModal>
</template>
