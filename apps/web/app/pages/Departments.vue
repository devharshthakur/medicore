<script setup lang="ts">
  import {
    createDepartmentSchema,
    updateDepartmentSchema,
    type CreateDepartmentInput,
    type UpdateDepartmentInput,
  } from '@medcore/shared/schemas';
  import type { DepartmentDto, DepartmentResponse } from '@medcore/shared/types';
  import type { FormSubmitEvent, TableColumn } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { matchesSearch } from '~/utils/clinical';
  import { adminHospitalsQueryOptions, departmentsQueryOptions } from '~/utils/queries';
  import { formatDateTime } from '~/utils/roles';

  definePageMeta({
    layout: 'dashboard',
    middleware: 'auth',
    path: '/departments',
  });

  const route = useRoute();
  const toast = useToast();
  const { user, suspense: authSuspense, isSuperAdmin, hasRole } = useAuth();
  const canManage = hasRole('super-admin', 'hospital-admin');

  const initialHospitalId =
    typeof route.query.hospitalId === 'string' && route.query.hospitalId.trim()
      ? route.query.hospitalId.trim()
      : '';

  const selectedHospitalId = shallowRef<string>(initialHospitalId);
  const search = shallowRef('');
  const statusFilter = shallowRef<'all' | 'active' | 'inactive'>('all');

  const hospitalsQuery = useQuery(adminHospitalsQueryOptions(isSuperAdmin));

  watch(
    () => hospitalsQuery.data.value?.hospitals,
    (hospitals) => {
      if (!isSuperAdmin.value || !hospitals || hospitals.length === 0) {
        return;
      }

      if (
        !selectedHospitalId.value ||
        !hospitals.some((hospital) => hospital.id === selectedHospitalId.value)
      ) {
        selectedHospitalId.value = hospitals[0]!.id;
      }
    },
    { immediate: true },
  );

  const activeHospitalId = computed(() => {
    if (isSuperAdmin.value) {
      return selectedHospitalId.value || hospitalsQuery.data.value?.hospitals[0]?.id || undefined;
    }

    return user.value?.hospitalId ?? undefined;
  });

  const departmentsQuery = useQuery(
    departmentsQueryOptions({
      hospitalId: activeHospitalId,
    }),
  );

  onServerPrefetch(async () => {
    await authSuspense();
    if (isSuperAdmin.value) {
      await hospitalsQuery.suspense();
    }
    if (activeHospitalId.value) {
      await departmentsQuery.suspense();
    }
  });

  const hospitalSelectItems = computed(() =>
    (hospitalsQuery.data.value?.hospitals ?? []).map((hospital) => ({
      label: hospital.name,
      value: hospital.id,
    })),
  );

  const statusFilterItems = [
    { label: 'All statuses', value: 'all' },
    { label: 'Active', value: 'active' },
    { label: 'Inactive', value: 'inactive' },
  ];

  const columns = computed<TableColumn<DepartmentDto>[]>(() => [
    { accessorKey: 'name', header: 'Department' },
    { accessorKey: 'description', header: 'Description' },
    { accessorKey: 'isActive', header: 'Status' },
    { accessorKey: 'updatedAt', header: 'Updated' },
    ...(canManage.value ? [{ id: 'actions' }] : []),
  ]);

  const departments = computed(() => departmentsQuery.data.value?.departments ?? []);

  const filteredDepartments = computed(() =>
    departments.value.filter(
      (department) =>
        (statusFilter.value === 'all' ||
          department.isActive === (statusFilter.value === 'active')) &&
        matchesSearch(search.value, department.name, department.code, department.description),
    ),
  );

  const errorMessage = computed(() =>
    departmentsQuery.error.value
      ? extractApiError(departmentsQuery.error.value, 'Could not load departments').message
      : null,
  );

  // Create and edit share one modal; a null `editTarget` means create.
  const modalOpen = shallowRef(false);
  const editTarget = shallowRef<DepartmentDto | null>(null);
  const form = reactive({
    name: '',
    code: '',
    description: '',
    isActive: true,
  });

  function openModal(department: DepartmentDto | null) {
    Object.assign(form, {
      name: department?.name ?? '',
      code: department?.code ?? '',
      description: department?.description ?? '',
      isActive: department?.isActive ?? true,
    });
    editTarget.value = department;
    modalOpen.value = true;
  }

  const createMutation = useApiMutation({
    mutationFn: (payload: CreateDepartmentInput) =>
      apiFetch<DepartmentResponse>(
        `/api/hospitals/${encodeURIComponent(activeHospitalId.value!)}/departments`,
        {
          method: 'POST',
          body: payload,
        },
      ),
    error: {
      title: 'Could not create department',
      fallback: 'Failed to create department',
    },
    invalidate: ['departments'],
    onSuccess: (data) => {
      modalOpen.value = false;
      toast.add({
        color: 'success',
        title: 'Department created',
        description: `${data.department.name} was added to ${data.department.hospitalName}.`,
      });
    },
  });

  const updateMutation = useApiMutation({
    mutationFn: ({
      hospitalId,
      departmentId,
      payload,
    }: {
      hospitalId: string;
      departmentId: string;
      payload: UpdateDepartmentInput;
    }) =>
      apiFetch<DepartmentResponse>(
        `/api/hospitals/${encodeURIComponent(hospitalId)}/departments/${encodeURIComponent(departmentId)}`,
        {
          method: 'PATCH',
          body: payload,
        },
      ),
    error: {
      title: 'Could not update department',
      fallback: 'Failed to update department',
    },
    invalidate: ['departments'],
    onSuccess: (data) => {
      modalOpen.value = false;
      editTarget.value = null;
      toast.add({
        color: 'success',
        title: 'Department updated',
        description: `${data.department.name} is now ${data.department.isActive ? 'active' : 'inactive'}.`,
      });
    },
  });

  const isSaving = computed(() => createMutation.isPending.value || updateMutation.isPending.value);

  // The active schema depends on the modal mode, which is what narrows `data`.
  function onSubmit({ data }: FormSubmitEvent<CreateDepartmentInput | UpdateDepartmentInput>) {
    if (!activeHospitalId.value) {
      return;
    }

    if (editTarget.value) {
      updateMutation.mutate({
        hospitalId: editTarget.value.hospitalId,
        departmentId: editTarget.value.id,
        payload: data as UpdateDepartmentInput,
      });
      return;
    }

    createMutation.mutate(data as CreateDepartmentInput);
  }

  function toggleDepartmentStatus(department: DepartmentDto) {
    updateMutation.mutate({
      hospitalId: department.hospitalId,
      departmentId: department.id,
      payload: { isActive: !department.isActive },
    });
  }
