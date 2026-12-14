<script setup lang="ts">
  import {
    upsertOwnPatientProfileSchema,
    type UpsertOwnPatientProfileInput,
  } from '@medcore/shared/schemas';
  import type { PatientResponse } from '@medcore/shared/types';
  import type { FormSubmitEvent } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import PatientProfileFields from '~/components/PatientProfileFields.vue';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatInr } from '~/utils/billing';
  import { createPatientFormState, toPatientProfileInput } from '~/utils/clinical';
  import { formatDateTime } from '~/utils/dates';
  import {
    invoicesQueryOptions,
    labOrdersQueryOptions,
    medicalRecordsQueryOptions,
    ownPatientProfileQueryOptions,
    prescriptionsQueryOptions,
  } from '~/utils/queries';

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['patient'],
    path: '/profile',
  });

  const toast = useToast();
  const { user, suspense: authSuspense } = useAuth();

  const profileQuery = useQuery(ownPatientProfileQueryOptions());

  onServerPrefetch(async () => {
    await authSuspense();
    await profileQuery.suspense();
  });

  const patient = computed(() => profileQuery.data.value?.patient ?? null);

  const recordsQuery = useQuery(
    medicalRecordsQueryOptions(
      () => patient.value?.id,
      computed(() => import.meta.client && patient.value !== null),
    ),
  );
  const recordsError = computed(() =>
    recordsQuery.error.value
      ? extractApiError(recordsQuery.error.value, 'Could not load your medical record').message
      : null,
  );

  const invoicesQuery = useQuery(
    invoicesQueryOptions({
      enabled: computed(() => import.meta.client && patient.value !== null),
    }),
  );
  const invoicesError = computed(() =>
    invoicesQuery.error.value
      ? extractApiError(invoicesQuery.error.value, 'Could not load your invoices').message
      : null,
  );

  const prescriptionsQuery = useQuery(
    prescriptionsQueryOptions({
      enabled: computed(() => import.meta.client && patient.value !== null),
    }),
  );
  const labOrdersQuery = useQuery(
    labOrdersQueryOptions({
      enabled: computed(() => import.meta.client && patient.value !== null),
    }),
  );

  const form = reactive(createPatientFormState());

  watch(
    patient,
    (value) => {
      if (value) {
        Object.assign(form, createPatientFormState(value));
      }
    },
    { immediate: true },
  );

  const formState = computed(() => toPatientProfileInput(form));

  const saveMutation = useApiMutation({
    mutationFn: (payload: UpsertOwnPatientProfileInput) =>
      apiFetch<PatientResponse>('/api/patients/me', {
        method: 'PUT',
        body: payload,
      }),
    error: { title: 'Could not save profile', fallback: 'Failed to save patient profile' },
    invalidate: ['patients', 'me'],
    onSuccess: (data) => {
      const wasNew = !patient.value;
      toast.add({
        color: 'success',
        title: wasNew ? 'Health profile created' : 'Health profile saved',
        description: wasNew
          ? `Your Medical Record Number (${data.patient.mrn}) is now active.`
          : 'Your demographics, emergency contact, and address were updated.',
      });
    },
  });

  function onSubmit(event: FormSubmitEvent<UpsertOwnPatientProfileInput>) {
    saveMutation.mutate(event.data);
  }

  const errorMessage = computed(() =>
    profileQuery.error.value
      ? extractApiError(profileQuery.error.value, 'Could not load your health profile').message
      : null,
  );
</script>

