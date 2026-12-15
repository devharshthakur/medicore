<script setup lang="ts">
  import type { InvoiceItemInput } from '@medcore/shared/schemas';
  import type { BillingVisitDto, InvoiceDto, InvoiceResponse } from '@medcore/shared/types';
  import { useQuery, useQueryClient } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useConfirmDialog } from '~/composables/useConfirmDialog';
  import { apiFetch, extractApiError } from '~/utils/api';
  import {
    formatInr,
    invoiceStatusColor,
    invoiceStatusLabel,
    minorToRupees,
    rupeesToMinor,
    visitStatusColor,
  } from '~/utils/billing';
  import { formatDateTime } from '~/utils/dates';
  import { useAuth } from '~/composables/useAuth';
  import {
    insuranceClaimsQueryOptions,
    invoiceQueryOptions,
    suggestedChargesQueryOptions,
  } from '~/utils/queries';

  const props = defineProps<{
    visit: BillingVisitDto | null;
  }>();

  const emit = defineEmits<{
    close: [];
    updated: [visit: BillingVisitDto];
  }>();

  const toast = useToast();
  const queryClient = useQueryClient();
  const { confirm } = useConfirmDialog();

  const selectedInvoiceId = computed(() => props.visit?.invoiceId ?? undefined);
  const invoiceQuery = useQuery(
    invoiceQueryOptions(
      selectedInvoiceId,
      computed(() => props.visit !== null && Boolean(selectedInvoiceId.value)),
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
    sourceType: string;
    sourceId: string | null;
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
        sourceType: item.sourceType,
        sourceId: item.sourceId,
      }));
    },
    { immediate: true },
  );

  const payloadItems = computed<InvoiceItemInput[]>(() =>
    draftRows.value.map((row) => ({
      description: row.description.trim(),
      quantity: row.quantity,
      unitPriceMinor: rupeesToMinor(row.unitPriceRupees),
      sourceType: row.sourceType as InvoiceItemInput['sourceType'],
      sourceId: row.sourceId,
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
      sourceType: item.sourceType,
      sourceId: item.sourceId,
    }));
    return JSON.stringify(saved) !== JSON.stringify(payloadItems.value);
  });

  function addRow() {
    draftRows.value = [
      ...draftRows.value,
      {
        key: crypto.randomUUID(),
        description: '',
        quantity: 1,
        unitPriceRupees: 0,
        sourceType: 'manual',
        sourceId: null,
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
      if (props.visit?.appointmentId === data.invoice.appointmentId) {
        emit('updated', {
          ...props.visit,
          invoiceId: data.invoice.id,
          invoiceStatus: data.invoice.status,
          totalMinor: data.invoice.totalMinor,
        });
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
      if (props.visit?.appointmentId === data.invoice.appointmentId) {
        emit('updated', {
          ...props.visit,
          invoiceStatus: data.invoice.status,
          totalMinor: data.invoice.totalMinor,
        });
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
    if (props.visit) {
      createMutation.mutate(props.visit);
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

  const cashPaymentMutation = useApiMutation({
    mutationFn: (invoiceId: string) =>
      apiFetch<InvoiceResponse>(`/api/invoices/${encodeURIComponent(invoiceId)}/cash-payment`, {
        method: 'POST',
      }),
    error: { title: 'Could not record payment', fallback: 'Failed to record payment' },
    invalidate: ['invoices'],
    onSuccess: async (data) => {
      if (props.visit?.appointmentId === data.invoice.appointmentId) {
        emit('updated', {
          ...props.visit,
          invoiceStatus: data.invoice.status,
          totalMinor: data.invoice.totalMinor,
        });
      }
      await queryClient.invalidateQueries({ queryKey: ['billing'] });
      toast.add({
        color: data.invoice.receiptSentAt ? 'success' : 'warning',
        title: 'Payment recorded',
        description: data.invoice.receiptSentAt
          ? 'The invoice is paid and the receipt was emailed to the patient.'
          : 'The invoice is paid. The receipt email has not been sent yet.',
      });
    },
  });

  const resendReceiptMutation = useApiMutation({
    mutationFn: (invoiceId: string) =>
      apiFetch<InvoiceResponse>(`/api/invoices/${encodeURIComponent(invoiceId)}/resend-receipt`, {
        method: 'POST',
      }),
    error: { title: 'Could not send receipt', fallback: 'Failed to send receipt' },
    invalidate: ['invoices'],
    onSuccess: async () => {
      toast.add({
        color: 'success',
        title: 'Receipt sent',
        description: 'The payment receipt was emailed to the patient.',
      });
    },
  });

  function recordCashPayment() {
    if (!invoice.value) {
      return;
    }
    confirm({
      title: 'Record cash payment?',
      description: `Record ${formatInr(invoice.value.totalMinor)} cash received for this invoice. This marks the invoice paid and cannot be undone here.`,
      confirmLabel: 'Record cash payment',
      confirmIcon: 'i-lucide-banknote',
      onConfirm: () => cashPaymentMutation.mutateAsync(invoice.value!.id),
    });
  }

  function resendReceipt() {
    if (invoice.value) {
      resendReceiptMutation.mutate(invoice.value.id);
    }
  }

  const suggestedChargesQuery = useQuery(
    suggestedChargesQueryOptions(
      computed(() => props.visit?.appointmentId),
      computed(() => props.visit !== null && Boolean(invoice.value) && canEdit.value),
    ),
  );
  const suggestedCharges = computed(() => suggestedChargesQuery.data.value?.charges ?? []);

  function chargeAlreadyAdded(sourceId: string) {
    return draftRows.value.some((row) => row.sourceId === sourceId);
  }

  function addSuggestedCharge(charge: (typeof suggestedCharges.value)[number]) {
    if (chargeAlreadyAdded(charge.sourceId) || draftRows.value.length >= 50) {
      return;
    }
    draftRows.value = [
      ...draftRows.value,
      {
        key: crypto.randomUUID(),
        description: charge.description,
        quantity: charge.quantity,
        unitPriceRupees: minorToRupees(charge.unitPriceMinor),
        sourceType: charge.sourceType,
        sourceId: charge.sourceId,
      },
    ];
  }

  const { user } = useAuth();
  const isAccountant = computed(() => user.value?.role === 'accountant');
  const claimFormOpen = ref(false);
  const claimForm = reactive({
    insurerName: '',
    policyNumber: '',
    claimReference: '',
    amountRupees: 0,
  });

  watch(invoice, (value) => {
    if (value && claimFormOpen.value) {
      claimForm.amountRupees = minorToRupees(value.totalMinor);
    }
  });

  const invoiceClaimsQuery = useQuery(
    insuranceClaimsQueryOptions({
      enabled: computed(() => isAccountant.value && Boolean(invoice.value)),
    }),
  );
  const invoiceClaims = computed(() =>
    (invoiceClaimsQuery.data.value?.claims ?? []).filter(
      (claim) => claim.invoiceId === invoice.value?.id,
    ),
  );

  const createClaimMutation = useApiMutation({
    mutationFn: () =>
      apiFetch(`/api/invoices/${encodeURIComponent(invoice.value!.id)}/claims`, {
        method: 'POST',
        body: {
          insurerName: claimForm.insurerName.trim(),
          policyNumber: claimForm.policyNumber.trim(),
          claimReference: claimForm.claimReference.trim() || null,
          claimedAmountMinor: rupeesToMinor(claimForm.amountRupees),
        },
      }),
    error: { title: 'Could not file claim', fallback: 'Claim filing failed' },
    invalidate: ['claims'],
    onSuccess: () => {
      claimFormOpen.value = false;
      toast.add({ color: 'success', title: 'Insurance claim submitted' });
    },
  });
</script>

<template>
  <USlideover
    :open="visit !== null"
    side="right"
    :ui="{ content: 'sm:max-w-3xl' }"
    @update:open="
      (open) => {
        if (!open) emit('close');
      }
    "
  >
    <template #header>
      <div class="min-w-0">
        <p class="truncate font-semibold text-highlighted">
          {{ visit?.patientName ?? 'Visit invoice' }}
        </p>
        <p class="text-sm text-muted">{{ visit?.patientMrn }} · {{ visit?.doctorName }}</p>
      </div>
    </template>

    <template #body>
      <div v-if="visit" class="space-y-5">
        <div class="flex flex-wrap items-center gap-2">
          <UBadge
            :label="visit.appointmentStatus.replaceAll('_', ' ')"
            :color="visitStatusColor(visit.appointmentStatus)"
            variant="subtle"
            class="capitalize"
          />
          <UBadge
            v-if="invoice"
            :label="invoiceStatusLabel(invoice.status, invoice.totalMinor)"
            :color="invoiceStatusColor(invoice.status)"
            variant="subtle"
            class="capitalize"
          />
          <span class="text-sm text-muted">
            {{ formatDateTime(visit.appointmentStartsAt) }}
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
          v-if="invoice && invoice.status === 'paid'"
          :color="invoice.receiptSentAt ? 'success' : 'warning'"
          variant="subtle"
          :icon="invoice.receiptSentAt ? 'i-lucide-badge-check' : 'i-lucide-mail-warning'"
          title="Invoice paid"
          :description="
            invoice.receiptSentAt
              ? `Cash payment recorded ${formatDateTime(invoice.paidAt)}. Receipt emailed ${formatDateTime(invoice.receiptSentAt)}.`
              : `Cash payment recorded ${formatDateTime(invoice.paidAt)}. The receipt email has not been sent yet.`
          "
        />

        <UAlert
          v-if="invoiceQuery.error.value"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Could not load invoice"
          :description="extractApiError(invoiceQuery.error.value, 'Failed to load invoice').message"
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

        <p v-else-if="selectedInvoiceId && invoiceQuery.isPending.value" class="text-sm text-muted">
          Loading invoice…
        </p>

        <template v-else-if="invoice">
          <div v-if="canEdit" class="space-y-3">
            <div v-if="suggestedCharges.length" class="rounded-md border border-default p-3">
              <p class="mb-2 text-sm font-medium">Suggested charges from this visit</p>
              <ul class="space-y-1">
                <li
                  v-for="charge in suggestedCharges"
                  :key="charge.sourceId"
                  class="flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <span>
                    {{ charge.description }}
                    <span class="text-muted">
                      · {{ charge.quantity }} × {{ formatInr(charge.unitPriceMinor) }}
                    </span>
                  </span>
                  <UButton
                    size="xs"
                    variant="soft"
                    icon="i-lucide-plus"
                    label="Add"
                    :disabled="chargeAlreadyAdded(charge.sourceId) || draftRows.length >= 50"
                    @click="addSuggestedCharge(charge)"
                  />
                </li>
              </ul>
            </div>
            <div
              class="hidden gap-3 text-xs font-medium text-muted sm:grid sm:grid-cols-[minmax(160px,1fr)_120px_170px_130px]"
            >
              <span class="min-w-0 truncate">Description</span>
              <span class="min-w-0 truncate">Qty</span>
              <span class="min-w-0 truncate">Unit price (₹)</span>
              <span class="text-right">Amount</span>
            </div>

            <div
              v-for="row in draftRows"
              :key="row.key"
              class="grid grid-cols-1 items-center gap-3 rounded-md border border-default p-3 sm:grid-cols-[minmax(160px,1fr)_120px_170px_130px]"
            >
              <UInput
                v-model="row.description"
                :name="`charge-description-${row.key}`"
                aria-label="Charge description"
                placeholder="Consultation fee"
                class="w-full min-w-0"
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
                class="w-full min-w-0"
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
                class="w-full min-w-0"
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

          <div
            v-if="isAccountant && invoice && invoice.status !== 'draft'"
            class="space-y-3 border-t border-default pt-4"
          >
            <div class="flex items-center justify-between">
              <p class="text-sm font-medium">Insurance claims</p>
              <UButton
                size="xs"
                variant="soft"
                icon="i-lucide-landmark"
                label="File claim"
                @click="claimFormOpen = !claimFormOpen"
              />
            </div>
            <p v-if="!invoiceClaims.length" class="text-sm text-muted">
              No claims filed for this invoice.
            </p>
            <ul v-else class="space-y-1 text-sm">
              <li
                v-for="claim in invoiceClaims"
                :key="claim.id"
                class="flex flex-wrap items-center justify-between gap-2"
              >
                <span>
                  {{ claim.insurerName }} · {{ formatInr(claim.claimedAmountMinor) }}
                  <span v-if="claim.approvedAmountMinor !== null" class="text-muted">
                    · approved {{ formatInr(claim.approvedAmountMinor) }}
                  </span>
                </span>
                <UBadge :label="claim.status" variant="subtle" class="capitalize" />
              </li>
            </ul>
            <form
              v-if="claimFormOpen"
              class="space-y-3 rounded-md border border-default p-3"
              @submit.prevent="createClaimMutation.mutate(undefined)"
            >
              <UFormField label="Insurer" required>
                <UInput v-model="claimForm.insurerName" class="w-full" required />
              </UFormField>
              <div class="grid grid-cols-2 gap-3">
                <UFormField label="Policy number" required>
                  <UInput v-model="claimForm.policyNumber" class="w-full" required />
                </UFormField>
                <UFormField label="Claim reference">
                  <UInput v-model="claimForm.claimReference" class="w-full" />
                </UFormField>
              </div>
              <UFormField label="Claimed amount (₹)">
                <UInputNumber
                  v-model="claimForm.amountRupees"
                  :min="0"
                  :step="0.01"
                  class="w-full"
                />
              </UFormField>
              <div class="flex justify-end gap-2">
                <UButton
                  type="button"
                  color="neutral"
                  variant="ghost"
                  label="Cancel"
                  @click="claimFormOpen = false"
                />
                <UButton
                  type="submit"
                  label="Submit claim"
                  :loading="createClaimMutation.isPending.value"
                />
              </div>
            </form>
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
            <UButton
              v-if="invoice.status === 'finalized' && invoice.totalMinor > 0"
              label="Record cash payment"
              icon="i-lucide-banknote"
              :loading="cashPaymentMutation.isPending.value"
              :disabled="cashPaymentMutation.isPending.value"
              @click="recordCashPayment"
            />
            <UButton
              v-if="invoice.status !== 'draft'"
              label="Receipt PDF"
              icon="i-lucide-file-down"
              color="neutral"
              variant="outline"
              :to="`/api/invoices/${encodeURIComponent(invoice.id)}/receipt`"
              target="_blank"
              external
            />
            <UButton
              v-if="invoice.status === 'paid' && !invoice.receiptSentAt"
              label="Resend receipt"
              icon="i-lucide-mail"
              color="neutral"
              variant="outline"
              :loading="resendReceiptMutation.isPending.value"
              :disabled="resendReceiptMutation.isPending.value"
              @click="resendReceipt"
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
