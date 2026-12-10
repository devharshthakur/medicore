<script setup lang="ts">
  import {
    HOSPITAL_STATUSES,
    type HospitalStatus
  } from '@medcore/shared/constants'
  import {
    createHospitalSchema,
    type CreateHospitalInput
  } from '@medcore/shared/schemas'
  import type {
    AdminHospitalDto,
    HospitalResponse
  } from '@medcore/shared/types'
  import type { FormSubmitEvent, TableColumn } from '@nuxt/ui'
  import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
  import { apiFetch, extractApiError } from '~/utils/api'
  import { adminHospitalsQueryOptions } from '~/utils/queries'
  import { HOSPITAL_STATUS_META, formatDateTime } from '~/utils/roles'

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['super-admin'],
    path: '/admin/hospitals'
  })

  const toast = useToast()
  const queryClient = useQueryClient()

  const hospitalsQuery = useQuery(adminHospitalsQueryOptions())

  onServerPrefetch(async () => {
    await hospitalsQuery.suspense()
  })

  const search = shallowRef('')
  const statusFilter = shallowRef<'all' | HospitalStatus>('all')
  const createModalOpen = shallowRef(false)
  const hospitalToVerify = shallowRef<AdminHospitalDto | null>(null)

  const createState = reactive<{ name: string; slug: string }>({
    name: '',
    slug: ''
  })

  const statusFilterItems = [
    { label: 'All statuses', value: 'all' },
    ...HOSPITAL_STATUSES.map((status) => ({
      label: HOSPITAL_STATUS_META[status].label,
      value: status
    }))
  ]

  const columns: TableColumn<AdminHospitalDto>[] = [
    { accessorKey: 'name', header: 'Hospital' },
    { accessorKey: 'status', header: 'Status' },
    { accessorKey: 'verifiedAt', header: 'Verified' },
    { accessorKey: 'createdAt', header: 'Created' },
    { id: 'actions' }
  ]

  const hospitals = computed(() => hospitalsQuery.data.value?.hospitals ?? [])

  const filteredHospitals = computed(() => {
    const query = search.value.trim().toLowerCase()

    return hospitals.value.filter((hospital) => {
      if (
        statusFilter.value !== 'all' &&
        hospital.status !== statusFilter.value
      ) {
        return false
      }

      if (!query) {
        return true
      }

      return (
        hospital.name.toLowerCase().includes(query) ||
        hospital.slug.toLowerCase().includes(query)
      )
    })
  })

  const errorMessage = computed(() =>
    hospitalsQuery.error.value ?
      extractApiError(hospitalsQuery.error.value, 'Could not load hospitals')
        .message
    : null
  )

  const createMutation = useMutation({
    mutationFn: (payload: CreateHospitalInput) =>
      apiFetch<HospitalResponse>('/api/hospitals', {
        method: 'POST',
        body: payload
      }),
    onSuccess: async (data) => {
      createModalOpen.value = false
      createState.name = ''
      createState.slug = ''
      toast.add({
        color: 'success',
        title: 'Hospital created',
        description: `${data.hospital.name} is pending verification.`
      })
      await queryClient.invalidateQueries({ queryKey: ['admin', 'hospitals'] })
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: 'Could not create hospital',
        description: extractApiError(error, 'Failed to create hospital').message
      })
    }
  })

  const verifyMutation = useMutation({
    mutationFn: (hospitalId: string) =>
      apiFetch<HospitalResponse>(
        `/api/hospitals/${encodeURIComponent(hospitalId)}/verify`,
        {
          method: 'POST'
        }
      ),
    onSuccess: async (data) => {
      hospitalToVerify.value = null
      toast.add({
        color: 'success',
        title: 'Hospital verified',
        description: `${data.hospital.name} is now verified and ready for onboarding.`
      })
      await queryClient.invalidateQueries({ queryKey: ['admin', 'hospitals'] })
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: 'Verification failed',
        description: extractApiError(error, 'Could not verify hospital').message
      })
    }
  })

  function normalizeCreateInput() {
    return {
      name: createState.name,
      slug: createState.slug.trim() ? createState.slug.trim() : undefined
    }
  }

  const formState = computed(() => normalizeCreateInput())

  function onCreateSubmit(event: FormSubmitEvent<CreateHospitalInput>) {
    createMutation.mutate({
      name: event.data.name,
      ...(event.data.slug ? { slug: event.data.slug } : {})
    })
  }

  function confirmVerify() {
    if (!hospitalToVerify.value) {
      return
    }

    verifyMutation.mutate(hospitalToVerify.value.id)
  }
</script>

