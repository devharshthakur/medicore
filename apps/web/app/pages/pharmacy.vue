<script setup lang="ts">
  import { PRESCRIPTION_FORMS, type PrescriptionForm } from '@medcore/shared/constants';
  import type { MedicineDto, PrescriptionDto } from '@medcore/shared/types';
  import type { TableColumn } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatInr } from '~/utils/billing';
  import { formatDateTime } from '~/utils/dates';
  import { medicinesQueryOptions, prescriptionsQueryOptions } from '~/utils/queries';
  import { matchesSearch } from '~/utils/search';

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['pharmacist', 'hospital-admin'],
    path: '/pharmacy',
  });

  const { suspense: authSuspense, user } = useAuth();
  const toast = useToast();
  const isPharmacist = computed(() => user.value?.role === 'pharmacist');

  const search = shallowRef('');
  const medicinesQuery = useQuery(medicinesQueryOptions({ search }));
  const prescriptionsQuery = useQuery(prescriptionsQueryOptions());

  onServerPrefetch(async () => {
    await authSuspense();
    await Promise.all([medicinesQuery.suspense(), prescriptionsQuery.suspense()]);
  });

  const medicines = computed(() => medicinesQuery.data.value?.medicines ?? []);
  const prescriptions = computed(() => prescriptionsQuery.data.value?.prescriptions ?? []);
  const pendingPrescriptions = computed(() =>
    prescriptions.value.filter((prescription) => prescription.status !== 'dispensed'),
  );
  const lowStockCount = computed(() => medicines.value.filter((m) => m.isLowStock).length);
  const expiredBatchCount = computed(() =>
    medicines.value.reduce(
      (sum, medicine) => sum + medicine.batches.filter((batch) => batch.isExpired).length,
      0,
    ),
  );

  const columns: TableColumn<MedicineDto>[] = [
    { accessorKey: 'name', header: 'Medicine' },
    { accessorKey: 'form', header: 'Form' },
    { accessorKey: 'availableQuantity', header: 'In-date stock' },
    { id: 'alerts', header: 'Alerts' },
    { id: 'actions' },
  ];

  const errorMessage = computed(() =>
    medicinesQuery.error.value
      ? extractApiError(medicinesQuery.error.value, 'Could not load medicines').message
      : null,
  );

  const medicineForm = reactive({
    name: '',
    genericName: '',
    form: 'tablet' as PrescriptionForm,
    unit: 'piece',
    reorderLevel: '10',
  });
  const medicineOpen = ref(false);

  const createMedicineMutation = useApiMutation({
    mutationFn: () =>
      apiFetch('/api/medicines', {
        method: 'POST',
        body: {
          name: medicineForm.name.trim(),
          genericName: medicineForm.genericName.trim() || null,
          form: medicineForm.form,
          unit: medicineForm.unit.trim() || 'piece',
          reorderLevel: Number(medicineForm.reorderLevel) || 0,
        },
      }),
    error: { title: 'Could not add medicine', fallback: 'Failed to add medicine' },
    invalidate: ['medicines'],
    onSuccess: () => {
      medicineOpen.value = false;
      medicineForm.name = '';
      medicineForm.genericName = '';
      toast.add({ color: 'success', title: 'Medicine added' });
    },
  });

  const selectedMedicineId = shallowRef<string | null>(null);
  const selectedMedicine = computed(
    () => medicines.value.find((medicine) => medicine.id === selectedMedicineId.value) ?? null,
  );
  const batchForm = reactive({
    batchNumber: '',
    manufactureDate: '',
    expiryDate: '',
    quantity: '',
    unitCostMinor: '',
    mrpMinor: '',
  });

  const createBatchMutation = useApiMutation({
    mutationFn: () =>
      apiFetch(`/api/medicines/${encodeURIComponent(selectedMedicine.value!.id)}/batches`, {
        method: 'POST',
        body: {
          batchNumber: batchForm.batchNumber.trim(),
          manufactureDate: batchForm.manufactureDate,
          expiryDate: batchForm.expiryDate,
          quantity: Number(batchForm.quantity),
          unitCostMinor: Number(batchForm.unitCostMinor) || 0,
          mrpMinor: Number(batchForm.mrpMinor) || 0,
        },
      }),
    error: { title: 'Could not add batch', fallback: 'Failed to add batch' },
    invalidate: ['medicines'],
    onSuccess: () => {
      toast.add({ color: 'success', title: 'Batch added' });
      batchForm.batchNumber = '';
      batchForm.quantity = '';
    },
  });

  const verifyMutation = useApiMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/prescriptions/${encodeURIComponent(id)}/verify`, { method: 'POST' }),
    error: { title: 'Could not verify prescription', fallback: 'Verification failed' },
    invalidate: ['prescriptions'],
    onSuccess: () => toast.add({ color: 'success', title: 'Prescription verified' }),
  });

  const dispenseMutation = useApiMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/prescriptions/${encodeURIComponent(id)}/dispense`, { method: 'POST' }),
    error: { title: 'Could not dispense prescription', fallback: 'Dispensing failed' },
    invalidateMany: [['prescriptions'], ['medicines']],
    onSuccess: () => toast.add({ color: 'success', title: 'Prescription dispensed' }),
  });

  function prescriptionStatusColor(status: PrescriptionDto['status']) {
    if (status === 'dispensed') return 'success' as const;
    if (status === 'verified') return 'info' as const;
    return 'warning' as const;
  }

  function filteredPrescriptions() {
    return pendingPrescriptions.value.filter((prescription) =>
      matchesSearch(search.value, prescription.patientName, prescription.patientMrn),
    );
  }
