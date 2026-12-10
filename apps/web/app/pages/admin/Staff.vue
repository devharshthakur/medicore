<script setup lang="ts">
  import {
    APP_ROLES,
    MANAGED_STAFF_ROLES,
    isManagedStaffRole,
    type AppRole,
    type ManagedStaffRole
  } from '@medcore/shared/constants'
  import {
    updateUserRoleSchema,
    type UpdateUserRoleInput
  } from '@medcore/shared/schemas'
  import type {
    DeactivateUserResponse,
    ManagedUserDto,
    UpdateUserRoleResponse
  } from '@medcore/shared/types'
  import type { FormSubmitEvent, TableColumn } from '@nuxt/ui'
  import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
  import { useAuth } from '~/composables/useAuth'
  import { apiFetch, extractApiError } from '~/utils/api'
  import {
    adminHospitalsQueryOptions,
    usersQueryOptions
  } from '~/utils/queries'
  import { ROLE_META, formatDateTime, formatRole } from '~/utils/roles'

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['super-admin', 'hospital-admin'],
    path: '/admin/staff'
  })

  const toast = useToast()
  const queryClient = useQueryClient()
  const { user: currentUser, suspense: authSuspense } = useAuth()

  const isSuperAdmin = computed(() => currentUser.value?.role === 'super-admin')
  const isHospitalAdmin = computed(
    () => currentUser.value?.role === 'hospital-admin'
  )

  const search = shallowRef('')
  const roleFilter = shallowRef<'all' | AppRole>('all')
  const hospitalFilter = shallowRef<string>('all')
  const statusFilter = shallowRef<'all' | 'active' | 'deactivated'>('all')

  const roleTarget = shallowRef<ManagedUserDto | null>(null)
  const deactivateTarget = shallowRef<ManagedUserDto | null>(null)

  const roleEditState = reactive<{ role: ManagedStaffRole | undefined }>({
    role: undefined
  })

  const selectedHospitalParam = computed(() =>
    isSuperAdmin.value && hospitalFilter.value !== 'all' ?
      hospitalFilter.value
    : undefined
  )
  const selectedRoleParam = computed(() =>
    roleFilter.value !== 'all' ? roleFilter.value : undefined
  )

  const usersQuery = useQuery(
    usersQueryOptions({
      hospitalId: selectedHospitalParam,
      role: selectedRoleParam
    })
  )

  const hospitalsQuery = useQuery(adminHospitalsQueryOptions(isSuperAdmin))

  onServerPrefetch(async () => {
    await authSuspense()
    const tasks: Promise<unknown>[] = [usersQuery.suspense()]

    if (isSuperAdmin.value) {
      tasks.push(hospitalsQuery.suspense())
    }

    await Promise.all(tasks)
  })

  const pageTitle = computed(() =>
    isSuperAdmin.value ? 'Hospital Admins & Directory' : 'Staff Directory'
  )

  const roleFilterItems = [
    { label: 'All roles', value: 'all' },
    ...APP_ROLES.map((role) => ({
      label: formatRole(role),
      value: role
    }))
  ]

  const statusFilterItems = [
    { label: 'All statuses', value: 'all' },
    { label: 'Active', value: 'active' },
    { label: 'Deactivated', value: 'deactivated' }
  ]

  const hospitalFilterItems = computed(() => [
    { label: 'All hospitals', value: 'all' },
    ...(hospitalsQuery.data.value?.hospitals ?? []).map((hospital) => ({
      label: hospital.name,
      value: hospital.id
    }))
  ])

  const managedRoleItems = MANAGED_STAFF_ROLES.map((role) => ({
    label: formatRole(role),
    value: role
  }))

  const columns = computed<TableColumn<ManagedUserDto>[]>(() => [
    { accessorKey: 'name', header: 'User' },
    { accessorKey: 'role', header: 'Role' },
    ...(isSuperAdmin.value ?
      [{ accessorKey: 'hospitalName', header: 'Hospital' }]
    : []),
    { accessorKey: 'banned', header: 'Status' },
    { accessorKey: 'createdAt', header: 'Joined' },
    { id: 'actions' }
  ])

  const users = computed(() => usersQuery.data.value?.users ?? [])

  const filteredUsers = computed(() => {
    const query = search.value.trim().toLowerCase()

    return users.value.filter((entry) => {
      if (statusFilter.value === 'active' && entry.banned) {
        return false
      }

      if (statusFilter.value === 'deactivated' && !entry.banned) {
        return false
      }

      if (!query) {
        return true
      }

      return (
        entry.name.toLowerCase().includes(query) ||
        entry.email.toLowerCase().includes(query) ||
        (entry.hospitalName ?? '').toLowerCase().includes(query)
      )
    })
  })

  const errorMessage = computed(() =>
    usersQuery.error.value ?
      extractApiError(usersQuery.error.value, 'Could not load users').message
    : null
  )

  function canChangeRole(target: ManagedUserDto): boolean {
    if (
      !isHospitalAdmin.value ||
      target.banned ||
      target.id === currentUser.value?.id
    ) {
      return false
    }

    return isManagedStaffRole(target.role)
  }

  function canDeactivate(target: ManagedUserDto): boolean {
    if (target.banned || target.id === currentUser.value?.id) {
      return false
    }

    if (isSuperAdmin.value) {
      return target.role === 'hospital-admin'
    }

    if (isHospitalAdmin.value) {
      return isManagedStaffRole(target.role)
    }

    return false
  }

  function openRoleModal(target: ManagedUserDto) {
    roleTarget.value = target
    roleEditState.role =
      isManagedStaffRole(target.role) ? target.role : MANAGED_STAFF_ROLES[0]
  }

  const updateRoleMutation = useMutation({
    mutationFn: ({
      userId,
      role
    }: {
      userId: string
      role: ManagedStaffRole
    }) =>
      apiFetch<UpdateUserRoleResponse>(
        `/api/users/${encodeURIComponent(userId)}/role`,
        {
          method: 'PATCH',
          body: { role }
        }
      ),
    onSuccess: async (data) => {
      const targetName = roleTarget.value?.name ?? 'User'
      roleTarget.value = null
      toast.add({
        color: 'success',
        title: 'Role updated',
        description: `${targetName} is now ${formatRole(data.user.role)}. Active sessions were revoked.`
      })
      await queryClient.invalidateQueries({ queryKey: ['users'] })
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: 'Could not update role',
        description: extractApiError(error, 'Failed to change staff role')
          .message
      })
    }
  })

  const deactivateMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch<DeactivateUserResponse>(
        `/api/users/${encodeURIComponent(userId)}/deactivate`,
        {
          method: 'POST'
        }
      ),
    onSuccess: async () => {
      const targetName = deactivateTarget.value?.name ?? 'User'
      deactivateTarget.value = null
      toast.add({
        color: 'success',
        title: 'Account deactivated',
        description: `${targetName} has been deactivated and signed out of all devices.`
      })
      await queryClient.invalidateQueries({ queryKey: ['users'] })
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: 'Could not deactivate account',
        description: extractApiError(error, 'Failed to deactivate user').message
      })
    }
  })

  function onRoleSubmit(event: FormSubmitEvent<UpdateUserRoleInput>) {
    if (!roleTarget.value) {
      return
    }

    if (event.data.role === roleTarget.value.role) {
      toast.add({
        color: 'warning',
        title: 'No change',
        description: 'Choose a different role to update this user.'
      })
      return
    }

    updateRoleMutation.mutate({
      userId: roleTarget.value.id,
      role: event.data.role
    })
  }

  function confirmDeactivate() {
    if (!deactivateTarget.value) {
      return
    }

    deactivateMutation.mutate(deactivateTarget.value.id)
  }

  function statusBadge(entry: ManagedUserDto): {
    label: string
    color: 'error' | 'success' | 'warning'
  } {
    if (entry.banned) {
      return { label: 'Deactivated', color: 'error' }
    }

    if (!entry.emailVerified) {
      return { label: 'Unverified', color: 'warning' }
    }

    return { label: 'Active', color: 'success' }
  }
