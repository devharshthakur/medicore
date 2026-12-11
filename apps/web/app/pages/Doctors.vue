<script setup lang="ts">
  import { DAYS_OF_WEEK, type DayOfWeek } from '@medcore/shared/constants';
  import {
    createDoctorSchema,
    replaceDoctorAvailabilitySchema,
    updateDoctorSchema,
    type CreateDoctorInput,
    type ReplaceDoctorAvailabilityInput,
    type UpdateDoctorInput,
  } from '@medcore/shared/schemas';
  import type {
    DoctorAvailabilityResponse,
    DoctorDto,
    DoctorResponse,
    OkResponse,
  } from '@medcore/shared/types';
  import type { FormSubmitEvent, TableColumn } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { useConfirmDialog } from '~/composables/useConfirmDialog';
  import { useHospitalFilter } from '~/composables/useHospitalFilter';
  import { apiFetch, extractApiError } from '~/utils/api';
  import {
    formatCurrencyCents,
    formatDayOfWeek,
    formatDayOfWeekShort,
    matchesSearch,
  } from '~/utils/clinical';
  import {
    candidatesQueryOptions,
    departmentsQueryOptions,
    doctorsQueryOptions,
  } from '~/utils/queries';

  definePageMeta({
    layout: 'dashboard',
    middleware: 'auth',
    path: '/doctors',
  });

  const toast = useToast();
  const { user, suspense: authSuspense, isSuperAdmin, hasRole } = useAuth();
  const { confirm } = useConfirmDialog();
  const canManage = hasRole('super-admin', 'hospital-admin');

  const search = shallowRef('');
  const departmentFilter = shallowRef<string>('all');

  const {
    hospitalFilter,
    selectedHospitalId: selectedHospitalParam,
    hospitalsQuery,
    hospitalFilterItems,
  } = useHospitalFilter(isSuperAdmin);

  const filterDepartmentsHospitalId = computed(() =>
    isSuperAdmin.value ? selectedHospitalParam.value : (user.value?.hospitalId ?? undefined),
  );

  watch(hospitalFilter, () => {
    departmentFilter.value = 'all';
  });

  const filterDepartmentsQuery = useQuery(
    departmentsQueryOptions({
      hospitalId: filterDepartmentsHospitalId,
    }),
  );
  const doctorsQuery = useQuery(
    doctorsQueryOptions({
      hospitalId: selectedHospitalParam,
      departmentId: computed(() =>
        departmentFilter.value !== 'all' ? departmentFilter.value : undefined,
      ),
    }),
  );

  const candidatesQuery = useQuery(
    candidatesQueryOptions('doctors', {
      hospitalId: selectedHospitalParam,
      enabled: canManage,
    }),
  );

  onServerPrefetch(async () => {
    await authSuspense();
    const tasks: Promise<unknown>[] = [doctorsQuery.suspense()];
    if (isSuperAdmin.value) {
      tasks.push(hospitalsQuery.suspense());
    }
    if (filterDepartmentsHospitalId.value) {
      tasks.push(filterDepartmentsQuery.suspense());
    }
    if (canManage.value) {
      tasks.push(candidatesQuery.suspense());
    }
    await Promise.all(tasks);
  });

  const departmentFilterItems = computed(() => [
    { label: 'All departments', value: 'all' },
    ...(filterDepartmentsQuery.data.value?.departments ?? []).map((dept) => ({
      label: dept.name,
      value: dept.id,
    })),
  ]);

  const dayOfWeekItems = DAYS_OF_WEEK.map((day) => ({
    label: formatDayOfWeek(day),
    value: day,
  }));

  const doctors = computed(() => doctorsQuery.data.value?.doctors ?? []);

  const filteredDoctors = computed(() =>
    doctors.value.filter((doctor) =>
      matchesSearch(
        search.value,
        doctor.name,
        doctor.email,
        doctor.specialisation,
        doctor.licenseNumber,
      ),
    ),
  );

  const columns = computed<TableColumn<DoctorDto>[]>(() => [
    { accessorKey: 'name', header: 'Doctor' },
    { accessorKey: 'specialisation', header: 'Specialisation' },
    ...(isSuperAdmin.value ? [{ accessorKey: 'hospitalName', header: 'Hospital' }] : []),
    { accessorKey: 'departments', header: 'Departments' },
    { accessorKey: 'consultationFeeCents', header: 'Fee' },
    { accessorKey: 'availability', header: 'Schedule' },
    { id: 'actions' },
  ]);

  const errorMessage = computed(() =>
    doctorsQuery.error.value
      ? extractApiError(doctorsQuery.error.value, 'Could not load doctors').message
      : null,
  );

  // Create and edit share one modal; a null `editTarget` means create.
  const modalOpen = shallowRef(false);
  const editTarget = shallowRef<DoctorDto | null>(null);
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

  const candidates = computed(() => candidatesQuery.data.value?.candidates ?? []);
  const candidateItems = computed(() =>
    candidates.value.map((candidate) => ({
      label: isSuperAdmin.value
        ? `${candidate.name} (${candidate.hospitalName})`
        : `${candidate.name} (${candidate.email})`,
      value: candidate.id,
    })),
  );

  const selectedCandidateHospitalId = computed(() => {
    const match = candidates.value.find((candidate) => candidate.id === form.userId);
    return (
      match?.hospitalId ?? (isSuperAdmin.value ? undefined : (user.value?.hospitalId ?? undefined))
    );
  });

  // Serves both modes of the modal: the hospital follows the doctor when editing
  // and the selected account when creating.
  const formDepartmentsQuery = useQuery(
    departmentsQueryOptions({
      hospitalId: computed(() => editTarget.value?.hospitalId ?? selectedCandidateHospitalId.value),
      activeOnly: true,
      enabled: modalOpen,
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

  // Switching accounts can change the hospital, so stale departments are dropped.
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

  function openModal(doctor: DoctorDto | null) {
    editTarget.value = doctor;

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
        userId: candidates.value[0]?.id ?? '',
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

    modalOpen.value = true;
  }

  const departmentHint = computed(() =>
    editTarget.value
      ? 'Removing a department also removes weekly schedule windows for that department.'
      : "Only active departments in the doctor's hospital can be assigned.",
  );

  // Weekly availability slideover state
  interface EditableAvailabilityRule {
    key: string;
    departmentId: string;
    dayOfWeek: DayOfWeek;
    startTime: string;
    endTime: string;
    slotDurationMinutes: number;
    isActive: boolean;
  }

  const availabilityTarget = shallowRef<DoctorDto | null>(null);
  const availabilityRules = ref<EditableAvailabilityRule[]>([]);
  const availabilityError = shallowRef<string | null>(null);

  function canEditAvailability(doctor: DoctorDto): boolean {
    if (canManage.value) {
      return true;
    }

    return user.value?.role === 'doctor' && doctor.userId === user.value.id;
  }

  function openAvailabilitySlideover(doctor: DoctorDto) {
    availabilityTarget.value = doctor;
    availabilityError.value = null;
    availabilityRules.value = doctor.availability.map((rule) => ({
      key: rule.id,
      departmentId: rule.departmentId,
      dayOfWeek: rule.dayOfWeek as DayOfWeek,
      startTime: rule.startTime,
      endTime: rule.endTime,
      slotDurationMinutes: rule.slotDurationMinutes,
      isActive: rule.isActive,
    }));
  }

  function addAvailabilityRule() {
    if (!availabilityTarget.value) {
      return;
    }

    const defaultDepartmentId =
      availabilityTarget.value.departments.find((dept) => dept.isPrimary)?.id ??
      availabilityTarget.value.departments[0]?.id ??
      '';

    availabilityRules.value.push({
      key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      departmentId: defaultDepartmentId,
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '12:00',
      slotDurationMinutes: 30,
      isActive: true,
    });
  }

  function removeAvailabilityRule(key: string) {
    availabilityRules.value = availabilityRules.value.filter((rule) => rule.key !== key);
  }

  const availabilityDepartmentItems = computed(() =>
    (availabilityTarget.value?.departments ?? []).map((dept) => ({
      label: dept.name,
      value: dept.id,
    })),
  );

  // Mutations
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
      modalOpen.value = false;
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
      modalOpen.value = false;
      editTarget.value = null;
      toast.add({
        color: 'success',
        title: 'Doctor profile updated',
        description: `Saved updates for ${data.doctor.name}.`,
      });
    },
  });

  const isSaving = computed(() => createMutation.isPending.value || updateMutation.isPending.value);

  const deleteMutation = useApiMutation({
    mutationFn: (doctor: DoctorDto) =>
      apiFetch<OkResponse>(`/api/doctors/${encodeURIComponent(doctor.id)}`, {
        method: 'DELETE',
      }),
    error: {
      title: 'Could not archive doctor profile',
      fallback: 'Failed to archive doctor profile',
    },
    invalidate: ['doctors'],
    onSuccess: (_data, doctor) => {
      toast.add({
        color: 'success',
        title: 'Doctor profile archived',
        description: `${doctor.name} was removed from active hospital directories.`,
      });
    },
  });

  const availabilityMutation = useApiMutation({
    mutationFn: ({
      doctorId,
      payload,
    }: {
      doctorId: string;
      payload: ReplaceDoctorAvailabilityInput;
    }) =>
      apiFetch<DoctorAvailabilityResponse>(
        `/api/doctors/${encodeURIComponent(doctorId)}/availability`,
        {
          method: 'PUT',
          body: payload,
        },
      ),
    error: { title: 'Could not save schedule', fallback: 'Failed to save weekly availability' },
    invalidate: ['doctors'],
    onSuccess: () => {
      const targetName = availabilityTarget.value?.name ?? 'Doctor';
      availabilityError.value = null;
      availabilityTarget.value = null;
      toast.add({
        color: 'success',
        title: 'Weekly schedule saved',
        description: `Updated repeating availability for ${targetName}.`,
      });
    },
  });

  // The active schema depends on the modal mode, which is what narrows `data`.
  function onSubmit({ data }: FormSubmitEvent<CreateDoctorInput | UpdateDoctorInput>) {
    if (editTarget.value) {
      updateMutation.mutate({
        id: editTarget.value.id,
        payload: data as UpdateDoctorInput,
      });
      return;
    }

    createMutation.mutate(data as CreateDoctorInput);
  }

  function archiveDoctor(doctor: DoctorDto) {
    confirm({
      title: 'Archive doctor profile?',
      description: `Archiving ${doctor.name}'s clinical profile hides them from active hospital directories while preserving historical records.`,
      confirmLabel: 'Archive profile',
      confirmIcon: 'i-lucide-archive',
      onConfirm: () => deleteMutation.mutateAsync(doctor),
    });
  }

  async function saveAvailability() {
    const doctor = availabilityTarget.value;

    if (!doctor) {
      return;
    }

    availabilityError.value = null;

    const parsed = replaceDoctorAvailabilitySchema.safeParse({
      rules: availabilityRules.value.map((rule) => ({
        departmentId: rule.departmentId,
        dayOfWeek: Number(rule.dayOfWeek),
        startTime: rule.startTime,
        endTime: rule.endTime,
        slotDurationMinutes: Number(rule.slotDurationMinutes),
        isActive: rule.isActive,
      })),
    });

    if (!parsed.success) {
      availabilityError.value =
        parsed.error.issues[0]?.message ?? 'Check schedule windows before saving.';
      return;
    }

    try {
      await availabilityMutation.mutateAsync({
        doctorId: doctor.id,
        payload: parsed.data,
      });
    } catch {
      // The mutation already reported the error; keep it visible in the slideover.
      availabilityError.value = extractApiError(
        availabilityMutation.error.value,
        'Failed to save weekly availability',
      ).message;
    }
  }

  function activeDaysSummary(doctor: DoctorDto): string[] {
    const days = [
      ...new Set(doctor.availability.filter((r) => r.isActive).map((r) => r.dayOfWeek)),
    ];
    days.sort((a, b) => a - b);
    return days.map((day) => formatDayOfWeekShort(day));
  }
