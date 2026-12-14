<script setup lang="ts">
  import type { LabOrderDto, LabTestDto } from '@medcore/shared/types';
  import type { TableColumn } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatInr } from '~/utils/billing';
  import { formatDateTime } from '~/utils/dates';
  import { labOrdersQueryOptions, labTestsQueryOptions } from '~/utils/queries';
  import { matchesSearch } from '~/utils/search';

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['lab-technician', 'hospital-admin', 'doctor'],
    path: '/lab',
  });

  const { suspense: authSuspense, user } = useAuth();
  const toast = useToast();
  const isLab = computed(() => user.value?.role === 'lab-technician');
  const isAdmin = computed(() => user.value?.role === 'hospital-admin');

  const search = shallowRef('');
  const testsQuery = useQuery(labTestsQueryOptions());
  const ordersQuery = useQuery(labOrdersQueryOptions());

  onServerPrefetch(async () => {
    await authSuspense();
    await Promise.all([testsQuery.suspense(), ordersQuery.suspense()]);
  });

  const tests = computed(() => testsQuery.data.value?.tests ?? []);
  const orders = computed(() =>
    (ordersQuery.data.value?.orders ?? []).filter((order) =>
      matchesSearch(search.value, order.patientName, order.patientMrn, order.doctorName),
    ),
  );
  const pendingApproval = computed(
    () => orders.value.filter((order) => order.status === 'result_submitted').length,
  );

  const testColumns: TableColumn<LabTestDto>[] = [
    { accessorKey: 'name', header: 'Test' },
    { accessorKey: 'code', header: 'Code' },
    { accessorKey: 'unit', header: 'Unit' },
    { id: 'ranges', header: 'Reference ranges' },
    { accessorKey: 'priceMinor', header: 'Price' },
  ];

  const ordersError = computed(() =>
    ordersQuery.error.value
      ? extractApiError(ordersQuery.error.value, 'Could not load lab orders').message
      : null,
  );

  function formatRange(min: number | null, max: number | null) {
    if (min !== null && max !== null) return `${min}–${max}`;
    if (max !== null) return `≤${max}`;
    if (min !== null) return `≥${min}`;
    return '—';
  }

  function rangeLabel(test: LabTestDto) {
    const male =
      test.referenceMinMale !== null || test.referenceMaxMale !== null
        ? `M ${formatRange(test.referenceMinMale, test.referenceMaxMale)}`
        : null;
    const female =
      test.referenceMinFemale !== null || test.referenceMaxFemale !== null
        ? `F ${formatRange(test.referenceMinFemale, test.referenceMaxFemale)}`
        : null;
    return [male, female].filter(Boolean).join(' · ') || '—';
  }

  const testOpen = ref(false);
  const testForm = reactive({
    name: '',
    code: '',
    unit: '',
    referenceMinMale: '',
    referenceMaxMale: '',
    referenceMinFemale: '',
    referenceMaxFemale: '',
    priceMinor: '',
  });

  function optionalNumber(value: string | number | null | undefined) {
    // Number inputs emit numbers, not strings.
    const trimmed = String(value ?? '').trim();
    return trimmed === '' ? null : Number(trimmed);
  }

  const createTestMutation = useApiMutation({
    mutationFn: () =>
      apiFetch('/api/lab-tests', {
        method: 'POST',
        body: {
          name: testForm.name.trim(),
          code: testForm.code.trim(),
          unit: testForm.unit.trim(),
          referenceMinMale: optionalNumber(testForm.referenceMinMale),
          referenceMaxMale: optionalNumber(testForm.referenceMaxMale),
          referenceMinFemale: optionalNumber(testForm.referenceMinFemale),
          referenceMaxFemale: optionalNumber(testForm.referenceMaxFemale),
          priceMinor: Number(testForm.priceMinor) || 0,
        },
      }),
    error: { title: 'Could not add lab test', fallback: 'Failed to add lab test' },
    invalidate: ['lab-tests'],
    onSuccess: () => {
      testOpen.value = false;
      toast.add({ color: 'success', title: 'Lab test added' });
    },
  });

  const receiveMutation = useApiMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/lab-orders/${encodeURIComponent(id)}/receive`, { method: 'POST' }),
    error: { title: 'Could not receive order', fallback: 'Receive failed' },
    invalidate: ['lab-orders'],
    onSuccess: () => toast.add({ color: 'success', title: 'Sample received' }),
  });

  const expandedOrderId = shallowRef<string | null>(null);
  const resultDrafts = reactive<Record<string, string>>({});
  const resultNotes = reactive<Record<string, string>>({});
  const reportFiles = reactive<Record<string, File | null>>({});

  function toggleResultEntry(order: LabOrderDto) {
    expandedOrderId.value = expandedOrderId.value === order.id ? null : order.id;
    if (expandedOrderId.value === order.id) {
      for (const item of order.items) {
        resultDrafts[item.id] = item.resultValue?.toString() ?? '';
        resultNotes[item.id] = item.resultNote ?? '';
      }
    }
  }

  const submitResultMutation = useApiMutation({
    mutationFn: (order: LabOrderDto) =>
      apiFetch(`/api/lab-orders/${encodeURIComponent(order.id)}/result`, {
        method: 'POST',
        body: {
          items: order.items.map((item) => ({
            itemId: item.id,
            value: optionalNumber(resultDrafts[item.id]),
            note: resultNotes[item.id]?.trim() || null,
          })),
        },
      }),
    error: { title: 'Could not submit result', fallback: 'Result submission failed' },
    invalidate: ['lab-orders'],
    onSuccess: () => {
      expandedOrderId.value = null;
      toast.add({ color: 'success', title: 'Result submitted for approval' });
    },
  });

  const uploadReportMutation = useApiMutation({
    mutationFn: (orderId: string) => {
      const form = new FormData();
      form.set('file', reportFiles[orderId] as File);
      return apiFetch(`/api/lab-orders/${encodeURIComponent(orderId)}/report`, {
        method: 'POST',
        body: form,
      });
    },
    error: { title: 'Could not upload report', fallback: 'Report upload failed' },
    invalidate: ['lab-orders'],
    onSuccess: () => toast.add({ color: 'success', title: 'Report attached' }),
  });

  const approveMutation = useApiMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/lab-orders/${encodeURIComponent(id)}/approve`, { method: 'POST' }),
    error: { title: 'Could not approve result', fallback: 'Approval failed' },
    invalidate: ['lab-orders'],
    onSuccess: () => toast.add({ color: 'success', title: 'Result approved' }),
  });

  const rejectNotes = reactive<Record<string, string>>({});
  const rejectMutation = useApiMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/lab-orders/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
        body: { note: rejectNotes[id]?.trim() || 'Result rejected' },
      }),
    error: { title: 'Could not reject result', fallback: 'Rejection failed' },
    invalidate: ['lab-orders'],
    onSuccess: () => toast.add({ color: 'success', title: 'Result rejected' }),
  });

  function statusColor(status: LabOrderDto['status']) {
    if (status === 'approved') return 'success' as const;
    if (status === 'rejected') return 'error' as const;
    if (status === 'result_submitted') return 'info' as const;
    return 'neutral' as const;
  }