</script>

<template>
  <UDashboardPanel id="departments">
    <template #header>
      <UDashboardNavbar title="Departments">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            aria-label="Refresh departments"
            :loading="departmentsQuery.isFetching.value"
            :disabled="!activeHospitalId"
            @click="departmentsQuery.refetch()"
          />
          <UButton
            v-if="canManage"
            icon="i-lucide-plus"
            label="New department"
            :disabled="!activeHospitalId"
            @click="openModal(null)"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            name="search"
            aria-label="Search departments"
            icon="i-lucide-search"
            placeholder="Search by name or code..."
            class="w-full sm:w-64"
          />
        </template>

        <template #right>
          <div class="flex flex-wrap items-center gap-2">
            <USelect
              v-if="isSuperAdmin"
              v-model="selectedHospitalId"
              :items="hospitalSelectItems"
              value-key="value"
              label-key="label"
              placeholder="Select hospital"
              class="w-56"
              aria-label="Select hospital"
            />
            <USelect
              v-model="statusFilter"
              :items="statusFilterItems"
              value-key="value"
              label-key="label"
              class="w-40"
              aria-label="Filter by status"
            />
          </div>
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <UAlert
          v-if="isSuperAdmin && !hospitalsQuery.isPending.value && hospitalSelectItems.length === 0"
          color="warning"
          variant="subtle"
          icon="i-lucide-building-2"
          title="No hospitals registered"
          description="Create a hospital before configuring clinical departments."
        >
          <template #actions>
            <UButton
              to="/admin/hospitals"
              label="Manage hospitals"
              color="warning"
              variant="outline"
              size="xs"
            />
          </template>
        </UAlert>

        <UAlert
          v-else-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Could not load departments"
          :description="errorMessage"
        >
          <template #actions>
            <UButton
              label="Try again"
              color="error"
              variant="outline"
              size="xs"
              @click="departmentsQuery.refetch()"
            />
          </template>
        </UAlert>

        <UTable
          v-else
          :data="filteredDepartments"
          :columns="columns"
          :loading="departmentsQuery.isPending.value && Boolean(activeHospitalId)"
        >
          <template #name-cell="{ row }">
            <div class="flex items-center gap-2">
              <span class="font-medium text-highlighted">{{ row.original.name }}</span>
              <UBadge
                v-if="row.original.code"
                :label="row.original.code"
                color="neutral"
                variant="outline"
                size="sm"
              />
            </div>
          </template>

          <template #description-cell="{ row }">
            <span class="line-clamp-2 max-w-md text-sm text-muted">
              {{ row.original.description || '—' }}
            </span>
          </template>

          <template #isActive-cell="{ row }">
            <UBadge
              :label="row.original.isActive ? 'Active' : 'Inactive'"
              :color="row.original.isActive ? 'success' : 'neutral'"
              variant="subtle"
            />
          </template>

          <template #updatedAt-cell="{ row }">
            <span class="text-sm text-muted">{{ formatDateTime(row.original.updatedAt) }}</span>
          </template>

          <template #actions-header>
            <span class="sr-only">Actions</span>
          </template>

          <template #actions-cell="{ row }">
            <div class="flex justify-end gap-2">
              <UButton
                label="Edit"
                icon="i-lucide-pencil"
                color="neutral"
                variant="outline"
                size="xs"
                @click="openModal(row.original)"
              />
              <UButton
                :label="row.original.isActive ? 'Deactivate' : 'Activate'"
                :color="row.original.isActive ? 'warning' : 'success'"
                variant="soft"
                size="xs"
                :loading="updateMutation.isPending.value"
                @click="toggleDepartmentStatus(row.original)"
              />
            </div>
          </template>

          <template #empty>
            <UEmpty
              icon="i-lucide-layout-grid"
              :title="
                departments.length === 0
                  ? 'No departments configured yet'
                  : 'No departments match your filters'
              "
              :description="
                departments.length === 0
                  ? 'Create clinical departments such as Cardiology, Pediatrics, or Orthopedics to assign doctors.'
                  : 'Try clearing your search or status filter.'
              "
            />
          </template>
        </UTable>
      </div>

      <!-- Create / edit department modal -->
      <UModal
        v-model:open="modalOpen"
        :title="editTarget ? 'Edit department' : 'New department'"
        :description="
          editTarget
            ? `Update ${editTarget.name} settings.`
            : 'Add a clinical department to this hospital.'
        "
        :ui="{ footer: 'justify-end' }"
        @update:open="
          (open) => {
            if (!open) editTarget = null;
          }
        "
      >
        <template #body>
          <UForm
            id="department-form"
            :schema="editTarget ? updateDepartmentSchema : createDepartmentSchema"
            :state="form"
            class="space-y-4"
            @submit="onSubmit"
          >
            <UFormField name="name" label="Department name" required>
              <UInput v-model="form.name" placeholder="e.g. Cardiology" class="w-full" />
            </UFormField>

            <UFormField name="code" label="Code" hint="Optional">
              <UInput v-model="form.code" placeholder="e.g. CARD" class="w-full" />
            </UFormField>

            <UFormField name="description" label="Description" hint="Optional">
              <UTextarea
                v-model="form.description"
                placeholder="Clinical scope, outpatient units, or specialty notes..."
                :rows="3"
                class="w-full"
              />
            </UFormField>

            <UFormField name="isActive">
              <USwitch
                v-model="form.isActive"
                label="Active department"
                :description="
                  editTarget
                    ? 'Inactive departments remain on historical records but cannot be assigned to new doctors.'
                    : 'Inactive departments cannot be assigned to new doctors.'
                "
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
            type="submit"
            form="department-form"
            :label="editTarget ? 'Save changes' : 'Create department'"
            :loading="isSaving"
          />
        </template>
      </UModal>
    </template>
  </UDashboardPanel>
</template>
