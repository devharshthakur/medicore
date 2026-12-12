<script setup lang="ts">
  import {
    createMedicalRecordEntrySchema,
    createPatientSchema,
    updatePatientSchema,
    type CreatePatientInput,
    type UpdatePatientInput,
  } from '@medcore/shared/schemas';
  import type {
    MedicalRecordDto,
    OkResponse,
    PatientDto,
    PatientResponse,
  } from '@medcore/shared/types';
  import type { FormSubmitEvent, TableColumn } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import PatientProfileFields from '~/components/PatientProfileFields.vue';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { useConfirmDialog } from '~/composables/useConfirmDialog';
  import { useHospitalFilter } from '~/composables/useHospitalFilter';
  import { apiFetch, extractApiError } from '~/utils/api';
  import {
    createPatientFormState,
    formatAddress,
    formatGender,
    formatIsoDate,
    matchesSearch,
    toPatientProfileInput,
  } from '~/utils/clinical';
  import {
    candidatesQueryOptions,
    doctorsQueryOptions,
    medicalRecordsQueryOptions,
    patientsQueryOptions,
  } from '~/utils/queries';
  import { formatDateTime } from '~/utils/roles';

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['super-admin', 'hospital-admin', 'receptionist', 'doctor', 'nurse'],
    path: '/patients',
  });

  const toast = useToast();
  const { user, suspense: authSuspense, isSuperAdmin, hasRole } = useAuth();
  const { confirm } = useConfirmDialog();

  const canWrite = hasRole('super-admin', 'hospital-admin', 'receptionist');
  const canArchive = hasRole('super-admin', 'hospital-admin');
  const canReadRecords = hasRole('doctor', 'nurse');
  const route = useRoute();

  const search = shallowRef('');
  const { hospitalFilter, selectedHospitalId, hospitalsQuery, hospitalFilterItems } =
    useHospitalFilter(isSuperAdmin);

  const patientsQuery = useQuery(patientsQueryOptions({ hospitalId: selectedHospitalId }));
  const candidatesQuery = useQuery(
    candidatesQueryOptions('patients', {
      hospitalId: selectedHospitalId,
      enabled: canWrite,
    }),
  );

  onServerPrefetch(async () => {
    await authSuspense();
    const tasks: Promise<unknown>[] = [patientsQuery.suspense()];
    if (isSuperAdmin.value) {
      tasks.push(hospitalsQuery.suspense());
    }
    if (canWrite.value) {
      tasks.push(candidatesQuery.suspense());
    }
    await Promise.all(tasks);
  });

  const patients = computed(() => patientsQuery.data.value?.patients ?? []);

  const filteredPatients = computed(() =>
    patients.value.filter((patient) =>
      matchesSearch(search.value, patient.name, patient.email, patient.mrn, patient.phone),
    ),
  );

  const columns = computed<TableColumn<PatientDto>[]>(() => [
    { accessorKey: 'name', header: 'Patient' },
    { accessorKey: 'mrn', header: 'MRN' },
    ...(isSuperAdmin.value ? [{ accessorKey: 'hospitalName', header: 'Hospital' }] : []),
    { accessorKey: 'dateOfBirth', header: 'Demographics' },
    { accessorKey: 'phone', header: 'Contact' },
    { id: 'actions' },
  ]);

  const errorMessage = computed(() =>
    patientsQuery.error.value
      ? extractApiError(patientsQuery.error.value, 'Could not load patients').message
      : null,
  );

  const candidates = computed(() => candidatesQuery.data.value?.candidates ?? []);
  const candidateItems = computed(() =>
    candidates.value.map((candidate) => ({
      label: isSuperAdmin.value
        ? `${candidate.name} (${candidate.hospitalName})`
        : `${candidate.name} (${candidate.email})`,
      value: candidate.id,
    })),
  );

  const modalOpen = shallowRef(false);
  const editTarget = shallowRef<PatientDto | null>(null);
  const form = reactive({ ...createPatientFormState(), userId: '', mrn: '' });

  function openModal(patient: PatientDto | null) {
    Object.assign(form, createPatientFormState(patient), {
      userId: candidates.value[0]?.id ?? '',
      mrn: patient?.mrn ?? '',
    });
    editTarget.value = patient;
    modalOpen.value = true;
  }

  const formState = computed(() => ({
    ...toPatientProfileInput(form),
    mrn: form.mrn,
    ...(editTarget.value ? {} : { userId: form.userId }),
  }));

  const detailTarget = shallowRef<PatientDto | null>(null);

  const recordTarget = shallowRef<PatientDto | null>(null);
  const doctorsQuery = useQuery(
    doctorsQueryOptions({
      enabled: computed(() => canReadRecords.value && user.value?.role === 'doctor'),
    }),
  );
  const currentDoctorId = computed(
    () =>
      doctorsQuery.data.value?.doctors.find((doctor) => doctor.userId === user.value?.id)?.id ??
      null,
  );
  const recordsQuery = useQuery(
    medicalRecordsQueryOptions(
      () => recordTarget.value?.id,
      () => canReadRecords.value && recordTarget.value !== null,
    ),
  );
  const noteForm = reactive({ content: '' });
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
      record.doctorId === currentDoctorId.value &&
      record.appointmentStatus === 'in_progress'
    );
  }

  function openRecords(patient: PatientDto) {
    noteForm.content = '';
    recordTarget.value = patient;
  }

  function saveNote(recordId: string) {
    noteMutation.mutate({ recordId, content: noteForm.content.trim() });
  }

  const handledPatientQuery = ref<string | null>(null);
  watch(
    [patients, () => route.query.patient],
    ([list]) => {
      if (!canReadRecords.value) {
        return;
      }
      const patientId = typeof route.query.patient === 'string' ? route.query.patient : '';
      if (!patientId || handledPatientQuery.value === patientId) {
        return;
      }
      const match = list.find((patient) => patient.id === patientId);
      if (!match) {
        return;
      }
      handledPatientQuery.value = patientId;
      openRecords(match);
    },
    { immediate: true },
  );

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
      modalOpen.value = false;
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
      modalOpen.value = false;
      editTarget.value = null;
      if (detailTarget.value?.id === data.patient.id) {
        detailTarget.value = data.patient;
      }
      toast.add({
        color: 'success',
        title: 'Patient profile updated',
        description: `Saved updates for ${data.patient.name}.`,
      });
    },
  });

  const isSaving = computed(() => createMutation.isPending.value || updateMutation.isPending.value);

  const deleteMutation = useApiMutation({
    mutationFn: (patient: PatientDto) =>
      apiFetch<OkResponse>(`/api/patients/${encodeURIComponent(patient.id)}`, {
        method: 'DELETE',
      }),
    error: {
      title: 'Could not archive patient profile',
      fallback: 'Failed to archive patient profile',
    },
    invalidate: ['patients'],
    onSuccess: (_data, patient) => {
      toast.add({
        color: 'success',
        title: 'Patient profile archived',
        description: `${patient.name} was archived and removed from active patient directories.`,
      });
    },
  });

  function onSubmit({ data }: FormSubmitEvent<CreatePatientInput | UpdatePatientInput>) {
    if (editTarget.value) {
      updateMutation.mutate({
        id: editTarget.value.id,
        payload: data as UpdatePatientInput,
      });
      return;
    }

    createMutation.mutate(data as CreatePatientInput);
  }

  function archivePatient(patient: PatientDto) {
    confirm({
      title: 'Archive patient profile?',
      description: `Archiving ${patient.name} (${patient.mrn}) hides this record from active patient directories while keeping historical data intact.`,
      confirmLabel: 'Archive profile',
      confirmIcon: 'i-lucide-archive',
      onConfirm: () => deleteMutation.mutateAsync(patient),
    });
  }
