<script setup lang="ts">
  import type { DoctorDto, OkResponse } from '@medcore/shared/types';
  import type { TableColumn } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import DoctorProfileDialog from '~/components/DoctorProfileDialog.vue';
  import DoctorScheduleSlideover from '~/components/DoctorScheduleSlideover.vue';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { useConfirmDialog } from '~/composables/useConfirmDialog';
  import { useHospitalFilter } from '~/composables/useHospitalFilter';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatCurrencyCents, formatDayOfWeekShort } from '~/utils/clinical';
  import {
    candidatesQueryOptions,
    departmentsQueryOptions,
    doctorsQueryOptions,
  } from '~/utils/queries';
  import { matchesSearch } from '~/utils/search';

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

  const candidates = computed(() => candidatesQuery.data.value?.candidates ?? []);

  const profileOpen = shallowRef(false);
  const editTarget = shallowRef<DoctorDto | null>(null);

  function openModal(doctor: DoctorDto | null) {
    editTarget.value = doctor;
    profileOpen.value = true;
  }

  function onProfileOpenChange(open: boolean) {
    profileOpen.value = open;
    if (!open) {
      editTarget.value = null;
    }
  }

  const availabilityTarget = shallowRef<DoctorDto | null>(null);

  function canEditAvailability(doctor: DoctorDto): boolean {
    if (canManage.value) {
      return true;
    }

    return user.value?.role === 'doctor' && doctor.userId === user.value.id;
  }

  const availabilityCanEdit = computed(() =>
    availabilityTarget.value ? canEditAvailability(availabilityTarget.value) : false,
  );

  function openAvailabilitySlideover(doctor: DoctorDto) {
    availabilityTarget.value = doctor;
  }

  function closeAvailabilitySlideover() {
    availabilityTarget.value = null;
  }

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

  function archiveDoctor(doctor: DoctorDto) {
    confirm({
      title: 'Archive doctor profile?',
      description: `Archiving ${doctor.name}'s clinical profile hides them from active hospital directories while preserving historical records.`,
      confirmLabel: 'Archive profile',
      confirmIcon: 'i-lucide-archive',
      onConfirm: () => deleteMutation.mutateAsync(doctor),
    });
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

      <DoctorProfileDialog
        :open="profileOpen"
        :doctor="editTarget"
        :candidates="candidates"
        :candidates-pending="candidatesQuery.isPending.value"
        :is-super-admin="isSuperAdmin"
        :fallback-hospital-id="user?.hospitalId ?? undefined"
        @update:open="onProfileOpenChange"
      />

      <DoctorScheduleSlideover
        :doctor="availabilityTarget"
        :can-edit="availabilityCanEdit"
        @close="closeAvailabilitySlideover"
      />
    </template>
  </UDashboardPanel>
</template>