</script>

<template>
  <UDashboardPanel id="lab">
    <template #header>
      <UDashboardNavbar title="Laboratory">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UBadge
            v-if="pendingApproval"
            color="info"
            variant="subtle"
            :label="`${pendingApproval} awaiting approval`"
          />
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            aria-label="Refresh lab data"
            :loading="ordersQuery.isFetching.value"
            @click="ordersQuery.refetch()"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            name="search"
            aria-label="Search lab orders"
            icon="i-lucide-search"
            placeholder="Search patients or doctors…"
            class="w-full sm:w-72"
          />
        </template>
        <template #right>
          <UButton
            v-if="isLab || isAdmin"
            label="New test"
            icon="i-lucide-plus"
            @click="testOpen = true"
          />
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <div class="space-y-6">
        <UAlert
          v-if="ordersError"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          :title="ordersError"
        />

        <UCard>
          <template #header>
            <h2 class="font-semibold">Orders</h2>
          </template>
          <p v-if="ordersQuery.isPending.value" class="text-muted">Loading lab orders…</p>
          <p v-else-if="!orders.length" class="text-muted">No lab orders yet.</p>
          <ul v-else class="divide-y divide-default">
            <li v-for="order in orders" :key="order.id" class="space-y-2 py-4 first:pt-0 last:pb-0">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="font-medium">
                  {{ order.patientName }}
                  <span class="text-muted">({{ order.patientMrn }}) · {{ order.doctorName }}</span>
                </p>
                <div class="flex items-center gap-2">
                  <span class="text-xs text-muted">{{ formatDateTime(order.createdAt) }}</span>
                  <UBadge
                    :label="order.status.replaceAll('_', ' ')"
                    :color="statusColor(order.status)"
                    variant="subtle"
                    class="capitalize"
                  />
                </div>
              </div>
              <ul class="text-sm text-muted">
                <li v-for="item in order.items" :key="item.id">
                  {{ item.testName }}:
                  <span v-if="item.resultValue !== null"
                    >{{ item.resultValue }} {{ item.unit }}</span
                  >
                  <span v-else>pending</span>
                </li>
              </ul>
              <p v-if="order.rejectionNote" class="text-sm text-error">
                Rejected: {{ order.rejectionNote }}
              </p>

              <div class="flex flex-wrap gap-2">
                <UButton
                  v-if="order.status === 'ordered' && (isLab || isAdmin)"
                  size="sm"
                  icon="i-lucide-test-tube"
                  label="Receive sample"
                  :loading="receiveMutation.isPending.value"
                  @click="receiveMutation.mutate(order.id)"
                />
                <UButton
                  v-if="isLab && ['sample_collected', 'in_progress'].includes(order.status)"
                  size="sm"
                  variant="soft"
                  icon="i-lucide-pen-line"
                  label="Enter result"
                  @click="toggleResultEntry(order)"
                />
                <UButton
                  v-if="order.hasReport"
                  size="sm"
                  variant="ghost"
                  icon="i-lucide-file-down"
                  label="Report file"
                  :to="`/api/lab-orders/${encodeURIComponent(order.id)}/report`"
                  target="_blank"
                  external
                />
              </div>

              <div
                v-if="expandedOrderId === order.id"
                class="space-y-2 rounded-md border border-default p-3"
              >
                <div
                  v-for="item in order.items"
                  :key="item.id"
                  class="grid grid-cols-2 items-end gap-3 sm:grid-cols-3"
                >
                  <UFormField :label="`${item.testName} (${item.unit})`">
                    <UInput
                      v-model="resultDrafts[item.id]"
                      type="number"
                      step="any"
                      class="w-full"
                      placeholder="Result"
                    />
                  </UFormField>
                  <UFormField label="Note">
                    <UInput
                      v-model="resultNotes[item.id]"
                      class="w-full"
                      placeholder="Optional note"
                    />
                  </UFormField>
                  <p class="pb-2 text-xs text-muted">
                    Ref {{ formatRange(item.referenceMin, item.referenceMax) }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    class="text-sm"
                    @change="
                      (event) =>
                        (reportFiles[order.id] =
                          (event.target as HTMLInputElement).files?.[0] ?? null)
                    "
                  />
                  <UButton
                    size="sm"
                    variant="soft"
                    icon="i-lucide-upload"
                    label="Attach report"
                    :disabled="!reportFiles[order.id]"
                    :loading="uploadReportMutation.isPending.value"
                    @click="uploadReportMutation.mutate(order.id)"
                  />
                  <UButton
                    size="sm"
                    label="Submit result"
                    icon="i-lucide-check"
                    :loading="submitResultMutation.isPending.value"
                    @click="submitResultMutation.mutate(order)"
                  />
                </div>
              </div>

              <div
                v-if="order.status === 'result_submitted' && (isLab || isAdmin)"
                class="flex flex-wrap items-center gap-2"
              >
                <UButton
                  size="sm"
                  color="success"
                  icon="i-lucide-badge-check"
                  label="Approve"
                  :loading="approveMutation.isPending.value"
                  @click="approveMutation.mutate(order.id)"
                />
                <UInput
                  v-model="rejectNotes[order.id]"
                  placeholder="Rejection reason"
                  class="w-56"
                />
                <UButton
                  size="sm"
                  color="error"
                  variant="soft"
                  icon="i-lucide-x"
                  label="Reject"
                  :loading="rejectMutation.isPending.value"
                  @click="rejectMutation.mutate(order.id)"
                />
              </div>
            </li>
          </ul>
        </UCard>

        <UCard v-if="isLab || isAdmin" :ui="{ body: 'p-0 sm:p-0' }">
          <template #header>
            <h2 class="px-4 font-semibold">Test catalogue</h2>
          </template>
          <UTable :data="tests" :columns="testColumns" class="w-full">
            <template #ranges-cell="{ row }">
              {{ rangeLabel(row.original) }}
            </template>
            <template #priceMinor-cell="{ row }">
              {{ formatInr(row.original.priceMinor) }}
            </template>
          </UTable>
        </UCard>
      </div>

      <USlideover
        v-model:open="testOpen"
        title="New lab test"
        description="Reference ranges flag out-of-range results."
      >
        <template #body>
          <form class="space-y-3" @submit.prevent="createTestMutation.mutate(undefined)">
            <UFormField label="Name" required>
              <UInput v-model="testForm.name" class="w-full" required />
            </UFormField>
            <div class="grid grid-cols-2 gap-3">
              <UFormField label="Code" required>
                <UInput v-model="testForm.code" class="w-full" required />
              </UFormField>
              <UFormField label="Unit" required>
                <UInput v-model="testForm.unit" class="w-full" placeholder="g/dL" required />
              </UFormField>
              <UFormField label="Male min">
                <UInput
                  v-model="testForm.referenceMinMale"
                  type="number"
                  step="any"
                  class="w-full"
                />
              </UFormField>
              <UFormField label="Male max">
                <UInput
                  v-model="testForm.referenceMaxMale"
                  type="number"
                  step="any"
                  class="w-full"
                />
              </UFormField>
              <UFormField label="Female min">
                <UInput
                  v-model="testForm.referenceMinFemale"
                  type="number"
                  step="any"
                  class="w-full"
                />
              </UFormField>
              <UFormField label="Female max">
                <UInput
                  v-model="testForm.referenceMaxFemale"
                  type="number"
                  step="any"
                  class="w-full"
                />
              </UFormField>
              <UFormField label="Price (paise)">
                <UInput v-model="testForm.priceMinor" type="number" min="0" class="w-full" />
              </UFormField>
            </div>
            <div class="flex justify-end gap-2">
              <UButton
                type="button"
                color="neutral"
                variant="ghost"
                label="Cancel"
                @click="testOpen = false"
              />
              <UButton
                type="submit"
                label="Add test"
                :loading="createTestMutation.isPending.value"
              />
            </div>
          </form>
        </template>
      </USlideover>
    </template>
  </UDashboardPanel>
</template>