</script>

<template>
  <UDashboardPanel id="patients">
    <template #header>
      <UDashboardNavbar title="Patients">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            aria-label="Refresh patients"
            :loading="patientsQuery.isFetching.value"
            @click="patientsQuery.refetch()"
          />
          <UButton
            v-if="canWrite"
            icon="i-lucide-plus"
            label="New patient profile"
            @click="openModal(null)"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            name="search"
            aria-label="Search patients"
            icon="i-lucide-search"
            placeholder="Search by name, MRN, email, or phone..."
            class="w-full sm:w-72"
          />
        </template>

        <template #right>
          <USelect
            v-if="isSuperAdmin"
            v-model="hospitalFilter"
            :items="hospitalFilterItems"
            value-key="value"
            label-key="label"
            class="w-52"
            aria-label="Filter by hospital"
          />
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
          title="Could not load patients"
          :description="errorMessage"
        >
          <template #actions>
            <UButton
              label="Try again"
              color="error"
              variant="outline"
              size="xs"
              @click="patientsQuery.refetch()"
            />
          </template>
        </UAlert>

        <UTable
          v-else
          :data="filteredPatients"
          :columns="columns"
          :loading="patientsQuery.isPending.value"
        >
          <template #name-cell="{ row }">
            <div>
              <p class="font-medium text-highlighted">{{ row.original.name }}</p>
              <p class="text-xs text-muted">{{ row.original.email }}</p>
            </div>
          </template>

          <template #mrn-cell="{ row }">
            <UBadge :label="row.original.mrn" color="neutral" variant="outline" size="sm" />
          </template>

          <template #hospitalName-cell="{ row }">
            <span class="text-sm text-default">{{ row.original.hospitalName }}</span>
          </template>

          <template #dateOfBirth-cell="{ row }">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm text-default">
                {{ formatIsoDate(row.original.dateOfBirth) }} ·
                {{ formatGender(row.original.gender) }}
              </span>
              <UBadge
                v-if="row.original.bloodGroup"
                :label="row.original.bloodGroup"
                color="error"
                variant="subtle"
                size="sm"
              />
            </div>
          </template>

          <template #phone-cell="{ row }">
            <div>
              <p class="text-sm text-default">{{ row.original.phone || '—' }}</p>
              <p v-if="row.original.emergencyContactName" class="text-xs text-muted">
                ICE: {{ row.original.emergencyContactName }}
              </p>
            </div>
          </template>

          <template #actions-header>
            <span class="sr-only">Actions</span>
          </template>

          <template #actions-cell="{ row }">
            <div class="flex justify-end gap-2">
              <UButton
                v-if="canReadRecords"
                label="Records"
                icon="i-lucide-clipboard-list"
                color="neutral"
                variant="outline"
                size="xs"
                @click="openRecords(row.original)"
              />
              <UButton
                label="Details"
                icon="i-lucide-eye"
                color="neutral"
                variant="outline"
                size="xs"
                @click="detailTarget = row.original"
              />
              <UButton
                v-if="canWrite"
                label="Edit"
                icon="i-lucide-pencil"
                color="neutral"
                variant="outline"
                size="xs"
                @click="openModal(row.original)"
              />
              <UButton
                v-if="canArchive"
                label="Archive"
                icon="i-lucide-archive"
                color="error"
                variant="soft"
                size="xs"
                @click="archivePatient(row.original)"
              />
            </div>
          </template>

          <template #empty>
            <UEmpty
              icon="i-lucide-heart-handshake"
              :title="
                patients.length === 0
                  ? 'No patient profiles registered yet'
                  : 'No patients match your search'
              "
              :description="
                patients.length === 0
                  ? 'Create clinical profiles for onboarded patient accounts, or patients can complete their own health profile.'
                  : 'Try adjusting your search or hospital filter.'
              "
            />
          </template>
        </UTable>
      </div>

      <UModal
        v-model:open="modalOpen"
        :title="editTarget ? 'Edit patient profile' : 'New patient profile'"
        :description="
          editTarget
            ? `Update clinical demographics for ${editTarget.name}.`
            : 'Register clinical demographics, emergency contact, and optional address for a patient account.'
        "
        :ui="{ content: 'sm:max-w-2xl', footer: 'justify-end' }"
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
            :schema="editTarget ? updatePatientSchema : createPatientSchema"
            :state="formState"
            class="space-y-5"
            @submit="onSubmit"
          >
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField v-if="!editTarget" name="userId" label="Patient account" required>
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
                :required="editTarget !== null"
                :hint="editTarget ? undefined : 'Optional'"
                :description="editTarget ? undefined : 'Leave blank to auto-generate.'"
              >
                <UInput
                  v-model="form.mrn"
                  :placeholder="editTarget ? undefined : 'e.g. MRN-10042'"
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
            v-if="editTarget || candidates.length > 0"
            type="submit"
            form="patient-form"
            :label="editTarget ? 'Save changes' : 'Create patient profile'"
            :loading="isSaving"
          />
        </template>
      </UModal>

      <USlideover
        :open="detailTarget !== null"
        :title="detailTarget ? detailTarget.name : 'Patient details'"
        :description="
          detailTarget ? `${detailTarget.mrn} · ${detailTarget.hospitalName}` : undefined
        "
        :ui="{ content: 'sm:max-w-lg' }"
        @update:open="
          (open) => {
            if (!open) detailTarget = null;
          }
        "
      >
        <template #body>
          <div v-if="detailTarget" class="space-y-5">
            <UCard variant="subtle" :ui="{ body: 'space-y-2.5 p-4' }">
              <p class="text-xs font-medium tracking-wide text-muted uppercase">Demographics</p>
              <dl class="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt class="text-xs text-muted">Email</dt>
                  <dd class="font-medium text-default">{{ detailTarget.email }}</dd>
                </div>
                <div>
                  <dt class="text-xs text-muted">Phone</dt>
                  <dd class="font-medium text-default">{{ detailTarget.phone || '—' }}</dd>
                </div>
                <div>
                  <dt class="text-xs text-muted">Date of birth</dt>
                  <dd class="font-medium text-default">
                    {{ formatIsoDate(detailTarget.dateOfBirth) }}
                  </dd>
                </div>
                <div>
                  <dt class="text-xs text-muted">Gender</dt>
                  <dd class="font-medium text-default">{{ formatGender(detailTarget.gender) }}</dd>
                </div>
                <div>
                  <dt class="text-xs text-muted">Blood group</dt>
                  <dd class="font-medium text-default">{{ detailTarget.bloodGroup || '—' }}</dd>
                </div>
                <div>
                  <dt class="text-xs text-muted">MRN</dt>
                  <dd class="font-medium text-default">{{ detailTarget.mrn }}</dd>
                </div>
              </dl>
            </UCard>

            <UCard variant="subtle" :ui="{ body: 'space-y-2.5 p-4' }">
              <p class="text-xs font-medium tracking-wide text-muted uppercase">
                Emergency Contact
              </p>
              <dl class="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt class="text-xs text-muted">Name</dt>
                  <dd class="font-medium text-default">
                    {{ detailTarget.emergencyContactName || '—' }}
                  </dd>
                </div>
                <div>
                  <dt class="text-xs text-muted">Relationship</dt>
                  <dd class="font-medium text-default">
                    {{ detailTarget.emergencyContactRelation || '—' }}
                  </dd>
                </div>
                <div class="col-span-2">
                  <dt class="text-xs text-muted">Phone</dt>
                  <dd class="font-medium text-default">
                    {{ detailTarget.emergencyContactPhone || '—' }}
                  </dd>
                </div>
              </dl>
            </UCard>

            <UCard variant="subtle" :ui="{ body: 'space-y-2 p-4' }">
              <p class="text-xs font-medium tracking-wide text-muted uppercase">Address</p>
              <p class="text-sm text-default">{{ formatAddress(detailTarget.address) }}</p>
            </UCard>

            <div class="flex items-center justify-between text-xs text-muted">
              <span>Created {{ formatDateTime(detailTarget.createdAt) }}</span>
              <span>Updated {{ formatDateTime(detailTarget.updatedAt) }}</span>
            </div>
          </div>
        </template>
      </USlideover>

      <USlideover
        :open="recordTarget !== null"
        :title="recordTarget ? `Medical record · ${recordTarget.name}` : 'Medical record'"
        :description="
          recordTarget ? `${recordTarget.mrn} · ${recordTarget.hospitalName}` : undefined
        "
        :ui="{ content: 'sm:max-w-2xl' }"
        @update:open="
          (open) => {
            if (!open) recordTarget = null;
          }
        "
      >
        <template #body>
          <div v-if="recordTarget" class="space-y-4">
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
                    <div
                      class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted"
                    >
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
  </UDashboardPanel>
</template>
