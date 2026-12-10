<script setup lang="ts">
  import {
    INVITATION_STATUSES,
    allowedInviteRoles,
    type AppRole,
    type InvitationStatus
  } from '@medcore/shared/constants'
  import {
    createInvitationSchema,
    type CreateInvitationInput
  } from '@medcore/shared/schemas'
  import type {
    CreateInvitationResponse,
    InvitationListItemDto
  } from '@medcore/shared/types'
  import type { FormSubmitEvent, TableColumn } from '@nuxt/ui'
  import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
  import { useAuth } from '~/composables/useAuth'
  import { apiFetch, extractApiError } from '~/utils/api'
  import {
    adminHospitalsQueryOptions,
    invitationsQueryOptions
  } from '~/utils/queries'
  import {
    INVITATION_STATUS_META,
    ROLE_META,
    formatDateTime,
    formatRole
  } from '~/utils/roles'

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['super-admin', 'hospital-admin', 'receptionist'],
    path: '/invitations'
  })

  const route = useRoute()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user, suspense: authSuspense } = useAuth()

  const isSuperAdmin = computed(() => user.value?.role === 'super-admin')
  const invitableRoles = computed<readonly AppRole[]>(() =>
    user.value ? allowedInviteRoles(user.value.role) : []
  )

  const initialHospitalQuery =
    (
      typeof route.query.hospitalId === 'string' &&
      route.query.hospitalId.trim()
    ) ?
      route.query.hospitalId.trim()
    : 'all'

  const search = shallowRef('')
  const statusFilter = shallowRef<'all' | InvitationStatus>('all')
  const hospitalFilter = shallowRef<string>(initialHospitalQuery)
  const inviteModalOpen = shallowRef(false)

  const selectedHospitalIdParam = computed(() =>
    isSuperAdmin.value && hospitalFilter.value !== 'all' ?
      hospitalFilter.value
    : undefined
  )

  const invitationsQuery = useQuery(
    invitationsQueryOptions({
      hospitalId: selectedHospitalIdParam
    })
  )

  const hospitalsQuery = useQuery(adminHospitalsQueryOptions(isSuperAdmin))

  onServerPrefetch(async () => {
    await authSuspense()
    const tasks: Promise<unknown>[] = [invitationsQuery.suspense()]

    if (isSuperAdmin.value) {
      tasks.push(hospitalsQuery.suspense())
    }

    await Promise.all(tasks)
  })

  const verifiedHospitals = computed(() =>
    (hospitalsQuery.data.value?.hospitals ?? []).filter(
      (h) => h.status === 'verified'
    )
  )

  const hospitalFilterItems = computed(() => [
    { label: 'All hospitals', value: 'all' },
    ...(hospitalsQuery.data.value?.hospitals ?? []).map((hospital) => ({
      label: hospital.name,
      value: hospital.id
    }))
  ])

  const verifiedHospitalSelectItems = computed(() =>
    verifiedHospitals.value.map((hospital) => ({
      label: hospital.name,
      value: hospital.id
    }))
  )

  const roleSelectItems = computed(() =>
    invitableRoles.value.map((role) => ({
      label: formatRole(role),
      value: role
    }))
  )

  const statusFilterItems = [
    { label: 'All statuses', value: 'all' },
    ...INVITATION_STATUSES.map((status) => ({
      label: INVITATION_STATUS_META[status].label,
      value: status
    }))
  ]

  const inviteState = reactive<{
    email: string
    role: AppRole | undefined
    hospitalId: string | undefined
  }>({
    email: '',
    role: undefined,
    hospitalId: undefined
  })

  function openInviteModal() {
    inviteState.email = ''
    inviteState.role = invitableRoles.value[0]
    inviteState.hospitalId =
      isSuperAdmin.value ?
        (
          hospitalFilter.value !== 'all' &&
          verifiedHospitals.value.some((h) => h.id === hospitalFilter.value)
        ) ?
          hospitalFilter.value
        : verifiedHospitals.value[0]?.id
      : undefined
    inviteModalOpen.value = true
  }

  const inviteButtonLabel = computed(() => {
    if (user.value?.role === 'super-admin') return 'Invite Hospital Admin'
    if (user.value?.role === 'receptionist') return 'Invite patient'
    return 'Invite staff'
  })

  const columns = computed<TableColumn<InvitationListItemDto>[]>(() => [
    { accessorKey: 'email', header: 'Invitee' },
    { accessorKey: 'role', header: 'Role' },
    ...(isSuperAdmin.value ?
      [{ accessorKey: 'hospitalName', header: 'Hospital' }]
    : []),
    { accessorKey: 'status', header: 'Status' },
    { accessorKey: 'createdAt', header: 'Sent' },
    { accessorKey: 'expiresAt', header: 'Expiration / Accepted' }
  ])

  const invitations = computed(
    () => invitationsQuery.data.value?.invitations ?? []
  )

  const filteredInvitations = computed(() => {
    const query = search.value.trim().toLowerCase()

    return invitations.value.filter((invitation) => {
      if (
        statusFilter.value !== 'all' &&
        invitation.status !== statusFilter.value
      ) {
        return false
      }

      if (!query) {
        return true
      }

      return (
        invitation.email.toLowerCase().includes(query) ||
        invitation.hospitalName.toLowerCase().includes(query) ||
        formatRole(invitation.role).toLowerCase().includes(query)
      )
    })
  })

  const errorMessage = computed(() =>
    invitationsQuery.error.value ?
      extractApiError(
        invitationsQuery.error.value,
        'Could not load invitations'
      ).message
    : null
  )

  const createInvitationMutation = useMutation({
    mutationFn: (payload: CreateInvitationInput) =>
      apiFetch<CreateInvitationResponse>('/api/invitations', {
        method: 'POST',
        body: payload
      }),
    onSuccess: async (data) => {
      inviteModalOpen.value = false
      inviteState.email = ''
      toast.add({
        color: 'success',
        title: 'Invitation sent',
        description: `A single-use ${formatRole(data.invitation.role)} invitation was sent to ${data.invitation.email}.`
      })
      await queryClient.invalidateQueries({ queryKey: ['invitations'] })
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: 'Could not send invitation',
        description: extractApiError(error, 'Failed to send invitation').message
      })
    }
  })

  function onInviteSubmit(event: FormSubmitEvent<CreateInvitationInput>) {
    if (isSuperAdmin.value && !event.data.hospitalId) {
      toast.add({
        color: 'error',
        title: 'Select a hospital',
        description:
          'Choose a verified hospital before sending a Hospital Admin invitation.'
      })
      return
    }

    createInvitationMutation.mutate({
      email: event.data.email,
      role: event.data.role,
      ...(isSuperAdmin.value && event.data.hospitalId ?
        { hospitalId: event.data.hospitalId }
      : {})
    })
  }
