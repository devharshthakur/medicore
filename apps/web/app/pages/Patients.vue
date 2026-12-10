<script setup lang="ts">
  import {
    BLOOD_GROUPS,
    PATIENT_GENDERS,
    type BloodGroup,
    type PatientGender,
  } from '@medcore/shared/constants';
  import {
    createPatientSchema,
    updatePatientSchema,
    type CreatePatientInput,
    type UpdatePatientInput,
  } from '@medcore/shared/schemas';
  import type { OkResponse, PatientDto, PatientResponse } from '@medcore/shared/types';
  import type { FormSubmitEvent, TableColumn } from '@nuxt/ui';
  import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatAddress, formatGender, formatIsoDate } from '~/utils/clinical';
  import {
    adminHospitalsQueryOptions,
    patientCandidatesQueryOptions,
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
  const queryClient = useQueryClient();
  const { user, suspense: authSuspense } = useAuth();

  const isSuperAdmin = computed(() => user.value?.role === 'super-admin');
  const canWrite = computed(() => {
    const role = user.value?.role;
    return role === 'super-admin' || role === 'hospital-admin' || role === 'receptionist';
  });
  const canArchive = computed(() => {
    const role = user.value?.role;
    return role === 'super-admin' || role === 'hospital-admin';
  });

  const search = shallowRef('');
  const hospitalFilter = shallowRef<string>('all');

  const selectedHospitalParam = computed(() =>
    isSuperAdmin.value && hospitalFilter.value !== 'all' ? hospitalFilter.value : undefined,
  );

  const hospitalsQuery = useQuery(adminHospitalsQueryOptions(isSuperAdmin));
  const patientsQuery = useQuery(
    patientsQueryOptions({
      hospitalId: selectedHospitalParam,
    }),
  );
  const candidatesQuery = useQuery(
    patientCandidatesQueryOptions({
      hospitalId: selectedHospitalParam,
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

  const hospitalFilterItems = computed(() => [
    { label: 'All hospitals', value: 'all' },
    ...(hospitalsQuery.data.value?.hospitals ?? []).map((hospital) => ({
      label: hospital.name,
      value: hospital.id,
    })),
  ]);

  const genderItems = PATIENT_GENDERS.map((gender) => ({
    label: formatGender(gender),
    value: gender,
  }));

  const bloodGroupItems = [
    { label: 'Not specified', value: 'none' },
    ...BLOOD_GROUPS.map((group) => ({
      label: group,
      value: group,
    })),
  ];

  const patients = computed(() => patientsQuery.data.value?.patients ?? []);

  const filteredPatients = computed(() => {
    const query = search.value.trim().toLowerCase();
    if (!query) {
      return patients.value;
    }

    return patients.value.filter(
      (patient) =>
        patient.name.toLowerCase().includes(query) ||
        patient.email.toLowerCase().includes(query) ||
        patient.mrn.toLowerCase().includes(query) ||
        (patient.phone ?? '').toLowerCase().includes(query),
    );
  });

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

  // Create modal state
  const createModalOpen = shallowRef(false);
  const createForm = reactive({
    userId: '',
    mrn: '',
    dateOfBirth: '',
    gender: 'prefer_not_to_say' as PatientGender,
    bloodGroup: 'none' as 'none' | BloodGroup,
    phone: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactRelation: '',
    includeAddress: false,
    addressLine1: '',
    addressLine2: '',
    addressCity: '',
    addressState: '',
    addressPostalCode: '',
    addressCountry: '',
  });

  function openCreateModal() {
    createForm.userId = candidates.value[0]?.id ?? '';
    createForm.mrn = '';
    createForm.dateOfBirth = '';
    createForm.gender = 'prefer_not_to_say';
    createForm.bloodGroup = 'none';
    createForm.phone = '';
    createForm.emergencyContactName = '';
    createForm.emergencyContactPhone = '';
    createForm.emergencyContactRelation = '';
    createForm.includeAddress = false;
    createForm.addressLine1 = '';
    createForm.addressLine2 = '';
    createForm.addressCity = '';
    createForm.addressState = '';
    createForm.addressPostalCode = '';
    createForm.addressCountry = '';
    createModalOpen.value = true;
  }

  const normalizedCreateState = computed(() => ({
    userId: createForm.userId,
    mrn: createForm.mrn,
    dateOfBirth: createForm.dateOfBirth,
    gender: createForm.gender,
    bloodGroup: createForm.bloodGroup === 'none' ? null : createForm.bloodGroup,
    phone: createForm.phone,
    emergencyContactName: createForm.emergencyContactName,
    emergencyContactPhone: createForm.emergencyContactPhone,
    emergencyContactRelation: createForm.emergencyContactRelation,
    address: createForm.includeAddress
      ? {
          line1: createForm.addressLine1,
          line2: createForm.addressLine2,
          city: createForm.addressCity,
          state: createForm.addressState,
          postalCode: createForm.addressPostalCode,
          country: createForm.addressCountry,
        }
      : null,
  }));

  // Edit modal state
  const editTarget = shallowRef<PatientDto | null>(null);
  const editForm = reactive({
    mrn: '',
    dateOfBirth: '',
    gender: 'prefer_not_to_say' as PatientGender,
    bloodGroup: 'none' as 'none' | BloodGroup,
    phone: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactRelation: '',
    includeAddress: false,
    addressLine1: '',
    addressLine2: '',
    addressCity: '',
    addressState: '',
    addressPostalCode: '',
    addressCountry: '',
  });

  function openEditModal(patient: PatientDto) {
    editTarget.value = patient;
    editForm.mrn = patient.mrn;
    editForm.dateOfBirth = patient.dateOfBirth;
    editForm.gender = patient.gender;
    editForm.bloodGroup = patient.bloodGroup ?? 'none';
    editForm.phone = patient.phone ?? '';
    editForm.emergencyContactName = patient.emergencyContactName ?? '';
    editForm.emergencyContactPhone = patient.emergencyContactPhone ?? '';
    editForm.emergencyContactRelation = patient.emergencyContactRelation ?? '';
    editForm.includeAddress = patient.address !== null;
    editForm.addressLine1 = patient.address?.line1 ?? '';
    editForm.addressLine2 = patient.address?.line2 ?? '';
    editForm.addressCity = patient.address?.city ?? '';
    editForm.addressState = patient.address?.state ?? '';
    editForm.addressPostalCode = patient.address?.postalCode ?? '';
    editForm.addressCountry = patient.address?.country ?? '';
  }

  const normalizedEditState = computed(() => ({
    mrn: editForm.mrn,
    dateOfBirth: editForm.dateOfBirth,
    gender: editForm.gender,
    bloodGroup: editForm.bloodGroup === 'none' ? null : editForm.bloodGroup,
    phone: editForm.phone,
    emergencyContactName: editForm.emergencyContactName,
    emergencyContactPhone: editForm.emergencyContactPhone,
    emergencyContactRelation: editForm.emergencyContactRelation,
    address: editForm.includeAddress
      ? {
          line1: editForm.addressLine1,
          line2: editForm.addressLine2,
          city: editForm.addressCity,
          state: editForm.addressState,
          postalCode: editForm.addressPostalCode,
          country: editForm.addressCountry,
        }
      : null,
  }));

  // Detail & archive state
  const detailTarget = shallowRef<PatientDto | null>(null);
  const deleteTarget = shallowRef<PatientDto | null>(null);

  const createMutation = useMutation({
    mutationFn: (payload: CreatePatientInput) =>
      apiFetch<PatientResponse>('/api/patients', {
        method: 'POST',
        body: payload,
      }),
    onSuccess: async (data) => {
      createModalOpen.value = false;
      toast.add({
        color: 'success',
        title: 'Patient profile created',
        description: `${data.patient.name} registered under MRN ${data.patient.mrn}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['patients'] });
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: 'Could not create patient profile',
        description: extractApiError(error, 'Failed to create patient profile').message,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdatePatientInput }) =>
      apiFetch<PatientResponse>(`/api/patients/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: payload,
      }),
    onSuccess: async (data) => {
      editTarget.value = null;
      if (detailTarget.value?.id === data.patient.id) {
        detailTarget.value = data.patient;
      }
      toast.add({
        color: 'success',
        title: 'Patient profile updated',
        description: `Saved updates for ${data.patient.name}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['patients'] });
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: 'Could not update patient profile',
        description: extractApiError(error, 'Failed to update patient profile').message,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<OkResponse>(`/api/patients/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      const targetName = deleteTarget.value?.name ?? 'Patient';
      deleteTarget.value = null;
      toast.add({
        color: 'success',
        title: 'Patient profile archived',
        description: `${targetName} was archived and removed from active patient directories.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['patients'] });
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: 'Could not archive patient profile',
        description: extractApiError(error, 'Failed to archive patient profile').message,
      });
    },
  });

  function onCreateSubmit(event: FormSubmitEvent<CreatePatientInput>) {
    createMutation.mutate(event.data);
  }

  function onEditSubmit(event: FormSubmitEvent<UpdatePatientInput>) {
    if (!editTarget.value) {
      return;
    }

    updateMutation.mutate({
      id: editTarget.value.id,
      payload: event.data,
    });
  }

  function confirmDelete() {
    if (!deleteTarget.value) {
      return;
    }

    deleteMutation.mutate(deleteTarget.value.id);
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
            @click="openCreateModal"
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
                @click="openEditModal(row.original)"
              />
              <UButton
                v-if="canArchive"
                label="Archive"
                icon="i-lucide-archive"
                color="error"
                variant="soft"
                size="xs"
                @click="deleteTarget = row.original"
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

      <!-- Create patient modal -->
      <UModal
        v-model:open="createModalOpen"
        title="New patient profile"
        description="Register clinical demographics, emergency contact, and optional address for a patient account."
        :ui="{ content: 'sm:max-w-2xl', footer: 'justify-end' }"
      >
        <template #body>
          <UAlert
            v-if="!candidatesQuery.isPending.value && candidates.length === 0"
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
            id="create-patient-form"
            :schema="createPatientSchema"
            :state="normalizedCreateState"
            class="space-y-5"
            @submit="onCreateSubmit"
          >
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField name="userId" label="Patient account" required>
                <USelect
                  v-model="createForm.userId"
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
                hint="Optional"
                description="Leave blank to auto-generate."
              >
                <UInput v-model="createForm.mrn" placeholder="e.g. MRN-10042" class="w-full" />
              </UFormField>

              <UFormField name="dateOfBirth" label="Date of birth" required>
                <UInput v-model="createForm.dateOfBirth" type="date" class="w-full" />
              </UFormField>

              <UFormField name="gender" label="Gender" required>
                <USelect
                  v-model="createForm.gender"
                  :items="genderItems"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>

              <UFormField name="bloodGroup" label="Blood group" hint="Optional">
                <USelect
                  v-model="createForm.bloodGroup"
                  :items="bloodGroupItems"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>

              <UFormField name="phone" label="Phone" hint="Optional">
                <UInput v-model="createForm.phone" placeholder="+1 555-0140" class="w-full" />
              </UFormField>
            </div>

            <div class="space-y-3 border-t border-default pt-4">
              <p class="text-sm font-medium text-highlighted">Emergency contact</p>
              <div class="grid gap-4 sm:grid-cols-3">
                <UFormField name="emergencyContactName" label="Name" hint="Optional">
                  <UInput v-model="createForm.emergencyContactName" class="w-full" />
                </UFormField>

                <UFormField name="emergencyContactPhone" label="Phone" hint="Optional">
                  <UInput v-model="createForm.emergencyContactPhone" class="w-full" />
                </UFormField>

                <UFormField name="emergencyContactRelation" label="Relationship" hint="Optional">
                  <UInput v-model="createForm.emergencyContactRelation" class="w-full" />
                </UFormField>
              </div>
            </div>

            <div class="space-y-3 border-t border-default pt-4">
              <div class="flex items-center justify-between">
                <p class="text-sm font-medium text-highlighted">Address</p>
                <USwitch v-model="createForm.includeAddress" label="Include address" size="sm" />
              </div>

              <div v-if="createForm.includeAddress" class="grid gap-4 sm:grid-cols-2">
                <UFormField name="address.line1" label="Line 1" required class="sm:col-span-2">
                  <UInput v-model="createForm.addressLine1" class="w-full" />
                </UFormField>

                <UFormField
                  name="address.line2"
                  label="Line 2"
                  hint="Optional"
                  class="sm:col-span-2"
                >
                  <UInput v-model="createForm.addressLine2" class="w-full" />
                </UFormField>

                <UFormField name="address.city" label="City" required>
                  <UInput v-model="createForm.addressCity" class="w-full" />
                </UFormField>

                <UFormField name="address.state" label="State / Province" required>
                  <UInput v-model="createForm.addressState" class="w-full" />
                </UFormField>

                <UFormField name="address.postalCode" label="Postal code" required>
                  <UInput v-model="createForm.addressPostalCode" class="w-full" />
                </UFormField>

                <UFormField name="address.country" label="Country" required>
                  <UInput v-model="createForm.addressCountry" class="w-full" />
                </UFormField>
              </div>
            </div>
          </UForm>
        </template>

        <template #footer="{ close }">
          <UButton
            label="Cancel"
            color="neutral"
            variant="outline"
            :disabled="createMutation.isPending.value"
            @click="close"
          />
          <UButton
            v-if="candidates.length > 0"
            type="submit"
            form="create-patient-form"
            label="Create patient profile"
            :loading="createMutation.isPending.value"
          />
        </template>
      </UModal>

      <!-- Edit patient modal -->
      <UModal
        :open="editTarget !== null"
        title="Edit patient profile"
        :description="
          editTarget ? `Update clinical demographics for ${editTarget.name}.` : undefined
        "
        :ui="{ content: 'sm:max-w-2xl', footer: 'justify-end' }"
        @update:open="
          (open) => {
            if (!open) editTarget = null;
          }
        "
      >
        <template #body>
          <UForm
            id="edit-patient-form"
            :schema="updatePatientSchema"
            :state="normalizedEditState"
            class="space-y-5"
            @submit="onEditSubmit"
          >
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField name="mrn" label="Medical Record Number (MRN)" required>
                <UInput v-model="editForm.mrn" class="w-full" />
              </UFormField>

              <UFormField name="dateOfBirth" label="Date of birth" required>
                <UInput v-model="editForm.dateOfBirth" type="date" class="w-full" />
              </UFormField>

              <UFormField name="gender" label="Gender" required>
                <USelect
                  v-model="editForm.gender"
                  :items="genderItems"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>

              <UFormField name="bloodGroup" label="Blood group" hint="Optional">
                <USelect
                  v-model="editForm.bloodGroup"
                  :items="bloodGroupItems"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>

              <UFormField name="phone" label="Phone" hint="Optional" class="sm:col-span-2">
                <UInput v-model="editForm.phone" class="w-full" />
              </UFormField>
            </div>

            <div class="space-y-3 border-t border-default pt-4">
              <p class="text-sm font-medium text-highlighted">Emergency contact</p>
              <div class="grid gap-4 sm:grid-cols-3">
                <UFormField name="emergencyContactName" label="Name" hint="Optional">
                  <UInput v-model="editForm.emergencyContactName" class="w-full" />
                </UFormField>

                <UFormField name="emergencyContactPhone" label="Phone" hint="Optional">
                  <UInput v-model="editForm.emergencyContactPhone" class="w-full" />
                </UFormField>

                <UFormField name="emergencyContactRelation" label="Relationship" hint="Optional">
                  <UInput v-model="editForm.emergencyContactRelation" class="w-full" />
                </UFormField>
              </div>
            </div>

            <div class="space-y-3 border-t border-default pt-4">
              <div class="flex items-center justify-between">
                <p class="text-sm font-medium text-highlighted">Address</p>
                <USwitch v-model="editForm.includeAddress" label="Include address" size="sm" />
              </div>

              <div v-if="editForm.includeAddress" class="grid gap-4 sm:grid-cols-2">
                <UFormField name="address.line1" label="Line 1" required class="sm:col-span-2">
                  <UInput v-model="editForm.addressLine1" class="w-full" />
                </UFormField>

                <UFormField
                  name="address.line2"
                  label="Line 2"
                  hint="Optional"
                  class="sm:col-span-2"
                >
                  <UInput v-model="editForm.addressLine2" class="w-full" />
                </UFormField>

                <UFormField name="address.city" label="City" required>
                  <UInput v-model="editForm.addressCity" class="w-full" />
                </UFormField>

                <UFormField name="address.state" label="State / Province" required>
                  <UInput v-model="editForm.addressState" class="w-full" />
                </UFormField>

                <UFormField name="address.postalCode" label="Postal code" required>
                  <UInput v-model="editForm.addressPostalCode" class="w-full" />
                </UFormField>

                <UFormField name="address.country" label="Country" required>
                  <UInput v-model="editForm.addressCountry" class="w-full" />
                </UFormField>
              </div>
            </div>
          </UForm>
        </template>

        <template #footer="{ close }">
          <UButton
            label="Cancel"
            color="neutral"
            variant="outline"
            :disabled="updateMutation.isPending.value"
            @click="close"
          />
          <UButton
            type="submit"
            form="edit-patient-form"
            label="Save changes"
            :loading="updateMutation.isPending.value"
          />
        </template>
      </UModal>

      <!-- Patient details slideover -->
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

      <!-- Archive confirmation modal -->
      <UModal
        :open="deleteTarget !== null"
        title="Archive patient profile?"
        :description="
          deleteTarget
            ? `Archiving ${deleteTarget.name} (${deleteTarget.mrn}) hides this record from active patient directories while keeping historical data intact.`
            : undefined
        "
        :ui="{ footer: 'justify-end' }"
        @update:open="
          (open) => {
            if (!open) deleteTarget = null;
          }
        "
      >
        <template #footer="{ close }">
          <UButton
            label="Cancel"
            color="neutral"
            variant="outline"
            :disabled="deleteMutation.isPending.value"
            @click="close"
          />
          <UButton
            label="Archive profile"
            color="error"
            icon="i-lucide-archive"
            :loading="deleteMutation.isPending.value"
            @click="confirmDelete"
          />
        </template>
      </UModal>
    </template>
  </UDashboardPanel>
</template>