</script>

<template>
  <UDashboardPanel id="admin-staff">
    <template #header>
      <UDashboardNavbar :title="pageTitle">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            aria-label="Refresh directory"
            :loading="usersQuery.isFetching.value"
            @click="usersQuery.refetch()"
          />
          <UButton
            to="/invitations"
            icon="i-lucide-mail-plus"
            :label="isSuperAdmin ? 'Invite admin' : 'Invite staff'"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            name="search"
            aria-label="Search accounts"
            icon="i-lucide-search"
            placeholder="Search by name or email..."
            class="w-full sm:w-64"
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
              class="w-48"
              aria-label="Filter by hospital"
            />
            <USelect
              v-model="roleFilter"
              :items="roleFilterItems"
              value-key="value"
              label-key="label"
              class="w-44"
              aria-label="Filter by role"
            />
            <USelect
              v-model="statusFilter"
              :items="statusFilterItems"
              value-key="value"
              label-key="label"
              class="w-36"
              aria-label="Filter by status"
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
          title="Could not load accounts"
          :description="errorMessage"
        >
          <template #actions>
            <UButton
              label="Try again"
              color="error"
              variant="outline"
              size="xs"
              @click="usersQuery.refetch()"
            />
          </template>
        </UAlert>

        <UTable
          v-else
          :data="filteredUsers"
          :columns="columns"
          :loading="usersQuery.isPending.value"
        >
          <template #name-cell="{ row }">
            <div>
              <div class="flex items-center gap-2">
                <p class="font-medium text-highlighted">
                  {{ row.original.name }}
                </p>
                <UBadge
                  v-if="row.original.id === currentUser?.id"
                  label="You"
                  color="neutral"
                  variant="outline"
                  size="sm"
                />
              </div>
              <p class="text-xs text-muted">{{ row.original.email }}</p>
            </div>
          </template>

          <template #role-cell="{ row }">
            <UBadge
              :label="ROLE_META[row.original.role].label"
              :color="ROLE_META[row.original.role].color"
              variant="subtle"
            />
          </template>

          <template #hospitalName-cell="{ row }">
            <span class="text-sm text-default">{{
              row.original.hospitalName ?? 'Platform'
            }}</span>
          </template>

          <template #banned-cell="{ row }">
            <UBadge
              :label="statusBadge(row.original).label"
              :color="statusBadge(row.original).color"
              variant="subtle"
            />
          </template>

          <template #createdAt-cell="{ row }">
            <span class="text-sm text-muted">{{
              formatDateTime(row.original.createdAt)
            }}</span>
          </template>

          <template #actions-header>
            <span class="sr-only">Actions</span>
          </template>

          <template #actions-cell="{ row }">
            <div class="flex justify-end gap-2">
              <UButton
                v-if="canChangeRole(row.original)"
                label="Change role"
                icon="i-lucide-user-cog"
                color="neutral"
                variant="outline"
                size="xs"
                @click="openRoleModal(row.original)"
              />
              <UButton
                v-if="canDeactivate(row.original)"
                label="Deactivate"
                icon="i-lucide-user-x"
                color="error"
                variant="soft"
                size="xs"
                @click="deactivateTarget = row.original"
              />
            </div>
          </template>

          <template #empty>
            <UEmpty
              icon="i-lucide-users"
              :title="
                users.length === 0 ?
                  'No accounts found'
                : 'No accounts match your filters'
              "
              :description="
                users.length === 0 ?
                  'Invited accounts will appear here once created.'
                : 'Try adjusting your search, role, or status filter.'
              "
            />
          </template>
        </UTable>
      </div>

      <UModal
        :open="roleTarget !== null"
        title="Change staff role"
        :description="
          roleTarget ?
            `Update ${roleTarget.name}'s role. Changing a role revokes their active sessions immediately.`
          : undefined
        "
        :ui="{ footer: 'justify-end' }"
        @update:open="
          (open) => {
            if (!open) roleTarget = null
          }
        "
      >
        <template #body>
          <UForm
            id="change-role-form"
            :schema="updateUserRoleSchema"
            :state="roleEditState"
            class="space-y-4"
            @submit="onRoleSubmit"
          >
            <UFormField name="role" label="New staff role" required>
              <USelect
                v-model="roleEditState.role"
                :items="managedRoleItems"
                value-key="value"
                label-key="label"
                placeholder="Select role"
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
            :disabled="updateRoleMutation.isPending.value"
            @click="close"
          />
          <UButton
            type="submit"
            form="change-role-form"
            label="Save role"
            :loading="updateRoleMutation.isPending.value"
            :disabled="!roleTarget || roleEditState.role === roleTarget.role"
          />
        </template>
      </UModal>

      <UModal
        :open="deactivateTarget !== null"
        title="Deactivate account?"
        :description="
          deactivateTarget ?
            `Deactivating ${deactivateTarget.name} (${deactivateTarget.email}) revokes all active sessions immediately and prevents future sign-ins.`
          : undefined
        "
        :ui="{ footer: 'justify-end' }"
        @update:open="
          (open) => {
            if (!open) deactivateTarget = null
          }
        "
      >
        <template #footer="{ close }">
          <UButton
            label="Cancel"
            color="neutral"
            variant="outline"
            :disabled="deactivateMutation.isPending.value"
            @click="close"
          />
          <UButton
            label="Deactivate account"
            color="error"
            icon="i-lucide-user-x"
            :loading="deactivateMutation.isPending.value"
            @click="confirmDeactivate"
          />
        </template>
      </UModal>
    </template>
  </UDashboardPanel>
</template>