</script>

<template>
  <UDashboardPanel id="invitations">
    <template #header>
      <UDashboardNavbar title="Invitations">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            aria-label="Refresh invitations"
            :loading="invitationsQuery.isFetching.value"
            @click="invitationsQuery.refetch()"
          />
          <UButton
            icon="i-lucide-mail-plus"
            :label="inviteButtonLabel"
            :disabled="
              isSuperAdmin &&
              !hospitalsQuery.isPending.value &&
              verifiedHospitals.length === 0
            "
            @click="openInviteModal"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            name="search"
            aria-label="Search invitations"
            icon="i-lucide-search"
            placeholder="Search by email..."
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
              class="w-52"
              aria-label="Filter by hospital"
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
          v-if="
            isSuperAdmin &&
            !hospitalsQuery.isPending.value &&
            verifiedHospitals.length === 0
          "
          color="warning"
          variant="subtle"
          icon="i-lucide-building-2"
          title="Verify a hospital first"
          description="Hospital Admin invitations require at least one verified hospital."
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
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Could not load invitations"
          :description="errorMessage"
        >
          <template #actions>
            <UButton
              label="Try again"
              color="error"
              variant="outline"
              size="xs"
              @click="invitationsQuery.refetch()"
            />
          </template>
        </UAlert>

        <UTable
          v-else
          :data="filteredInvitations"
          :columns="columns"
          :loading="invitationsQuery.isPending.value"
        >
          <template #email-cell="{ row }">
            <span class="font-medium text-highlighted">{{
              row.original.email
            }}</span>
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
              row.original.hospitalName
            }}</span>
          </template>

          <template #status-cell="{ row }">
            <UBadge
              :label="INVITATION_STATUS_META[row.original.status].label"
              :color="INVITATION_STATUS_META[row.original.status].color"
              variant="subtle"
            />
          </template>

          <template #createdAt-cell="{ row }">
            <span class="text-sm text-muted">{{
              formatDateTime(row.original.createdAt)
            }}</span>
          </template>

          <template #expiresAt-cell="{ row }">
            <span class="text-sm text-muted">
              {{
                row.original.acceptedAt ?
                  `Accepted ${formatDateTime(row.original.acceptedAt)}`
                : formatDateTime(row.original.expiresAt)
              }}
            </span>
          </template>

          <template #empty>
            <UEmpty
              icon="i-lucide-mail-plus"
              :title="
                invitations.length === 0 ?
                  'No invitations sent yet'
                : 'No invitations match your filters'
              "
              :description="
                invitations.length === 0 ?
                  'Send a single-use invitation link to onboard new users into your scope.'
                : 'Try clearing your search or filter selections.'
              "
            />
          </template>
        </UTable>
      </div>

      <UModal
        v-model:open="inviteModalOpen"
        :title="inviteButtonLabel"
        description="Sends a single-use onboarding link valid for 24 hours. Re-inviting an email revokes any earlier pending link for that hospital."
        :ui="{ footer: 'justify-end' }"
      >
        <template #body>
          <UForm
            id="send-invitation-form"
            :schema="createInvitationSchema"
            :state="inviteState"
            class="space-y-4"
            @submit="onInviteSubmit"
          >
            <UFormField name="email" label="Email address" required>
              <UInput
                v-model="inviteState.email"
                type="email"
                placeholder="person@hospital.org"
                class="w-full"
              />
            </UFormField>

            <UFormField name="role" label="Role" required>
              <USelect
                v-model="inviteState.role"
                :items="roleSelectItems"
                value-key="value"
                label-key="label"
                :disabled="roleSelectItems.length <= 1"
                placeholder="Select role"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-if="isSuperAdmin"
              name="hospitalId"
              label="Verified hospital"
              required
            >
              <USelect
                v-model="inviteState.hospitalId"
                :items="verifiedHospitalSelectItems"
                value-key="value"
                label-key="label"
                placeholder="Select a verified hospital"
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
            :disabled="createInvitationMutation.isPending.value"
            @click="close"
          />
          <UButton
            type="submit"
            form="send-invitation-form"
            label="Send invitation"
            icon="i-lucide-send"
            :loading="createInvitationMutation.isPending.value"
          />
        </template>
      </UModal>
    </template>
  </UDashboardPanel>
</template>