<template>
  <UDashboardPanel id="patient-profile">
    <template #header>
      <UDashboardNavbar title="My Health Profile">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UBadge
            v-if="patient"
            :label="`MRN: ${patient.mrn}`"
            color="primary"
            variant="subtle"
            icon="i-lucide-id-card"
          />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Could not load profile"
          :description="errorMessage"
        >
          <template #actions>
            <UButton
              label="Try again"
              color="error"
              variant="outline"
              size="xs"
              @click="profileQuery.refetch()"
            />
          </template>
        </UAlert>

        <template v-else>
          <UAlert
            v-if="!profileQuery.isPending.value && !patient"
            color="info"
            variant="subtle"
            icon="i-lucide-clipboard-plus"
            title="Complete your clinical profile"
            description="Add your date of birth, contact details, and emergency contact so your hospital team can assign your Medical Record Number (MRN)."
          />

          <UCard variant="subtle">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p class="font-semibold text-highlighted">{{ user?.name }}</p>
                <p class="text-sm text-muted">
                  {{ user?.email }} · {{ user?.hospitalName ?? 'Assigned hospital' }}
                </p>
              </div>
              <UBadge
                :label="patient ? 'Profile active' : 'Setup required'"
                :color="patient ? 'success' : 'warning'"
                variant="subtle"
              />
            </div>
          </UCard>

          <UCard>
            <UForm
              :schema="upsertOwnPatientProfileSchema"
              :state="formState"
              class="space-y-6"
              @submit="onSubmit"
            >
              <PatientProfileFields :state="form" described />

              <div class="flex justify-end border-t border-default pt-4">
                <UButton
                  type="submit"
                  :label="patient ? 'Save profile' : 'Create health profile'"
                  icon="i-lucide-save"
                  :loading="saveMutation.isPending.value"
                />
              </div>
            </UForm>
          </UCard>

          <UCard v-if="patient">
            <template #header>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="font-semibold text-highlighted">Medical record</h2>
                  <p class="text-sm text-muted">
                    Encounter notes saved by your care team. Entries are permanent.
                  </p>
                </div>
                <UBadge label="Private" icon="i-lucide-lock" color="neutral" variant="subtle" />
              </div>
            </template>

            <UAlert
              v-if="recordsError"
              color="error"
              variant="subtle"
              icon="i-lucide-alert-circle"
              title="Could not load your medical record"
              :description="recordsError"
            >
              <template #actions>
                <UButton
                  label="Try again"
                  color="error"
                  variant="outline"
                  size="xs"
                  @click="recordsQuery.refetch()"
                />
              </template>
            </UAlert>

            <p v-else-if="recordsQuery.isPending.value" class="text-sm text-muted">
              Loading medical record…
            </p>

            <UEmpty
              v-else-if="!recordsQuery.data.value?.records.length"
              icon="i-lucide-clipboard-list"
              title="No medical records yet"
              description="Notes appear here after a doctor starts an encounter with you."
            />

            <div v-else class="space-y-4">
              <div
                v-for="record in recordsQuery.data.value.records"
                :key="record.id"
                class="space-y-3 rounded-md border border-default p-4"
              >
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p class="font-medium text-highlighted">{{ record.doctorName }}</p>
                    <p class="text-xs text-muted">
                      {{ formatDateTime(record.appointmentStartsAt) }}
                    </p>
                  </div>
                  <UBadge
                    :label="record.appointmentStatus.replaceAll('_', ' ')"
                    color="neutral"
                    variant="subtle"
                    size="sm"
                    class="capitalize"
                  />
                </div>
                <dl
                  v-if="
                    record.chiefComplaint ||
                    record.diagnosis ||
                    record.systolicBp ||
                    record.diagnosisCode
                  "
                  class="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4"
                >
                  <div v-if="record.systolicBp || record.diastolicBp">
                    <dt class="text-xs text-muted">Blood pressure</dt>
                    <dd>{{ record.systolicBp ?? '—' }}/{{ record.diastolicBp ?? '—' }} mmHg</dd>
                  </div>
                  <div v-if="record.pulse">
                    <dt class="text-xs text-muted">Pulse</dt>
                    <dd>{{ record.pulse }} bpm</dd>
                  </div>
                  <div v-if="record.temperatureC">
                    <dt class="text-xs text-muted">Temperature</dt>
                    <dd>{{ record.temperatureC }} °C</dd>
                  </div>
                  <div v-if="record.spo2">
                    <dt class="text-xs text-muted">SpO2</dt>
                    <dd>{{ record.spo2 }}%</dd>
                  </div>
                  <div v-if="record.diagnosisCode" class="col-span-2">
                    <dt class="text-xs text-muted">Diagnosis code</dt>
                    <dd>{{ record.diagnosisCode }}</dd>
                  </div>
                </dl>
                <p v-if="record.diagnosis" class="text-sm whitespace-pre-wrap">
                  <span class="text-muted">Diagnosis: </span>{{ record.diagnosis }}
                </p>
                <p v-if="record.allergies.length" class="text-sm">
                  <span class="text-muted">Allergies: </span>{{ record.allergies.join(', ') }}
                </p>
                <ul v-if="record.entries.length" class="space-y-3">
                  <li
                    v-for="entry in record.entries"
                    :key="entry.id"
                    class="rounded-md bg-elevated/50 p-3"
                  >
                    <div
                      class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted"
                    >
                      <span class="font-medium text-default">{{ entry.authorName }}</span>
                      <span>{{ formatDateTime(entry.createdAt) }}</span>
                    </div>
                    <p class="mt-2 text-sm whitespace-pre-wrap text-default">
                      {{ entry.content }}
                    </p>
                  </li>
                </ul>
                <p v-else class="text-sm text-muted">No notes recorded for this encounter.</p>
              </div>
            </div>
          </UCard>
          <UCard v-if="patient">
            <template #header>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="font-semibold text-highlighted">Invoices</h2>
                  <p class="text-sm text-muted">
                    Finalized consultation invoices from your visits.
                  </p>
                </div>
                <UBadge label="INR" icon="i-lucide-indian-rupee" color="neutral" variant="subtle" />
              </div>
            </template>

            <UAlert
              v-if="invoicesError"
              color="error"
              variant="subtle"
              icon="i-lucide-alert-circle"
              title="Could not load your invoices"
              :description="invoicesError"
            >
              <template #actions>
                <UButton
                  label="Try again"
                  color="error"
                  variant="outline"
                  size="xs"
                  @click="invoicesQuery.refetch()"
                />
              </template>
            </UAlert>

            <p v-else-if="invoicesQuery.isPending.value" class="text-sm text-muted">
              Loading invoices…
            </p>

            <UEmpty
              v-else-if="!invoicesQuery.data.value?.invoices.length"
              icon="i-lucide-receipt-text"
              title="No invoices yet"
              description="Invoices appear here once your hospital finalizes them after a completed visit."
            />

            <div v-else class="space-y-4">
              <div
                v-for="invoice in invoicesQuery.data.value.invoices"
                :key="invoice.id"
                class="space-y-3 rounded-md border border-default p-4"
              >
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p class="font-medium text-highlighted">{{ invoice.doctorName }}</p>
                    <p class="text-xs text-muted">
                      {{ formatDateTime(invoice.appointmentStartsAt) }} · finalised
                      {{ formatDateTime(invoice.finalizedAt) }}
                    </p>
                  </div>
                  <span class="font-semibold text-highlighted tabular-nums">
                    {{ formatInr(invoice.totalMinor) }}
                  </span>
                  <UBadge
                    v-if="invoice.status === 'paid'"
                    :label="`Paid ${formatDateTime(invoice.paidAt)}`"
                    color="success"
                    variant="subtle"
                  />
                  <UBadge
                    v-else-if="invoice.totalMinor === 0"
                    label="No payment due"
                    color="neutral"
                    variant="subtle"
                  />
                  <UBadge v-else label="Awaiting payment" color="warning" variant="subtle" />
                </div>

                <div class="flex justify-end">
                  <UButton
                    size="xs"
                    variant="ghost"
                    icon="i-lucide-file-down"
                    label="Invoice PDF"
                    :to="`/api/invoices/${encodeURIComponent(invoice.id)}/receipt`"
                    target="_blank"
                    external
                  />
                </div>
                <ul class="divide-y divide-default rounded-md bg-elevated/50">
                  <li
                    v-for="item in invoice.items"
                    :key="item.id"
                    class="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                  >
                    <div>
                      <p class="text-sm text-default">{{ item.description }}</p>
                      <p class="text-xs text-muted">
                        {{ item.quantity }} × {{ formatInr(item.unitPriceMinor) }}
                      </p>
                    </div>
                    <span class="text-sm text-default tabular-nums">
                      {{ formatInr(item.amountMinor) }}
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </UCard>

          <UCard v-if="patient">
            <template #header>
              <h2 class="font-semibold text-highlighted">Prescriptions</h2>
            </template>
            <p v-if="prescriptionsQuery.isPending.value" class="text-sm text-muted">
              Loading prescriptions…
            </p>
            <UEmpty
              v-else-if="!prescriptionsQuery.data.value?.prescriptions.length"
              icon="i-lucide-pill"
              title="No prescriptions yet"
              description="Prescriptions from your encounters appear here with a printable PDF."
            />
            <ul v-else class="space-y-3">
              <li
                v-for="prescription in prescriptionsQuery.data.value.prescriptions"
                :key="prescription.id"
                class="rounded-md border border-default p-3"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="font-medium text-highlighted">
                    {{ prescription.items.map((item) => item.medicineName).join(', ') }}
                  </p>
                  <div class="flex items-center gap-2">
                    <UBadge :label="prescription.status" variant="subtle" class="capitalize" />
                    <UButton
                      size="xs"
                      variant="soft"
                      icon="i-lucide-file-down"
                      label="PDF"
                      :to="`/api/prescriptions/${encodeURIComponent(prescription.id)}/pdf`"
                      target="_blank"
                      external
                    />
                  </div>
                </div>
                <ul class="mt-1 text-sm text-muted">
                  <li v-for="item in prescription.items" :key="item.id">
                    {{ item.medicineName }} {{ item.dosage }} · {{ item.frequency }} ·
                    {{ item.durationDays }} day(s)
                  </li>
                </ul>
              </li>
            </ul>
          </UCard>

          <UCard v-if="patient">
            <template #header>
              <h2 class="font-semibold text-highlighted">Lab reports</h2>
            </template>
            <p v-if="labOrdersQuery.isPending.value" class="text-sm text-muted">
              Loading lab reports…
            </p>
            <UEmpty
              v-else-if="!labOrdersQuery.data.value?.orders.length"
              icon="i-lucide-flask-conical"
              title="No approved lab reports yet"
              description="Reports become visible here after the lab approves them."
            />
            <ul v-else class="space-y-3">
              <li
                v-for="order in labOrdersQuery.data.value.orders"
                :key="order.id"
                class="rounded-md border border-default p-3"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="font-medium text-highlighted">
                    {{ order.items.map((item) => item.testName).join(', ') }}
                  </p>
                  <UButton
                    v-if="order.hasReport"
                    size="xs"
                    variant="soft"
                    icon="i-lucide-file-down"
                    label="Report file"
                    :to="`/api/lab-orders/${encodeURIComponent(order.id)}/report`"
                    target="_blank"
                    external
                  />
                </div>
                <ul class="mt-1 text-sm text-muted">
                  <li v-for="item in order.items" :key="item.id">
                    {{ item.testName }}:
                    <span v-if="item.resultValue !== null">
                      {{ item.resultValue }} {{ item.unit }}
                      <span
                        v-if="item.resultFlag && item.resultFlag !== 'normal'"
                        class="font-medium text-error"
                      >
                        ({{ item.resultFlag }})
                      </span>
                    </span>
                  </li>
                </ul>
              </li>
            </ul>
          </UCard>
        </template>
      </div>
    </template>
  </UDashboardPanel>
</template>