</script>

<template>
  <UDashboardPanel id="pharmacy">
    <template #header>
      <UDashboardNavbar title="Pharmacy">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            aria-label="Refresh pharmacy data"
            :loading="medicinesQuery.isFetching.value"
            @click="medicinesQuery.refetch()"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            name="search"
            aria-label="Search medicines"
            icon="i-lucide-search"
            placeholder="Search medicines or patients…"
            class="w-full sm:w-72"
          />
          <UBadge color="warning" variant="subtle" :label="`${lowStockCount} low stock`" />
          <UBadge color="error" variant="subtle" :label="`${expiredBatchCount} expired batches`" />
        </template>
        <template #right>
          <UButton label="New medicine" icon="i-lucide-plus" @click="medicineOpen = true" />
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <div class="space-y-6">
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          :title="errorMessage"
        />
        <p v-else-if="medicinesQuery.isPending.value" class="text-muted">Loading medicines…</p>

        <UCard v-else :ui="{ body: 'p-0 sm:p-0' }">
          <UTable :data="medicines" :columns="columns" class="w-full">
            <template #name-cell="{ row }">
              <div>
                <p class="font-medium">{{ row.original.name }}</p>
                <p v-if="row.original.genericName" class="text-xs text-muted">
                  {{ row.original.genericName }}
                </p>
              </div>
            </template>
            <template #availableQuantity-cell="{ row }">
              {{ row.original.availableQuantity }} {{ row.original.unit }}(s)
              <span class="text-muted">/ {{ row.original.totalQuantity }}</span>
            </template>
            <template #alerts-cell="{ row }">
              <div class="flex flex-wrap gap-1">
                <UBadge
                  v-if="row.original.isLowStock"
                  color="warning"
                  variant="subtle"
                  label="Low stock"
                />
                <UBadge
                  v-if="row.original.batches.some((b) => b.isExpired)"
                  color="error"
                  variant="subtle"
                  label="Has expired batches"
                />
                <UBadge
                  v-if="!row.original.isActive"
                  color="neutral"
                  variant="subtle"
                  label="Inactive"
                />
              </div>
            </template>
            <template #actions-cell="{ row }">
              <UButton
                size="xs"
                variant="soft"
                label="Batches"
                icon="i-lucide-package"
                @click="selectedMedicineId = row.original.id"
              />
            </template>
          </UTable>
        </UCard>

        <UCard>
          <template #header>
            <h2 class="font-semibold">Prescription queue</h2>
          </template>
          <p v-if="!filteredPrescriptions().length" class="text-muted">No pending prescriptions.</p>
          <ul v-else class="divide-y divide-default">
            <li
              v-for="prescription in filteredPrescriptions()"
              :key="prescription.id"
              class="space-y-2 py-4 first:pt-0 last:pb-0"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="font-medium">
                  {{ prescription.patientName }}
                  <span class="text-muted">({{ prescription.patientMrn }})</span>
                </p>
                <div class="flex items-center gap-2">
                  <span class="text-xs text-muted">{{
                    formatDateTime(prescription.createdAt)
                  }}</span>
                  <UBadge
                    :label="prescription.status"
                    :color="prescriptionStatusColor(prescription.status)"
                    variant="subtle"
                    class="capitalize"
                  />
                </div>
              </div>
              <ul class="text-sm text-muted">
                <li v-for="item in prescription.items" :key="item.id">
                  {{ item.medicineName }} {{ item.dosage }} · {{ item.frequency }} ·
                  {{ item.durationDays }} day(s) · qty {{ item.quantity }}
                </li>
              </ul>
              <div v-if="isPharmacist" class="flex gap-2">
                <UButton
                  v-if="prescription.status === 'issued'"
                  size="sm"
                  icon="i-lucide-badge-check"
                  label="Verify"
                  :loading="verifyMutation.isPending.value"
                  @click="verifyMutation.mutate(prescription.id)"
                />
                <UButton
                  v-if="prescription.status === 'verified'"
                  size="sm"
                  color="success"
                  icon="i-lucide-package-check"
                  label="Dispense"
                  :loading="dispenseMutation.isPending.value"
                  @click="dispenseMutation.mutate(prescription.id)"
                />
              </div>
            </li>
          </ul>
        </UCard>
      </div>
      <USlideover
        v-model:open="medicineOpen"
        title="New medicine"
        description="Inventory is managed per hospital."
      >
        <template #body>
          <form class="space-y-3" @submit.prevent="createMedicineMutation.mutate(undefined)">
            <UFormField label="Name" required>
              <UInput v-model="medicineForm.name" class="w-full" required />
            </UFormField>
            <UFormField label="Generic name">
              <UInput v-model="medicineForm.genericName" class="w-full" />
            </UFormField>
            <UFormField label="Form">
              <USelect
                v-model="medicineForm.form"
                :items="PRESCRIPTION_FORMS.map((form) => ({ label: form, value: form }))"
                class="w-full"
              />
            </UFormField>
            <div class="grid grid-cols-2 gap-3">
              <UFormField label="Unit">
                <UInput v-model="medicineForm.unit" class="w-full" />
              </UFormField>
              <UFormField label="Reorder level">
                <UInput v-model="medicineForm.reorderLevel" type="number" min="0" class="w-full" />
              </UFormField>
            </div>
            <div class="flex justify-end gap-2">
              <UButton
                type="button"
                color="neutral"
                variant="ghost"
                label="Cancel"
                @click="medicineOpen = false"
              />
              <UButton
                type="submit"
                label="Add medicine"
                :loading="createMedicineMutation.isPending.value"
              />
            </div>
          </form>
        </template>
      </USlideover>

      <USlideover
        :open="selectedMedicine !== null"
        :title="selectedMedicine ? selectedMedicine.name : 'Medicine batches'"
        description="Oldest in-date batch is dispensed first. Expired batches are never dispensed."
        :ui="{ content: 'sm:max-w-2xl' }"
        @update:open="
          (open) => {
            if (!open) selectedMedicineId = null;
          }
        "
      >
        <template #body>
          <div v-if="selectedMedicine" class="space-y-4">
            <ul v-if="selectedMedicine.batches.length" class="space-y-2">
              <li
                v-for="batch in selectedMedicine.batches"
                :key="batch.id"
                class="rounded-md border border-default p-3 text-sm"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-medium">Batch {{ batch.batchNumber }}</span>
                  <UBadge v-if="batch.isExpired" color="error" variant="subtle" label="Expired" />
                </div>
                <p class="text-muted">
                  Qty {{ batch.quantity }} · Expires {{ batch.expiryDate }} · MRP
                  {{ formatInr(batch.mrpMinor) }}
                </p>
              </li>
            </ul>
            <p v-else class="text-sm text-muted">No batches yet.</p>

            <form
              class="space-y-3 border-t border-default pt-3"
              @submit.prevent="createBatchMutation.mutate(undefined)"
            >
              <p class="font-medium">Add batch</p>
              <div class="grid grid-cols-2 gap-3">
                <UFormField label="Batch number" required>
                  <UInput v-model="batchForm.batchNumber" class="w-full" required />
                </UFormField>
                <UFormField label="Quantity" required>
                  <UInput
                    v-model="batchForm.quantity"
                    type="number"
                    min="0"
                    class="w-full"
                    required
                  />
                </UFormField>
                <UFormField label="Manufacture date" required>
                  <UInput v-model="batchForm.manufactureDate" type="date" class="w-full" required />
                </UFormField>
                <UFormField label="Expiry date" required>
                  <UInput v-model="batchForm.expiryDate" type="date" class="w-full" required />
                </UFormField>
                <UFormField label="Unit cost (paise)">
                  <UInput v-model="batchForm.unitCostMinor" type="number" min="0" class="w-full" />
                </UFormField>
                <UFormField label="MRP (paise)">
                  <UInput v-model="batchForm.mrpMinor" type="number" min="0" class="w-full" />
                </UFormField>
              </div>
              <div class="flex justify-end">
                <UButton
                  type="submit"
                  label="Add batch"
                  icon="i-lucide-plus"
                  :loading="createBatchMutation.isPending.value"
                />
              </div>
            </form>
          </div>
        </template>
      </USlideover>
    </template>
  </UDashboardPanel>
</template>
