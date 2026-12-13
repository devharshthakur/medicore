<script setup lang="ts">
  import {
    createDoctorSchema,
    updateDoctorSchema,
    type CreateDoctorInput,
    type UpdateDoctorInput,
  } from '@medcore/shared/schemas';
  import type { CandidateUserDto, DoctorDto, DoctorResponse } from '@medcore/shared/types';
  import type { FormSubmitEvent } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { apiFetch } from '~/utils/api';
  import { departmentsQueryOptions } from '~/utils/queries';

  const props = defineProps<{
    doctor: DoctorDto | null;
    candidates: CandidateUserDto[];
    candidatesPending: boolean;
    isSuperAdmin: boolean;
    fallbackHospitalId: string | undefined;
  }>();

  const open = defineModel<boolean>('open', { default: false });

  const toast = useToast();

  const form = reactive({
    userId: '',
    specialisation: '',
    licenseNumber: '',
    qualification: '',
    experienceYears: '',
    consultationFeeDollars: '0',
    phone: '',
    bio: '',
    departmentIds: [] as string[],
    primaryDepartmentId: '',
  });

  function initializeForm() {
    const doctor = props.doctor;

    if (doctor) {
      Object.assign(form, {
        specialisation: doctor.specialisation,
        licenseNumber: doctor.licenseNumber,
        qualification: doctor.qualification ?? '',
        experienceYears: doctor.experienceYears !== null ? String(doctor.experienceYears) : '',
        consultationFeeDollars: (doctor.consultationFeeCents / 100).toFixed(2),
        phone: doctor.phone ?? '',
        bio: doctor.bio ?? '',
        departmentIds: doctor.departments.map((dept) => dept.id),
        primaryDepartmentId:
          doctor.departments.find((dept) => dept.isPrimary)?.id ?? doctor.departments[0]?.id ?? '',
      });
    } else {
      Object.assign(form, {
        userId: props.candidates[0]?.id ?? '',
        specialisation: '',
        licenseNumber: '',
        qualification: '',
        experienceYears: '',
        consultationFeeDollars: '0',
        phone: '',
        bio: '',
        departmentIds: [],
        primaryDepartmentId: '',
      });
    }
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

  const selectedCandidateHospitalId = computed(() => {
    const match = props.candidates.find((candidate) => candidate.id === form.userId);
    return match?.hospitalId ?? (props.isSuperAdmin ? undefined : props.fallbackHospitalId);
  });

  const formDepartmentsQuery = useQuery(
    departmentsQueryOptions({
      hospitalId: computed(() => props.doctor?.hospitalId ?? selectedCandidateHospitalId.value),
      activeOnly: true,
      enabled: open,
    }),
  );

  const departmentItems = computed(() =>
    (formDepartmentsQuery.data.value?.departments ?? []).map((dept) => ({
      label: dept.code ? `${dept.name} (${dept.code})` : dept.name,
      value: dept.id,
    })),
  );

  const primaryDepartmentItems = computed(() =>
    departmentItems.value.filter((item) => form.departmentIds.includes(item.value)),
  );

  watch(
    () => form.userId,
    () => {
      form.departmentIds = [];
      form.primaryDepartmentId = '';
    },
  );

  watch(
    () => form.departmentIds,
    (ids) => {
      if (ids.length === 0) {
        form.primaryDepartmentId = '';
      } else if (!ids.includes(form.primaryDepartmentId)) {
        form.primaryDepartmentId = ids[0]!;
      }
    },
  );

  function parseOptionalInt(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) {
      return null;
    }
    return Number(trimmed);
  }

  function parseDollarsToCents(raw: string): number {
    const trimmed = raw.trim();
    if (!trimmed) {
      return 0;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? Math.round(parsed * 100) : Number.NaN;
  }

  const formState = computed(() => ({
    userId: form.userId,
    specialisation: form.specialisation,
    licenseNumber: form.licenseNumber,
    qualification: form.qualification,
    experienceYears: parseOptionalInt(form.experienceYears),
    consultationFeeCents: parseDollarsToCents(form.consultationFeeDollars),
    phone: form.phone,
    bio: form.bio,
    departmentIds: form.departmentIds,
    primaryDepartmentId: form.primaryDepartmentId || null,
  }));

  const departmentHint = computed(() =>
    props.doctor
      ? 'Removing a department also removes weekly schedule windows for that department.'
      : "Only active departments in the doctor's hospital can be assigned.",
  );

  const createMutation = useApiMutation({
    mutationFn: (payload: CreateDoctorInput) =>
      apiFetch<DoctorResponse>('/api/doctors', {
        method: 'POST',
        body: payload,
      }),
    error: {
      title: 'Could not create doctor profile',
      fallback: 'Failed to create doctor profile',
    },
    invalidate: ['doctors'],
    onSuccess: (data) => {
      open.value = false;
      toast.add({
        color: 'success',
        title: 'Doctor profile created',
        description: `${data.doctor.name} (${data.doctor.specialisation}) is now listed.`,
      });
    },
  });

  const updateMutation = useApiMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateDoctorInput }) =>
      apiFetch<DoctorResponse>(`/api/doctors/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: payload,
      }),
    error: {
      title: 'Could not update doctor profile',
      fallback: 'Failed to update doctor profile',
    },
    invalidate: ['doctors'],
    onSuccess: (data) => {
      open.value = false;
      toast.add({
        color: 'success',
        title: 'Doctor profile updated',
        description: `Saved updates for ${data.doctor.name}.`,
      });
    },
  });

  const isSaving = computed(() => createMutation.isPending.value || updateMutation.isPending.value);

  function onSubmit({ data }: FormSubmitEvent<CreateDoctorInput | UpdateDoctorInput>) {
    if (props.doctor) {
      updateMutation.mutate({
        id: props.doctor.id,
        payload: data as UpdateDoctorInput,
      });
      return;
    }

    createMutation.mutate(data as CreateDoctorInput);
  }
</script>

<template>
  <UModal
    v-model:open="open"
    :title="doctor ? 'Edit doctor profile' : 'New doctor profile'"
    :description="
      doctor
        ? `Update credentials and departments for ${doctor.name}.`
        : 'Link an existing hospital doctor user account to clinical credentials and departments.'
    "
    :ui="{ content: 'sm:max-w-xl', footer: 'justify-end' }"
  >
    <template #body>
      <UAlert
        v-if="!doctor && !candidatesPending && candidates.length === 0"
        color="warning"
        variant="subtle"
        icon="i-lucide-user-plus"
        title="No eligible doctor accounts found"
        description="Every active doctor user in scope already has a profile, or none have been onboarded yet."
      >
        <template #actions>
          <UButton
            to="/invitations"
            label="Invite a doctor"
            color="warning"
            variant="outline"
            size="xs"
          />
        </template>
      </UAlert>

      <UForm
        v-else
        id="doctor-form"
        :schema="doctor ? updateDoctorSchema : createDoctorSchema"
        :state="formState"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UFormField v-if="!doctor" name="userId" label="Doctor account" required>
          <USelect
            v-model="form.userId"
            :items="candidateItems"
            value-key="value"
            label-key="label"
            placeholder="Select a doctor user"
            class="w-full"
          />
        </UFormField>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField name="specialisation" label="Specialisation" required>
            <UInput v-model="form.specialisation" placeholder="e.g. Cardiology" class="w-full" />
          </UFormField>

          <UFormField name="licenseNumber" label="Medical license #" required>
            <UInput v-model="form.licenseNumber" placeholder="e.g. MED-2026-4812" class="w-full" />
          </UFormField>

          <UFormField name="qualification" label="Qualification" hint="Optional">
            <UInput v-model="form.qualification" placeholder="e.g. MD, FACC" class="w-full" />
          </UFormField>

          <UFormField name="experienceYears" label="Years experience" hint="Optional">
            <UInput
              v-model="form.experienceYears"
              type="number"
              min="0"
              max="80"
              placeholder="e.g. 10"
              class="w-full"
            />
          </UFormField>

          <UFormField name="consultationFeeCents" label="Consultation fee (USD)" required>
            <UInput
              v-model="form.consultationFeeDollars"
              type="number"
              min="0"
              step="0.01"
              placeholder="150.00"
              class="w-full"
            />
          </UFormField>

          <UFormField name="phone" label="Phone" hint="Optional">
            <UInput v-model="form.phone" placeholder="+1 555-0180" class="w-full" />
          </UFormField>
        </div>

        <UFormField
          name="departmentIds"
          label="Assigned departments"
          :description="departmentHint"
          required
        >
          <USelect
            v-model="form.departmentIds"
            multiple
            :items="departmentItems"
            value-key="value"
            label-key="label"
            :loading="formDepartmentsQuery.isFetching.value"
            placeholder="Select one or more departments"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="primaryDepartmentItems.length > 0"
          name="primaryDepartmentId"
          label="Primary department"
        >
          <USelect
            v-model="form.primaryDepartmentId"
            :items="primaryDepartmentItems"
            value-key="value"
            label-key="label"
            class="w-full"
          />
        </UFormField>

        <UFormField name="bio" label="Biography" hint="Optional">
          <UTextarea
            v-model="form.bio"
            placeholder="Clinical background, sub-specialties, and focus areas..."
            :rows="3"
            class="w-full"
          />
        </UFormField>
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
        v-if="doctor || candidates.length > 0"
        type="submit"
        form="doctor-form"
        :label="doctor ? 'Save changes' : 'Create doctor profile'"
        :loading="isSaving"
      />
    </template>
  </UModal>
</template>
