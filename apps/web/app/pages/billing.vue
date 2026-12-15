<script setup lang="ts">
  import type { BillingVisitDto } from '@medcore/shared/types';
  import type { TableColumn } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import InvoiceEditorSlideover from '~/components/InvoiceEditorSlideover.vue';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { useApiMutation } from '~/composables/useApiMutation';
  import {
    formatInr,
    invoiceStatusColor,
    invoiceStatusLabel,
    visitStatusColor,
  } from '~/utils/billing';
  import { formatDateTime } from '~/utils/dates';
  import { billingVisitsQueryOptions, insuranceClaimsQueryOptions } from '~/utils/queries';
  import { matchesSearch } from '~/utils/search';

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['receptionist', 'accountant'],
    path: '/billing',
  });

  const { suspense: authSuspense } = useAuth();

  const visitsQuery = useQuery(billingVisitsQueryOptions());

  onServerPrefetch(async () => {
    await authSuspense();
    await visitsQuery.suspense();
  });

  const search = shallowRef('');
  const statusFilter = shallowRef<'all' | 'open' | 'awaiting' | 'paid'>('all');
  const statusFilterItems = [
    { label: 'All visits', value: 'all' },
    { label: 'Needs invoice', value: 'open' },
    { label: 'Awaiting payment', value: 'awaiting' },
    { label: 'Paid', value: 'paid' },
  ];

  const visits = computed(() => visitsQuery.data.value?.visits ?? []);
  const filteredVisits = computed(() =>
    visits.value.filter((visit) => {
      if (!matchesSearch(search.value, visit.patientName, visit.patientMrn, visit.doctorName)) {
        return false;
      }
      if (statusFilter.value === 'awaiting') {
        return visit.invoiceStatus === 'finalized';
      }
      if (statusFilter.value === 'paid') {
        return visit.invoiceStatus === 'paid';
      }
      if (statusFilter.value === 'open') {
        return !visit.invoiceStatus || visit.invoiceStatus === 'draft';
      }
      return true;
    }),
  );

  const columns: TableColumn<BillingVisitDto>[] = [
    { accessorKey: 'appointmentStartsAt', header: 'Visit' },
    { accessorKey: 'patientName', header: 'Patient' },
    { accessorKey: 'doctorName', header: 'Doctor' },
    { accessorKey: 'appointmentStatus', header: 'Visit status' },
    { accessorKey: 'invoiceStatus', header: 'Invoice' },
    { id: 'actions' },
  ];

  const errorMessage = computed(() =>
    visitsQuery.error.value
      ? extractApiError(visitsQuery.error.value, 'Could not load billing visits').message
      : null,
  );

  const selectedVisit = shallowRef<BillingVisitDto | null>(null);

  function openEditor(visit: BillingVisitDto) {
    selectedVisit.value = visit;
  }

  function closeEditor() {
    selectedVisit.value = null;
  }

  function onVisitUpdated(visit: BillingVisitDto) {
    if (selectedVisit.value?.appointmentId === visit.appointmentId) {
      selectedVisit.value = visit;
    }
  }

  const { user } = useAuth();
  const isAccountant = computed(() => user.value?.role === 'accountant');
  const claimsQuery = useQuery(
    insuranceClaimsQueryOptions({ enabled: computed(() => isAccountant.value) }),
  );
  const claims = computed(() => claimsQuery.data.value?.claims ?? []);

  const toast = useToast();
  const decideMutation = useApiMutation({
    mutationFn: (variables: {
      id: string;
      status: 'approved' | 'rejected';
      approvedAmountMinor?: number | null;
    }) =>
      apiFetch(`/api/claims/${encodeURIComponent(variables.id)}`, {
        method: 'PATCH',
        body: variables,
      }),
    error: { title: 'Could not decide claim', fallback: 'Claim decision failed' },
    invalidate: ['claims'],
    onSuccess: () => toast.add({ color: 'success', title: 'Claim updated' }),
  });

  function claimStatusColor(status: string) {
    if (status === 'approved') return 'success' as const;
    if (status === 'rejected') return 'error' as const;
    return 'warning' as const;
  }
</script>