</script>

<template>
  <UDashboardPanel id="doctors">
    <template #header>
      <UDashboardNavbar title="Doctors">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            aria-label="Refresh doctors"
            :loading="doctorsQuery.isFetching.value"
            @click="doctorsQuery.refetch()"
          />
          <UButton
            v-if="canManage"
            icon="i-lucide-plus"
            label="New doctor profile"
            @click="openModal(null)"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            name="search"
            aria-label="Search doctors"
            icon="i-lucide-search"
            placeholder="Search name, specialisation, or license..."
            class="w-full sm:w-72"
          />
        </template>

        <template #right>
          <div class="flex flex-wrap items-center gap-2">
            <USelect
              v-if="isSuperAdmin"
              v-model="hospitalFilter"
              :items="hospitalFilterItems"
              value-key="value"
              label-key="label"
              class="w-52"
              aria-label="Filter by hospital"
            />
            <USelect
              v-if="filterDepartmentsHospitalId"
              v-model="departmentFilter"
              :items="departmentFilterItems"
              value-key="value"
              label-key="label"
              class="w-48"
              aria-label="Filter by department"
            />
          </div>
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Could not load doctors"
          :description="errorMessage"
        >
          <template #actions>
            <UButton
              label="Try again"
              color="error"
              variant="outline"
              size="xs"
              @click="doctorsQuery.refetch()"
            />
          </template>
        </UAlert>

        <UTable
          v-else
          :data="filteredDoctors"
          :columns="columns"
          :loading="doctorsQuery.isPending.value"
        >
          <template #name-cell="{ row }">
            <div>
              <div class="flex items-center gap-2">
                <p class="font-medium text-highlighted">{{ row.original.name }}</p>
                <UBadge
                  v-if="row.original.userId === user?.id"
                  label="You"
                  color="neutral"
                  variant="outline"
                  size="sm"
                />
              </div>
              <p class="text-xs text-muted">{{ row.original.email }}</p>
            </div>
          </template>

          <template #specialisation-cell="{ row }">
            <div>
              <p class="font-medium text-default">{{ row.original.specialisation }}</p>
              <p class="text-xs text-muted">
                License {{ row.original.licenseNumber }}
                <template v-if="row.original.qualification">
                  · {{ row.original.qualification }}
                </template>
              </p>
            </div>
          </template>

          <template #hospitalName-cell="{ row }">
            <span class="text-sm text-default">{{ row.original.hospitalName }}</span>
          </template>

          <template #departments-cell="{ row }">
            <div class="flex flex-wrap gap-1.5">
              <UBadge
                v-for="dept in row.original.departments"
                :key="dept.id"
                :label="dept.name"
                :color="dept.isPrimary ? 'primary' : 'neutral'"
                :variant="dept.isPrimary ? 'subtle' : 'outline'"
                size="sm"
              />
            </div>
          </template>

          <template #consultationFeeCents-cell="{ row }">
            <span class="text-sm font-medium text-default tabular-nums">
              {{ formatCurrencyCents(row.original.consultationFeeCents) }}
            </span>
          </template>

          <template #availability-cell="{ row }">
            <div v-if="activeDaysSummary(row.original).length > 0" class="flex flex-wrap gap-1">
              <UBadge
                v-for="day in activeDaysSummary(row.original)"
                :key="day"
                :label="day"
                color="success"
                variant="subtle"
                size="sm"
              />
            </div>
            <span v-else class="text-xs text-muted">No active schedule</span>
          </template>

          <template #actions-header>
            <span class="sr-only">Actions</span>
          </template>

          <template #actions-cell="{ row }">
            <div class="flex justify-end gap-2">
              <UButton
                :label="canEditAvailability(row.original) ? 'Schedule' : 'Hours'"
                icon="i-lucide-calendar-clock"
                color="neutral"
                variant="outline"
                size="xs"
                @click="openAvailabilitySlideover(row.original)"
              />
              <UButton
                v-if="canManage"
                label="Edit"
                icon="i-lucide-pencil"
                color="neutral"
                variant="outline"
                size="xs"
                @click="openModal(row.original)"
              />
              <UButton
                v-if="canManage"
                label="Archive"
                icon="i-lucide-archive"
                color="error"
                variant="soft"
                size="xs"
                @click="archiveDoctor(row.original)"
              />
            </div>
          </template>

          <template #empty>
            <UEmpty
              icon="i-lucide-stethoscope"
              :title="
                doctors.length === 0
                  ? 'No doctor profiles configured yet'
                  : 'No doctors match your filters'
              "
              :description="
                doctors.length === 0
                  ? 'Create clinical profiles for doctor accounts and assign departments and weekly hours.'
                  : 'Try adjusting your search, hospital, or department filter.'
              "
            />
          </template>
        </UTable>
      </div>

      <!-- Create / edit doctor modal -->
      <UModal
        v-model:open="modalOpen"
        :title="editTarget ? 'Edit doctor profile' : 'New doctor profile'"
        :description="
          editTarget
            ? `Update credentials and departments for ${editTarget.name}.`
            : 'Link an existing hospital doctor user account to clinical credentials and departments.'
        "
        :ui="{ content: 'sm:max-w-xl', footer: 'justify-end' }"
        @update:open="
          (open) => {
            if (!open) editTarget = null;
          }
        "
      >
        <template #body>
          <UAlert
            v-if="!editTarget && !candidatesQuery.isPending.value && candidates.length === 0"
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
            :schema="editTarget ? updateDoctorSchema : createDoctorSchema"
            :state="formState"
            class="space-y-4"
            @submit="onSubmit"
          >
            <UFormField v-if="!editTarget" name="userId" label="Doctor account" required>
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
                <UInput
                  v-model="form.specialisation"
                  placeholder="e.g. Cardiology"
                  class="w-full"
                />
              </UFormField>

              <UFormField name="licenseNumber" label="Medical license #" required>
                <UInput
                  v-model="form.licenseNumber"
                  placeholder="e.g. MED-2026-4812"
                  class="w-full"
                />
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
            v-if="editTarget || candidates.length > 0"
            type="submit"
            form="doctor-form"
            :label="editTarget ? 'Save changes' : 'Create doctor profile'"
            :loading="isSaving"
          />
        </template>
      </UModal>

      <!-- Weekly availability slideover -->
      <USlideover
        :open="availabilityTarget !== null"
        :title="
          availabilityTarget ? `${availabilityTarget.name} · Weekly Schedule` : 'Weekly Schedule'
        "
        :description="
          availabilityTarget && canEditAvailability(availabilityTarget)
            ? 'Configure repeating weekly consultation windows. Active windows on the same day cannot overlap.'
            : 'Repeating weekly consultation windows for this doctor.'
        "
        :ui="{ content: 'sm:max-w-xl', footer: 'justify-end' }"
        @update:open="
          (open) => {
            if (!open) availabilityTarget = null;
          }
        "
      >
        <template #body>
          <div v-if="availabilityTarget" class="space-y-4">
            <UAlert
              v-if="availabilityError"
              color="error"
              variant="subtle"
              icon="i-lucide-alert-circle"
              title="Schedule validation error"
              :description="availabilityError"
            />

            <template v-if="canEditAvailability(availabilityTarget)">
              <div class="flex items-center justify-between">
                <p class="text-sm text-muted">
                  {{ availabilityRules.length }} window{{
                    availabilityRules.length === 1 ? '' : 's'
                  }}
                  configured
                </p>
                <UButton
                  label="Add window"
                  icon="i-lucide-plus"
                  size="xs"
                  variant="soft"
                  :disabled="availabilityDepartmentItems.length === 0"
                  @click="addAvailabilityRule"
                />
              </div>

              <UEmpty
                v-if="availabilityRules.length === 0"
                icon="i-lucide-calendar-clock"
                title="No weekly schedule configured"
                description="Add repeating consultation windows for each day this doctor sees patients."
              />

              <div v-else class="space-y-3">
                <UCard
                  v-for="rule in availabilityRules"
                  :key="rule.key"
                  variant="subtle"
                  :ui="{ body: 'space-y-3 p-4' }"
                >
                  <div class="flex items-center justify-between gap-2">
                    <USwitch v-model="rule.isActive" label="Active window" size="sm" />
                    <UButton
                      icon="i-lucide-trash-2"
                      color="error"
                      variant="ghost"
                      size="xs"
                      aria-label="Remove window"
                      @click="removeAvailabilityRule(rule.key)"
                    />
                  </div>

                  <div class="grid gap-3 sm:grid-cols-2">
                    <UFormField label="Day of week">
                      <USelect
                        v-model="rule.dayOfWeek"
                        :items="dayOfWeekItems"
                        value-key="value"
                        label-key="label"
                        class="w-full"
                      />
                    </UFormField>

                    <UFormField label="Department">
                      <USelect
                        v-model="rule.departmentId"
                        :items="availabilityDepartmentItems"
                        value-key="value"
                        label-key="label"
                        class="w-full"
                      />
                    </UFormField>

                    <UFormField label="Start time">
                      <UInput v-model="rule.startTime" type="time" class="w-full" />
                    </UFormField>

                    <UFormField label="End time">
                      <UInput v-model="rule.endTime" type="time" class="w-full" />
                    </UFormField>

                    <UFormField label="Slot duration (minutes)" class="sm:col-span-2">
                      <UInput
                        v-model.number="rule.slotDurationMinutes"
                        type="number"
                        min="10"
                        max="120"
                        step="5"
                        class="w-full"
                      />
                    </UFormField>
                  </div>
                </UCard>
              </div>
            </template>

            <template v-else>
              <UEmpty
                v-if="availabilityTarget.availability.length === 0"
                icon="i-lucide-calendar-clock"
                title="No weekly hours published"
                description="This doctor does not have repeating consultation hours configured yet."
              />

              <div v-else class="space-y-2">
                <UCard
                  v-for="rule in availabilityTarget.availability"
                  :key="rule.id"
                  variant="subtle"
                  :ui="{ body: 'flex items-center justify-between gap-3 p-3.5' }"
                >
                  <div>
                    <p class="font-medium text-highlighted">
                      {{ formatDayOfWeek(rule.dayOfWeek) }} · {{ rule.startTime }} –
                      {{ rule.endTime }}
                    </p>
                    <p class="text-xs text-muted">
                      {{ rule.departmentName }} · {{ rule.slotDurationMinutes }}-minute slots
                    </p>
                  </div>
                  <UBadge
                    :label="rule.isActive ? 'Active' : 'Paused'"
                    :color="rule.isActive ? 'success' : 'neutral'"
                    variant="subtle"
                    size="sm"
                  />
                </UCard>
              </div>
            </template>
          </div>
        </template>

        <template
          v-if="availabilityTarget && canEditAvailability(availabilityTarget)"
          #footer="{ close }"
        >
          <UButton
            label="Cancel"
            color="neutral"
            variant="outline"
            :disabled="availabilityMutation.isPending.value"
            @click="close"
          />
          <UButton
            label="Save schedule"
            icon="i-lucide-save"
            :loading="availabilityMutation.isPending.value"
            @click="saveAvailability"
          />
        </template>
      </USlideover>
    </template>
  </UDashboardPanel>
</template>
