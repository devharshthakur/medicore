<script setup lang="ts">
  import type { AppointmentStatus } from '@medcore/shared/constants';
  import type { InvoiceItemInput } from '@medcore/shared/schemas';
  import type { BillingVisitDto, InvoiceDto, InvoiceResponse } from '@medcore/shared/types';
  import type { TableColumn } from '@nuxt/ui';
  import { useQuery, useQueryClient } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { useConfirmDialog } from '~/composables/useConfirmDialog';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatInr, minorToRupees, rupeesToMinor } from '~/utils/billing';
  import { matchesSearch } from '~/utils/clinical';
  import { billingVisitsQueryOptions, invoiceQueryOptions } from '~/utils/queries';
  import { formatDateTime } from '~/utils/roles';

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['receptionist', 'accountant'],
    path: '/billing',
  });

  const toast = useToast();
  const queryClient = useQueryClient();
  const { suspense: authSuspense } = useAuth();
  const { confirm } = useConfirmDialog();

  const visitsQuery = useQuery(billingVisitsQueryOptions());

  onServerPrefetch(async () => {
    await authSuspense();
    await visitsQuery.suspense();
  });

  const search = shallowRef('');
  const statusFilter = shallowRef<'all' | 'open' | 'finalized'>('all');
  const statusFilterItems = [
    { label: 'All visits', value: 'all' },
    { label: 'Needs invoice', value: 'open' },
    { label: 'Finalized', value: 'finalized' },
  ];

  const visits = computed(() => visitsQuery.data.value?.visits ?? []);
  const filteredVisits = computed(() =>
    visits.value.filter((visit) => {
      if (!matchesSearch(search.value, visit.patientName, visit.patientMrn, visit.doctorName)) {
        return false;
      }
      if (statusFilter.value === 'finalized') {
        return visit.invoiceStatus === 'finalized';
      }
      if (statusFilter.value === 'open') {
        return visit.invoiceStatus !== 'finalized';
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

  function visitStatusColor(
    status: AppointmentStatus,
  ): 'success' | 'info' | 'warning' | 'error' | 'neutral' {
    if (status === 'completed') {
      return 'success';
    }
    if (status === 'in_progress') {
      return 'info';
    }
    if (status === 'cancelled') {
      return 'error';
    }
    if (status === 'no_show') {
      return 'warning';
    }
    return 'neutral';
  }

  const editorOpen = shallowRef(false);
  const selectedVisit = shallowRef<BillingVisitDto | null>(null);
  const selectedInvoiceId = computed(() => selectedVisit.value?.invoiceId ?? undefined);
  const invoiceQuery = useQuery(
    invoiceQueryOptions(
      selectedInvoiceId,
      computed(() => editorOpen.value && Boolean(selectedInvoiceId.value)),
    ),
  );
  const invoice = computed<InvoiceDto | null>(() => invoiceQuery.data.value?.invoice ?? null);
  const canEdit = computed(
    () =>
      invoice.value?.status === 'draft' &&
      ['in_progress', 'completed'].includes(invoice.value.appointmentStatus),
  );
  const isCompleted = computed(() => invoice.value?.appointmentStatus === 'completed');

  interface DraftRow {
    key: string;
    description: string;
    quantity: number;
    unitPriceRupees: number;
  }

  const draftRows = ref<DraftRow[]>([]);

  watch(
    invoice,
    (value) => {
      draftRows.value = (value?.items ?? []).map((item) => ({
        key: item.id,
        description: item.description,
        quantity: item.quantity,
        unitPriceRupees: minorToRupees(item.unitPriceMinor),
      }));
    },
    { immediate: true },
  );

  const payloadItems = computed<InvoiceItemInput[]>(() =>
    draftRows.value.map((row) => ({
      description: row.description.trim(),
      quantity: row.quantity,
      unitPriceMinor: rupeesToMinor(row.unitPriceRupees),
    })),
  );
  const draftTotalMinor = computed(() =>
    payloadItems.value.reduce((sum, item) => sum + item.quantity * item.unitPriceMinor, 0),
  );
  const draftValid = computed(
    () =>
      payloadItems.value.length > 0 &&
      payloadItems.value.every(
        (item) => item.description.length > 0 && item.quantity >= 1 && item.unitPriceMinor >= 0,
      ),
  );
  const dirty = computed(() => {
    if (!invoice.value) {
      return false;
    }
    const saved = invoice.value.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
    }));
    return JSON.stringify(saved) !== JSON.stringify(payloadItems.value);
  });

  function openEditor(visit: BillingVisitDto) {
    selectedVisit.value = visit;
    editorOpen.value = true;
  }

  function addRow() {
    draftRows.value = [
      ...draftRows.value,
      {
        key: crypto.randomUUID(),
        description: '',
        quantity: 1,
        unitPriceRupees: 0,
      },
    ];
  }

  function removeRow(key: string) {
    draftRows.value = draftRows.value.filter((row) => row.key !== key);
  }

  const createMutation = useApiMutation({
    mutationFn: (visit: BillingVisitDto) =>
      apiFetch<InvoiceResponse>('/api/invoices', {
        method: 'POST',
        body: { appointmentId: visit.appointmentId },
      }),
    error: { title: 'Could not start invoice', fallback: 'Failed to create invoice' },
    invalidate: ['billing'],
    onSuccess: async (data) => {
      if (selectedVisit.value?.appointmentId === data.invoice.appointmentId) {
        selectedVisit.value = {
          ...selectedVisit.value,
          invoiceId: data.invoice.id,
          invoiceStatus: data.invoice.status,
          totalMinor: data.invoice.totalMinor,
        };
      }
      await queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.add({
        color: 'success',
        title: 'Draft invoice created',
        description: 'Add consultation charges, then save the draft.',
      });
    },
  });

  const saveMutation = useApiMutation({
    mutationFn: (variables: { invoiceId: string; items: InvoiceItemInput[] }) =>
      apiFetch<InvoiceResponse>(`/api/invoices/${encodeURIComponent(variables.invoiceId)}`, {
        method: 'PUT',
        body: { items: variables.items },
      }),
    error: { title: 'Could not save invoice', fallback: 'Failed to save invoice' },
    invalidate: ['invoices'],
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['billing'] });
      toast.add({
        color: 'success',
        title: 'Draft saved',
        description: 'The invoice total matches its charges.',
      });
    },
  });

  const finalizeMutation = useApiMutation({
    mutationFn: (invoiceId: string) =>
      apiFetch<InvoiceResponse>(`/api/invoices/${encodeURIComponent(invoiceId)}/finalize`, {
        method: 'POST',
      }),
    error: { title: 'Could not finalize invoice', fallback: 'Failed to finalize invoice' },
    invalidate: ['invoices'],
    onSuccess: async (data) => {
      if (selectedVisit.value?.appointmentId === data.invoice.appointmentId) {
        selectedVisit.value = {
          ...selectedVisit.value,
          invoiceStatus: data.invoice.status,
          totalMinor: data.invoice.totalMinor,
        };
      }
      await queryClient.invalidateQueries({ queryKey: ['billing'] });
      toast.add({
        color: 'success',
        title: 'Invoice finalized',
        description: 'The patient can now see this invoice in their portal.',
      });
    },
  });

  function createInvoice() {
    if (selectedVisit.value) {
      createMutation.mutate(selectedVisit.value);
    }
  }

  function saveDraft() {
    if (invoice.value && draftValid.value) {
      saveMutation.mutate({ invoiceId: invoice.value.id, items: payloadItems.value });
    }
  }

  function finalizeInvoice() {
    if (!invoice.value) {
      return;
    }
    confirm({
      title: 'Finalize this invoice?',
      description: `Finalizing locks the invoice at ${formatInr(draftTotalMinor.value)}. It cannot be edited afterwards, and the patient can see it immediately.`,
      confirmLabel: 'Finalize invoice',
      confirmIcon: 'i-lucide-lock',
      onConfirm: () => finalizeMutation.mutateAsync(invoice.value!.id),
    });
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
                :label="row.original.invoiceStatus ?? 'draft'"
                :color="row.original.invoiceStatus === 'finalized' ? 'success' : 'warning'"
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
      </div>
      <USlideover v-model:open="editorOpen" side="right" :ui="{ content: 'max-w-2xl' }">
        <template #header>
          <div class="min-w-0">
            <p class="truncate font-semibold text-highlighted">
              {{ selectedVisit?.patientName ?? 'Visit invoice' }}
            </p>
            <p class="text-sm text-muted">
              {{ selectedVisit?.patientMrn }} · {{ selectedVisit?.doctorName }}
            </p>
          </div>
        </template>

        <template #body>
          <div v-if="selectedVisit" class="space-y-5">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge
                :label="selectedVisit.appointmentStatus.replaceAll('_', ' ')"
                :color="visitStatusColor(selectedVisit.appointmentStatus)"
                variant="subtle"
                class="capitalize"
              />
              <UBadge
                v-if="invoice"
                :label="invoice.status"
                :color="invoice.status === 'finalized' ? 'success' : 'warning'"
                variant="subtle"
                class="capitalize"
              />
              <span class="text-sm text-muted">
                {{ formatDateTime(selectedVisit.appointmentStartsAt) }}
              </span>
            </div>

            <UAlert
              v-if="!selectedInvoiceId"
              color="info"
              variant="subtle"
              icon="i-lucide-receipt-text"
              title="No invoice yet"
              description="Start a draft invoice for this visit, then add consultation charges."
            />

            <UAlert
              v-else-if="invoice && !canEdit && invoice.status === 'draft'"
              color="warning"
              variant="subtle"
              icon="i-lucide-eye"
              title="Draft is read-only"
              description="This visit was cancelled or marked no-show. Its draft can be reviewed but not changed or finalized."
            />

            <UAlert
              v-if="invoice && invoice.status === 'finalized'"
              color="success"
              variant="subtle"
              icon="i-lucide-lock"
              title="Invoice finalized"
              :description="`Finalized ${formatDateTime(invoice.finalizedAt)}. Finalized invoices cannot be edited.`"
            />

            <UAlert
              v-if="invoiceQuery.error.value"
              color="error"
              variant="subtle"
              icon="i-lucide-alert-circle"
              title="Could not load invoice"
              :description="
                extractApiError(invoiceQuery.error.value, 'Failed to load invoice').message
              "
            >
              <template #actions>
                <UButton
                  label="Try again"
                  color="error"
                  variant="outline"
                  size="xs"
                  @click="invoiceQuery.refetch()"
                />
              </template>
            </UAlert>

            <p
              v-else-if="selectedInvoiceId && invoiceQuery.isPending.value"
              class="text-sm text-muted"
            >
              Loading invoice…
            </p>

            <template v-else-if="invoice">
              <div v-if="canEdit" class="space-y-3">
                <div
                  class="hidden gap-3 text-xs font-medium text-muted sm:grid sm:grid-cols-[minmax(0,2fr)_90px_140px_120px]"
                >
                  <span>Description</span>
                  <span>Qty</span>
                  <span>Unit price (₹)</span>
                  <span class="text-right">Amount</span>
                </div>

                <div
                  v-for="row in draftRows"
                  :key="row.key"
                  class="grid grid-cols-1 items-center gap-3 rounded-md border border-default p-3 sm:grid-cols-[minmax(0,2fr)_90px_140px_120px]"
                >
                  <UInput
                    v-model="row.description"
                    :name="`charge-description-${row.key}`"
                    aria-label="Charge description"
                    placeholder="Consultation fee"
                    :disabled="saveMutation.isPending.value"
                  />
                  <UInputNumber
                    :id="`charge-quantity-${row.key}`"
                    v-model="row.quantity"
                    :name="`charge-quantity-${row.key}`"
                    aria-label="Quantity"
                    :min="1"
                    :max="1000"
                    :step="1"
                    :disabled="saveMutation.isPending.value"
                  />
                  <UInputNumber
                    :id="`charge-unit-price-${row.key}`"
                    v-model="row.unitPriceRupees"
                    :name="`charge-unit-price-${row.key}`"
                    aria-label="Unit price in rupees"
                    :min="0"
                    :max="1000000"
                    :step="0.01"
                    :disabled="saveMutation.isPending.value"
                  />
                  <div class="flex items-center justify-between gap-2 sm:justify-end">
                    <span class="text-sm text-default tabular-nums">
                      {{ formatInr(rupeesToMinor(row.unitPriceRupees) * row.quantity) }}
                    </span>
                    <UButton
                      icon="i-lucide-trash-2"
                      color="error"
                      variant="ghost"
                      size="xs"
                      aria-label="Remove charge"
                      :disabled="saveMutation.isPending.value"
                      @click="removeRow(row.key)"
                    />
                  </div>
                </div>

                <p v-if="!draftRows.length" class="text-sm text-muted">
                  Add at least one consultation charge.
                </p>

                <div
                  class="flex flex-wrap items-center justify-between gap-3 border-t border-default pt-3"
                >
                  <UButton
                    label="Add charge"
                    icon="i-lucide-plus"
                    color="neutral"
                    variant="outline"
                    size="sm"
                    :disabled="saveMutation.isPending.value || draftRows.length >= 50"
                    @click="addRow"
                  />
                  <p class="text-sm text-muted">
                    Total
                    <span class="ml-1 font-semibold text-highlighted tabular-nums">
                      {{ formatInr(draftTotalMinor) }}
                    </span>
                  </p>
                </div>
              </div>

              <div v-else class="space-y-3">
                <ul
                  v-if="invoice.items.length"
                  class="divide-y divide-default rounded-md border border-default"
                >
                  <li
                    v-for="item in invoice.items"
                    :key="item.id"
                    class="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                  >
                    <div>
                      <p class="text-sm font-medium text-highlighted">{{ item.description }}</p>
                      <p class="text-xs text-muted">
                        {{ item.quantity }} × {{ formatInr(item.unitPriceMinor) }}
                      </p>
                    </div>
                    <span class="text-sm text-default tabular-nums">
                      {{ formatInr(item.amountMinor) }}
                    </span>
                  </li>
                </ul>
                <p v-else class="text-sm text-muted">No charges recorded.</p>
              </div>
            </template>
          </div>
        </template>

        <template #footer>
          <div class="flex w-full flex-wrap items-center justify-between gap-3">
            <p class="text-sm text-muted">
              Invoice total
              <span class="ml-1 font-semibold text-highlighted tabular-nums">
                {{ invoice ? formatInr(invoice.totalMinor) : formatInr(0) }}
              </span>
            </p>

            <div class="flex flex-wrap gap-2">
              <UButton
                v-if="!selectedInvoiceId"
                label="Create draft invoice"
                icon="i-lucide-file-plus"
                :loading="createMutation.isPending.value"
                :disabled="createMutation.isPending.value"
                @click="createInvoice"
              />
              <template v-else-if="invoice">
                <UButton
                  v-if="canEdit"
                  label="Save draft"
                  icon="i-lucide-save"
                  color="neutral"
                  variant="outline"
                  :loading="saveMutation.isPending.value"
                  :disabled="!draftValid || saveMutation.isPending.value"
                  @click="saveDraft"
                />
                <UButton
                  v-if="invoice.status === 'draft'"
                  label="Finalize"
                  icon="i-lucide-lock"
                  :loading="finalizeMutation.isPending.value"
                  :disabled="
                    !isCompleted ||
                    !draftValid ||
                    dirty ||
                    saveMutation.isPending.value ||
                    finalizeMutation.isPending.value
                  "
                  @click="finalizeInvoice"
                />
              </template>
            </div>
          </div>
          <p
            v-if="invoice?.status === 'draft' && canEdit && dirty"
            class="mt-2 w-full text-xs text-muted"
          >
            Save changes before finalizing.
          </p>
          <p
            v-else-if="invoice?.status === 'draft' && canEdit && !isCompleted"
            class="mt-2 w-full text-xs text-muted"
          >
            The invoice can be finalized after the visit is completed.
          </p>
        </template>
      </USlideover>
    </template>
  </UDashboardPanel>
</template>