<template>
  <UDashboardPanel id="billing">
    <template #header>
      <UDashboardNavbar title="Billing">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UBadge label="INR" icon="i-lucide-indian-rupee" color="neutral" variant="subtle" />
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            aria-label="Refresh visits"
            :loading="visitsQuery.isFetching.value"
            @click="visitsQuery.refetch()"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            name="search"
            aria-label="Search visits"
            icon="i-lucide-search"
            placeholder="Search by patient, MRN, or doctor..."
            class="w-full sm:w-72"
          />
        </template>

        <template #right>
          <USelect
            v-model="statusFilter"
            :items="statusFilterItems"
            value-key="value"
            label-key="label"
            class="w-40"
            aria-label="Filter by invoice status"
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
          title="Could not load billing visits"
          :description="errorMessage"
        >
          <template #actions>
            <UButton
              label="Try again"
              color="error"
              variant="outline"
              size="xs"
              @click="visitsQuery.refetch()"
            />
          </template>
        </UAlert>

        <UTable
          v-else
          :data="filteredVisits"
          :columns="columns"
          :loading="visitsQuery.isPending.value"
          empty="No in-progress or completed visits yet."
        >
          <template #appointmentStartsAt-cell="{ row }">
            <span class="text-sm text-default">
              {{ formatDateTime(row.original.appointmentStartsAt) }}
            </span>
          </template>

          <template #patientName-cell="{ row }">
            <div>
              <p class="font-medium text-highlighted">{{ row.original.patientName }}</p>
              <p class="text-xs text-muted">{{ row.original.patientMrn }}</p>
            </div>
          </template>

          <template #doctorName-cell="{ row }">
            <span class="text-sm text-default">{{ row.original.doctorName }}</span>
          </template>

          <template #appointmentStatus-cell="{ row }">
            <UBadge
              :label="row.original.appointmentStatus.replaceAll('_', ' ')"
              :color="visitStatusColor(row.original.appointmentStatus)"
              variant="subtle"
              class="capitalize"
            />
          </template>

          <template #invoiceStatus-cell="{ row }">
            <div v-if="row.original.invoiceId" class="flex flex-wrap items-center gap-2">
              <UBadge
                :label="
                  invoiceStatusLabel(row.original.invoiceStatus ?? 'draft', row.original.totalMinor)
                "
                :color="invoiceStatusColor(row.original.invoiceStatus ?? 'draft')"
                variant="subtle"
                class="capitalize"
              />
              <span class="text-sm text-default tabular-nums">
                {{ formatInr(row.original.totalMinor ?? 0) }}
              </span>
            </div>
            <span v-else class="text-sm text-muted">Not started</span>
          </template>

          <template #actions-header>
            <span class="sr-only">Actions</span>
          </template>

          <template #actions-cell="{ row }">
            <div class="flex justify-end">
              <UButton
                :label="row.original.invoiceId ? 'Open invoice' : 'Bill visit'"
                icon="i-lucide-receipt-text"
                color="neutral"
                variant="outline"
                size="xs"
                @click="openEditor(row.original)"
              />
            </div>
          </template>
        </UTable>

        <UCard v-if="isAccountant">
          <template #header>
            <h2 class="font-semibold">Insurance claims</h2>
          </template>
          <p v-if="claimsQuery.isPending.value" class="text-muted">Loading claims…</p>
          <p v-else-if="!claims.length" class="text-muted">No insurance claims filed yet.</p>
          <ul v-else class="divide-y divide-default">
            <li v-for="claim in claims" :key="claim.id" class="space-y-1 py-3 first:pt-0 last:pb-0">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="font-medium">
                  {{ claim.insurerName }}
                  <span class="text-sm font-normal text-muted">
                    · {{ claim.patientName }} · claimed {{ formatInr(claim.claimedAmountMinor) }} of
                    {{ formatInr(claim.invoiceTotalMinor) }}
                  </span>
                </p>
                <UBadge
                  :label="claim.status"
                  :color="claimStatusColor(claim.status)"
                  variant="subtle"
                  class="capitalize"
                />
              </div>
              <p class="text-sm text-muted">
                Policy {{ claim.policyNumber }}
                <span v-if="claim.claimReference">· Ref {{ claim.claimReference }}</span>
                <span v-if="claim.approvedAmountMinor !== null">
                  · Approved {{ formatInr(claim.approvedAmountMinor) }}
                </span>
              </p>
              <div v-if="claim.status === 'submitted'" class="flex gap-2">
                <UButton
                  size="xs"
                  color="success"
                  variant="soft"
                  icon="i-lucide-badge-check"
                  label="Approve full amount"
                  :loading="decideMutation.isPending.value"
                  @click="
                    decideMutation.mutate({
                      id: claim.id,
                      status: 'approved',
                      approvedAmountMinor: claim.claimedAmountMinor,
                    })
                  "
                />
                <UButton
                  size="xs"
                  color="error"
                  variant="soft"
                  icon="i-lucide-x"
                  label="Reject"
                  :loading="decideMutation.isPending.value"
                  @click="decideMutation.mutate({ id: claim.id, status: 'rejected' })"
                />
              </div>
            </li>
          </ul>
        </UCard>
      </div>

      <InvoiceEditorSlideover
        :visit="selectedVisit"
        @close="closeEditor"
        @updated="onVisitUpdated"
      />
    </template>
  </UDashboardPanel>
</template>