<template>
  <UDashboardPanel id="admin-hospitals">
    <template #header>
      <UDashboardNavbar title="Hospitals">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            aria-label="Refresh hospitals"
            :loading="hospitalsQuery.isFetching.value"
            @click="hospitalsQuery.refetch()"
          />
          <UButton
            icon="i-lucide-plus"
            label="New hospital"
            @click="createModalOpen = true"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            name="search"
            aria-label="Search hospitals"
            icon="i-lucide-search"
            placeholder="Search by name or slug..."
            class="w-full sm:w-64"
          />
        </template>

        <template #right>
          <USelect
            v-model="statusFilter"
            :items="statusFilterItems"
            value-key="value"
            label-key="label"
            class="w-48"
            aria-label="Filter by status"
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
          title="Could not load hospitals"
          :description="errorMessage"
        >
          <template #actions>
            <UButton
              label="Try again"
              color="error"
              variant="outline"
              size="xs"
              @click="hospitalsQuery.refetch()"
            />
          </template>
        </UAlert>

        <UTable
          v-else
          :data="filteredHospitals"
          :columns="columns"
          :loading="hospitalsQuery.isPending.value"
        >
          <template #name-cell="{ row }">
            <div>
              <p class="font-medium text-highlighted">
                {{ row.original.name }}
              </p>
              <p class="text-xs text-muted">{{ row.original.slug }}</p>
            </div>
          </template>

          <template #status-cell="{ row }">
            <UBadge
              :label="HOSPITAL_STATUS_META[row.original.status].label"
              :color="HOSPITAL_STATUS_META[row.original.status].color"
              variant="subtle"
            />
          </template>

          <template #verifiedAt-cell="{ row }">
            <span class="text-sm text-muted">{{
              formatDateTime(row.original.verifiedAt)
            }}</span>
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
                v-if="row.original.status === 'pending'"
                label="Verify"
                icon="i-lucide-badge-check"
                color="primary"
                variant="soft"
                size="xs"
                @click="hospitalToVerify = row.original"
              />
              <UButton
                v-else-if="row.original.status === 'verified'"
                label="Invite admin"
                icon="i-lucide-mail-plus"
                color="neutral"
                variant="outline"
                size="xs"
                :to="{
                  path: '/invitations',
                  query: { hospitalId: row.original.id }
                }"
              />
            </div>
          </template>

          <template #empty>
            <UEmpty
              icon="i-lucide-building-2"
              :title="
                hospitals.length === 0 ?
                  'No hospitals registered yet'
                : 'No hospitals match your filters'
              "
              :description="
                hospitals.length === 0 ?
                  'Create the first hospital tenant and verify it to begin onboarding Hospital Admins.'
                : 'Try clearing your search or status filter.'
              "
            />
          </template>
        </UTable>
      </div>

      <UModal
        v-model:open="createModalOpen"
        title="Create hospital"
        description="New hospitals start in pending status until verified."
        :ui="{ footer: 'justify-end' }"
      >
        <template #body>
          <UForm
            id="create-hospital-form"
            :schema="createHospitalSchema"
            :state="formState"
            class="space-y-4"
            @submit="onCreateSubmit"
          >
            <UFormField name="name" label="Hospital name" required>
              <UInput
                v-model="createState.name"
                placeholder="e.g. City General Hospital"
                class="w-full"
              />
            </UFormField>

            <UFormField
              name="slug"
              label="Slug"
              hint="Optional"
              description="Lowercase letters, numbers, and single hyphens. Leave blank to auto-generate."
            >
              <UInput
                v-model="createState.slug"
                placeholder="e.g. city-general-hospital"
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
            :disabled="createMutation.isPending.value"
            @click="close"
          />
          <UButton
            type="submit"
            form="create-hospital-form"
            label="Create hospital"
            :loading="createMutation.isPending.value"
          />
        </template>
      </UModal>

      <UModal
        :open="hospitalToVerify !== null"
        title="Verify hospital?"
        :description="
          hospitalToVerify ?
            `Verifying ${hospitalToVerify.name} enables Hospital Admin invitations and lists it for patient self-registration.`
          : undefined
        "
        :ui="{ footer: 'justify-end' }"
        @update:open="
          (open) => {
            if (!open) hospitalToVerify = null
          }
        "
      >
        <template #footer="{ close }">
          <UButton
            label="Cancel"
            color="neutral"
            variant="outline"
            :disabled="verifyMutation.isPending.value"
            @click="close"
          />
          <UButton
            label="Verify hospital"
            icon="i-lucide-badge-check"
            :loading="verifyMutation.isPending.value"
            @click="confirmVerify"
          />
        </template>
      </UModal>
    </template>
  </UDashboardPanel>
</template>
