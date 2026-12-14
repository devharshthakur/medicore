<script setup lang="ts">
  import { createMedicalRecordEntrySchema } from '@medcore/shared/schemas';
  import type { MedicalRecordDto, PatientDto } from '@medcore/shared/types';
  import { useQuery } from '@tanstack/vue-query';
  import LabOrderEditorSlideover from '~/components/LabOrderEditorSlideover.vue';
  import PrescriptionEditorSlideover from '~/components/PrescriptionEditorSlideover.vue';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatDateTime } from '~/utils/dates';
  import {
    labOrdersQueryOptions,
    medicalRecordsQueryOptions,
    prescriptionsQueryOptions,
  } from '~/utils/queries';

  const props = defineProps<{
    patient: PatientDto | null;
    currentDoctorId: string | null;
    canReadRecords: boolean;
  }>();

  const emit = defineEmits<{
    close: [];
  }>();

  const toast = useToast();
  const { user } = useAuth();

  const recordsQuery = useQuery(
    medicalRecordsQueryOptions(
      () => props.patient?.id,
      () => props.canReadRecords && props.patient !== null,
    ),
  );

  const noteForm = reactive({ content: '' });

  watch(
    () => props.patient,
    (patient, previousPatient) => {
      if (patient && patient.id !== previousPatient?.id) {
        noteForm.content = '';
        editingRecordId.value = null;
      }
    },
  );

  const noteMutation = useApiMutation({
    mutationFn: ({ recordId, content }: { recordId: string; content: string }) =>
      apiFetch<{ entry: unknown }>(`/api/medical-records/${encodeURIComponent(recordId)}/entries`, {
        method: 'POST',
        body: { content },
      }),
    error: {
      title: 'Could not save clinical note',
      fallback: 'Failed to save clinical note',
    },
    invalidate: ['medical-records'],
    onSuccess: () => {
      noteForm.content = '';
      toast.add({
        color: 'success',
        title: 'Clinical note saved',
        description: 'The note was appended to the medical record.',
      });
    },
  });

  const recordsError = computed(() =>
    recordsQuery.error.value
      ? extractApiError(recordsQuery.error.value, 'Could not load medical records').message
      : null,
  );

  function canAddNote(record: MedicalRecordDto) {
    return (
      user.value?.role === 'doctor' &&
      record.doctorId === props.currentDoctorId &&
      record.appointmentStatus === 'in_progress'
    );
  }

  function saveNote(recordId: string) {
    noteMutation.mutate({ recordId, content: noteForm.content.trim() });
  }

  const editingRecordId = ref<string | null>(null);
  const clinicalForm = reactive({
    chiefComplaint: '',
    systolicBp: '',
    diastolicBp: '',
    pulse: '',
    temperatureC: '',
    spo2: '',
    heightCm: '',
    weightKg: '',
    diagnosisCode: '',
    diagnosis: '',
    treatmentPlan: '',
    allergies: '',
    adverseReactions: '',
    medicationHistory: '',
    vaccinations: '',
    familyDiabetes: false,
    familyHypertension: false,
    familyCancer: false,
    familyCardiac: false,
  });

  function canEditClinical(record: MedicalRecordDto) {
    if (user.value?.role === 'doctor') {
      return (
        record.doctorId === props.currentDoctorId && record.appointmentStatus === 'in_progress'
      );
    }
    return (
      user.value?.role === 'nurse' &&
      ['confirmed', 'in_progress'].includes(record.appointmentStatus)
    );
  }

  function openClinicalEditor(record: MedicalRecordDto) {
    editingRecordId.value = record.id;
    clinicalForm.chiefComplaint = record.chiefComplaint ?? '';
    clinicalForm.systolicBp = record.systolicBp?.toString() ?? '';
    clinicalForm.diastolicBp = record.diastolicBp?.toString() ?? '';
    clinicalForm.pulse = record.pulse?.toString() ?? '';
    clinicalForm.temperatureC = record.temperatureC?.toString() ?? '';
    clinicalForm.spo2 = record.spo2?.toString() ?? '';
    clinicalForm.heightCm = record.heightCm?.toString() ?? '';
    clinicalForm.weightKg = record.weightKg?.toString() ?? '';
    clinicalForm.diagnosisCode = record.diagnosisCode ?? '';
    clinicalForm.diagnosis = record.diagnosis ?? '';
    clinicalForm.treatmentPlan = record.treatmentPlan ?? '';
    clinicalForm.allergies = record.allergies.join(', ');
    clinicalForm.adverseReactions = record.adverseReactions.join(', ');
    clinicalForm.medicationHistory = record.medicationHistory.join(', ');
    clinicalForm.vaccinations = record.vaccinations
      .map(
        (v) =>
          `${v.date} | ${v.vaccineName} | ${v.batchNumber}${v.nextDueDate ? ` | ${v.nextDueDate}` : ''}`,
      )
      .join('\n');
    clinicalForm.familyDiabetes = record.familyHistory?.diabetes ?? false;
    clinicalForm.familyHypertension = record.familyHistory?.hypertension ?? false;
    clinicalForm.familyCancer = record.familyHistory?.cancer ?? false;
    clinicalForm.familyCardiac = record.familyHistory?.cardiac ?? false;
  }

  function numberOrNull(value: string | number | null | undefined) {
    // Number inputs emit numbers, not strings.
    const trimmed = String(value ?? '').trim();
    return trimmed === '' ? null : Number(trimmed);
  }

  function listOrNull(value: string) {
    const items = value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    return items.length ? items : [];
  }

  function parseVaccinations(value: string) {
    return value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [date = '', vaccineName = '', batchNumber = '', nextDueDate] = line
          .split('|')
          .map((part) => part.trim());
        return {
          date,
          vaccineName,
          batchNumber,
          nextDueDate: nextDueDate ? nextDueDate : null,
        };
      })
      .filter((row) => row.date && row.vaccineName && row.batchNumber);
  }

  const clinicalMutation = useApiMutation({
    mutationFn: ({ recordId }: { recordId: string }) =>
      apiFetch(`/api/medical-records/${encodeURIComponent(recordId)}/clinical`, {
        method: 'PATCH',
        body: {
          chiefComplaint: clinicalForm.chiefComplaint.trim() || null,
          systolicBp: numberOrNull(clinicalForm.systolicBp),
          diastolicBp: numberOrNull(clinicalForm.diastolicBp),
          pulse: numberOrNull(clinicalForm.pulse),
          temperatureC: numberOrNull(clinicalForm.temperatureC),
          spo2: numberOrNull(clinicalForm.spo2),
          heightCm: numberOrNull(clinicalForm.heightCm),
          weightKg: numberOrNull(clinicalForm.weightKg),
          diagnosisCode: clinicalForm.diagnosisCode.trim() || null,
          diagnosis: clinicalForm.diagnosis.trim() || null,
          treatmentPlan: clinicalForm.treatmentPlan.trim() || null,
          allergies: listOrNull(clinicalForm.allergies),
          adverseReactions: listOrNull(clinicalForm.adverseReactions),
          medicationHistory: listOrNull(clinicalForm.medicationHistory),
          familyHistory: {
            diabetes: clinicalForm.familyDiabetes,
            hypertension: clinicalForm.familyHypertension,
            cancer: clinicalForm.familyCancer,
            cardiac: clinicalForm.familyCardiac,
          },
          vaccinations: parseVaccinations(clinicalForm.vaccinations),
        },
      }),
    error: {
      title: 'Could not save clinical details',
      fallback: 'Failed to save clinical details',
    },
    invalidate: ['medical-records'],
    onSuccess: () => {
      editingRecordId.value = null;
      toast.add({
        color: 'success',
        title: 'Clinical details saved',
        description: 'Vitals and encounter details were updated.',
      });
    },
  });

  function hasClinicalData(record: MedicalRecordDto) {
    return Boolean(
      record.chiefComplaint ||
      record.systolicBp ||
      record.pulse ||
      record.temperatureC ||
      record.spo2 ||
      record.diagnosisCode ||
      record.diagnosis ||
      record.treatmentPlan ||
      record.allergies.length ||
      record.medicationHistory.length ||
      record.vaccinations.length,
    );
  }

  function familyFlags(record: MedicalRecordDto) {
    if (!record.familyHistory) return [];
    return Object.entries(record.familyHistory)
      .filter(([, value]) => value)
      .map(([key]) => key);
  }

  const attachmentFile = ref<File | null>(null);
  const attachmentInput = ref<HTMLInputElement | null>(null);

  const attachmentMutation = useApiMutation({
    mutationFn: ({ recordId }: { recordId: string }) => {
      const form = new FormData();
      form.set('file', attachmentFile.value as File);
      return apiFetch(`/api/medical-records/${encodeURIComponent(recordId)}/attachments`, {
        method: 'POST',
        body: form,
      });
    },
    error: {
      title: 'Could not upload attachment',
      fallback: 'Failed to upload attachment',
    },
    invalidate: ['medical-records'],
    onSuccess: () => {
      attachmentFile.value = null;
      if (attachmentInput.value) attachmentInput.value.value = '';
      toast.add({
        color: 'success',
        title: 'Attachment uploaded',
        description: 'The file was stored with the medical record.',
      });
    },
  });

  function attachmentDownload(recordId: string, attachmentId: string) {
    return `/api/medical-records/${encodeURIComponent(recordId)}/attachments/${encodeURIComponent(attachmentId)}`;
  }

  function formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  const prescriptionsQuery = useQuery(
    prescriptionsQueryOptions({
      enabled: computed(() => props.canReadRecords && props.patient !== null),
    }),
  );

  const prescriptionRecord = ref<MedicalRecordDto | null>(null);

  function prescriptionsFor(recordId: string) {
    return (prescriptionsQuery.data.value?.prescriptions ?? []).filter(
      (prescription) => prescription.recordId === recordId,
    );
  }

  function statusColor(status: string) {
    if (status === 'dispensed') return 'success' as const;
    if (status === 'verified') return 'info' as const;
    if (status === 'cancelled') return 'error' as const;
    return 'warning' as const;
  }

  const labOrdersQuery = useQuery(
    labOrdersQueryOptions({
      enabled: computed(() => props.canReadRecords && props.patient !== null),
    }),
  );

  const labOrderRecord = ref<MedicalRecordDto | null>(null);

  function labOrdersFor(recordId: string) {
    return (labOrdersQuery.data.value?.orders ?? []).filter((order) => order.recordId === recordId);
  }

  function labStatusColor(status: string) {
    if (status === 'approved') return 'success' as const;
    if (status === 'rejected') return 'error' as const;
    if (status === 'result_submitted') return 'info' as const;
    return 'neutral' as const;
  }

  function flagColor(flag: string | null) {
    if (flag === 'low' || flag === 'high') return 'error' as const;
    return 'success' as const;
  }
</script>

<template>
  <USlideover
    :open="patient !== null"
    :title="patient ? `Medical record · ${patient.name}` : 'Medical record'"
    :description="patient ? `${patient.mrn} · ${patient.hospitalName}` : undefined"
    :ui="{ content: 'sm:max-w-2xl' }"
    @update:open="
      (open) => {
        if (!open) emit('close');
      }
    "
  >
    <template #body>
      <div v-if="patient" class="space-y-4">
        <UAlert
          v-if="recordsError"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Could not load medical records"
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
          Loading medical records…
        </p>

        <UEmpty
          v-else-if="!recordsQuery.data.value?.records.length"
          icon="i-lucide-clipboard-list"
          title="No medical records yet"
          description="A record is created when the assigned doctor starts a confirmed encounter."
        />

        <div v-else class="space-y-4">
          <UCard
            v-for="record in recordsQuery.data.value.records"
            :key="record.id"
            :ui="{ body: 'space-y-3 p-4' }"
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
              v-if="hasClinicalData(record)"
              class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4"
            >
              <div v-if="record.systolicBp || record.diastolicBp">
                <dt class="text-xs text-muted">Blood pressure</dt>
                <dd class="font-medium">
                  {{ record.systolicBp ?? '—' }}/{{ record.diastolicBp ?? '—' }} mmHg
                </dd>
              </div>
              <div v-if="record.pulse">
                <dt class="text-xs text-muted">Pulse</dt>
                <dd class="font-medium">{{ record.pulse }} bpm</dd>
              </div>
              <div v-if="record.temperatureC">
                <dt class="text-xs text-muted">Temperature</dt>
                <dd class="font-medium">{{ record.temperatureC }} °C</dd>
              </div>
              <div v-if="record.spo2">
                <dt class="text-xs text-muted">SpO2</dt>
                <dd class="font-medium">{{ record.spo2 }}%</dd>
              </div>
              <div v-if="record.heightCm || record.weightKg">
                <dt class="text-xs text-muted">Height / weight</dt>
                <dd class="font-medium">
                  {{ record.heightCm ?? '—' }} cm · {{ record.weightKg ?? '—' }} kg
                </dd>
              </div>
              <div v-if="record.bmi">
                <dt class="text-xs text-muted">BMI</dt>
                <dd class="font-medium">{{ record.bmi }}</dd>
              </div>
              <div v-if="record.diagnosisCode" class="col-span-2">
                <dt class="text-xs text-muted">Diagnosis code</dt>
                <dd class="font-medium">{{ record.diagnosisCode }}</dd>
              </div>
            </dl>

            <div v-if="record.chiefComplaint" class="text-sm">
              <p class="text-xs text-muted">Chief complaint</p>
              <p class="whitespace-pre-wrap">{{ record.chiefComplaint }}</p>
            </div>
            <div v-if="record.diagnosis" class="text-sm">
              <p class="text-xs text-muted">Diagnosis</p>
              <p class="whitespace-pre-wrap">{{ record.diagnosis }}</p>
            </div>
            <div v-if="record.treatmentPlan" class="text-sm">
              <p class="text-xs text-muted">Treatment plan</p>
              <p class="whitespace-pre-wrap">{{ record.treatmentPlan }}</p>
            </div>
            <div v-if="record.allergies.length" class="text-sm">
              <p class="text-xs text-muted">Allergies</p>
              <div class="mt-1 flex flex-wrap gap-1">
                <UBadge
                  v-for="allergy in record.allergies"
                  :key="allergy"
                  color="error"
                  variant="subtle"
                  :label="allergy"
                />
              </div>
            </div>
            <div v-if="record.adverseReactions.length" class="text-sm">
              <p class="text-xs text-muted">Adverse drug reactions</p>
              <p>{{ record.adverseReactions.join(', ') }}</p>
            </div>
            <div v-if="record.medicationHistory.length" class="text-sm">
              <p class="text-xs text-muted">Medication history</p>
              <p>{{ record.medicationHistory.join(', ') }}</p>
            </div>
            <div v-if="familyFlags(record).length" class="text-sm">
              <p class="text-xs text-muted">Family history</p>
              <p class="capitalize">{{ familyFlags(record).join(', ') }}</p>
            </div>
            <div v-if="record.vaccinations.length" class="text-sm">
              <p class="text-xs text-muted">Vaccinations</p>
              <ul class="mt-1 space-y-1">
                <li v-for="(vaccination, index) in record.vaccinations" :key="index">
                  {{ vaccination.vaccineName }} · {{ vaccination.date }} · batch
                  {{ vaccination.batchNumber }}
                  <span v-if="vaccination.nextDueDate" class="text-muted"
                    >(next due {{ vaccination.nextDueDate }})</span
                  >
                </li>
              </ul>
            </div>
            <p v-if="record.clinicalUpdatedAt" class="text-xs text-muted">
              Clinical details updated {{ formatDateTime(record.clinicalUpdatedAt) }}
              <span v-if="record.clinicalUpdatedByName">by {{ record.clinicalUpdatedByName }}</span>
            </p>

            <UButton
              v-if="canEditClinical(record) && editingRecordId !== record.id"
              size="xs"
              variant="soft"
              icon="i-lucide-stethoscope"
              label="Edit clinical details"
              @click="openClinicalEditor(record)"
            />

            <UForm
              v-if="canEditClinical(record) && editingRecordId === record.id"
              :state="clinicalForm"
              class="space-y-3 border-t border-default pt-3"
              @submit="clinicalMutation.mutate({ recordId: record.id })"
            >
              <UFormField name="chiefComplaint" label="Chief complaint">
                <UTextarea v-model="clinicalForm.chiefComplaint" :rows="2" class="w-full" />
              </UFormField>
              <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <UFormField name="systolicBp" label="Systolic (mmHg)">
                  <UInput v-model="clinicalForm.systolicBp" type="number" class="w-full" />
                </UFormField>
                <UFormField name="diastolicBp" label="Diastolic (mmHg)">
                  <UInput v-model="clinicalForm.diastolicBp" type="number" class="w-full" />
                </UFormField>
                <UFormField name="pulse" label="Pulse (bpm)">
                  <UInput v-model="clinicalForm.pulse" type="number" class="w-full" />
                </UFormField>
                <UFormField name="temperatureC" label="Temp (°C)">
                  <UInput
                    v-model="clinicalForm.temperatureC"
                    type="number"
                    step="0.1"
                    class="w-full"
                  />
                </UFormField>
                <UFormField name="spo2" label="SpO2 (%)">
                  <UInput v-model="clinicalForm.spo2" type="number" class="w-full" />
                </UFormField>
                <UFormField name="heightCm" label="Height (cm)">
                  <UInput v-model="clinicalForm.heightCm" type="number" class="w-full" />
                </UFormField>
                <UFormField name="weightKg" label="Weight (kg)">
                  <UInput v-model="clinicalForm.weightKg" type="number" step="0.1" class="w-full" />
                </UFormField>
                <UFormField name="diagnosisCode" label="ICD-10 code">
                  <UInput v-model="clinicalForm.diagnosisCode" placeholder="E11.9" class="w-full" />
                </UFormField>
              </div>
              <UFormField name="diagnosis" label="Diagnosis">
                <UTextarea v-model="clinicalForm.diagnosis" :rows="2" class="w-full" />
              </UFormField>
              <UFormField name="treatmentPlan" label="Treatment plan">
                <UTextarea v-model="clinicalForm.treatmentPlan" :rows="2" class="w-full" />
              </UFormField>
              <UFormField name="allergies" label="Allergies" description="Comma-separated.">
                <UInput v-model="clinicalForm.allergies" class="w-full" />
              </UFormField>
              <UFormField
                name="adverseReactions"
                label="Adverse drug reactions"
                description="Comma-separated."
              >
                <UInput v-model="clinicalForm.adverseReactions" class="w-full" />
              </UFormField>
              <UFormField
                name="medicationHistory"
                label="Medication history"
                description="Comma-separated."
              >
                <UInput v-model="clinicalForm.medicationHistory" class="w-full" />
              </UFormField>
              <UFormField
                name="vaccinations"
                label="Vaccinations"
                description="One per line: date | vaccine | batch | next due (optional)."
              >
                <UTextarea
                  v-model="clinicalForm.vaccinations"
                  :rows="2"
                  class="w-full"
                  placeholder="2026-01-15 | Influenza | FL26-01 | 2027-01-15"
                />
              </UFormField>
              <div>
                <p class="mb-1 text-sm font-medium">Family history</p>
                <div class="flex flex-wrap gap-4">
                  <UCheckbox v-model="clinicalForm.familyDiabetes" label="Diabetes" />
                  <UCheckbox v-model="clinicalForm.familyHypertension" label="Hypertension" />
                  <UCheckbox v-model="clinicalForm.familyCancer" label="Cancer" />
                  <UCheckbox v-model="clinicalForm.familyCardiac" label="Cardiac" />
                </div>
              </div>
              <div class="flex justify-end gap-2">
                <UButton
                  type="button"
                  color="neutral"
                  variant="ghost"
                  label="Cancel"
                  @click="editingRecordId = null"
                />
                <UButton
                  type="submit"
                  label="Save clinical details"
                  icon="i-lucide-save"
                  :loading="clinicalMutation.isPending.value"
                />
              </div>
            </UForm>

            <div v-if="record.attachments.length" class="border-t border-default pt-3">
              <p class="mb-2 text-sm font-medium">Attachments</p>
              <ul class="space-y-1 text-sm">
                <li
                  v-for="attachment in record.attachments"
                  :key="attachment.id"
                  class="flex items-center justify-between gap-2"
                >
                  <span class="truncate"
                    >{{ attachment.fileName }}
                    <span class="text-muted">({{ formatBytes(attachment.sizeBytes) }})</span></span
                  >
                  <UButton
                    size="xs"
                    variant="ghost"
                    icon="i-lucide-download"
                    :to="attachmentDownload(record.id, attachment.id)"
                    target="_blank"
                    external
                    aria-label="Download attachment"
                  />
                </li>
              </ul>
            </div>

            <div
              v-if="canEditClinical(record)"
              class="flex flex-wrap items-center gap-2 border-t border-default pt-3"
            >
              <input
                ref="attachmentInput"
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                class="max-w-full text-sm"
                @change="
                  (event) =>
                    (attachmentFile = (event.target as HTMLInputElement).files?.[0] ?? null)
                "
              />
              <UButton
                size="sm"
                variant="soft"
                icon="i-lucide-upload"
                label="Upload attachment"
                :loading="attachmentMutation.isPending.value"
                :disabled="!attachmentFile"
                @click="attachmentMutation.mutate({ recordId: record.id })"
              />
            </div>

            <div class="border-t border-default pt-3">
              <div class="mb-2 flex items-center justify-between">
                <p class="text-sm font-medium">Prescriptions</p>
                <UButton
                  v-if="canAddNote(record)"
                  size="xs"
                  variant="soft"
                  icon="i-lucide-pill"
                  label="New prescription"
                  @click="prescriptionRecord = record"
                />
              </div>
              <p v-if="!prescriptionsFor(record.id).length" class="text-sm text-muted">
                No prescriptions for this encounter.
              </p>
              <ul v-else class="space-y-2">
                <li
                  v-for="prescription in prescriptionsFor(record.id)"
                  :key="prescription.id"
                  class="rounded-md border border-default p-3"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-sm font-medium">
                      {{ prescription.items.map((item) => item.medicineName).join(', ') }}
                    </span>
                    <div class="flex items-center gap-2">
                      <UBadge
                        :label="prescription.status"
                        :color="statusColor(prescription.status)"
                        variant="subtle"
                        class="capitalize"
                      />
                      <UButton
                        size="xs"
                        variant="ghost"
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
                      {{ item.durationDays }} day(s) · qty {{ item.quantity }}
                    </li>
                  </ul>
                </li>
              </ul>
            </div>

            <div class="border-t border-default pt-3">
              <div class="mb-2 flex items-center justify-between">
                <p class="text-sm font-medium">Lab orders</p>
                <UButton
                  v-if="canAddNote(record)"
                  size="xs"
                  variant="soft"
                  icon="i-lucide-flask-conical"
                  label="New lab order"
                  @click="labOrderRecord = record"
                />
              </div>
              <p v-if="!labOrdersFor(record.id).length" class="text-sm text-muted">
                No lab orders for this encounter.
              </p>
              <ul v-else class="space-y-2">
                <li
                  v-for="order in labOrdersFor(record.id)"
                  :key="order.id"
                  class="rounded-md border border-default p-3"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-sm font-medium">
                      {{ order.items.map((item) => item.testName).join(', ') }}
                    </span>
                    <div class="flex items-center gap-2">
                      <UBadge
                        :label="order.status.replaceAll('_', ' ')"
                        :color="labStatusColor(order.status)"
                        variant="subtle"
                        class="capitalize"
                      />
                      <UButton
                        v-if="order.hasReport"
                        size="xs"
                        variant="ghost"
                        icon="i-lucide-file-down"
                        label="Report"
                        :to="`/api/lab-orders/${encodeURIComponent(order.id)}/report`"
                        target="_blank"
                        external
                      />
                    </div>
                  </div>
                  <ul class="mt-1 text-sm text-muted">
                    <li v-for="item in order.items" :key="item.id">
                      {{ item.testName }}:
                      <span v-if="item.resultValue !== null">
                        {{ item.resultValue }} {{ item.unit }}
                        <UBadge
                          v-if="item.resultFlag"
                          :label="item.resultFlag"
                          :color="flagColor(item.resultFlag)"
                          variant="subtle"
                          size="sm"
                        />
                        <span v-if="item.referenceMin !== null || item.referenceMax !== null">
                          (ref {{ item.referenceMin ?? '—' }}–{{ item.referenceMax ?? '—' }})
                        </span>
                      </span>
                      <span v-else>pending</span>
                    </li>
                  </ul>
                  <p v-if="order.rejectionNote" class="mt-1 text-sm text-error">
                    Rejected: {{ order.rejectionNote }}
                  </p>
                </li>
              </ul>
            </div>

            <p v-if="!record.entries.length" class="text-sm text-muted">
              No notes recorded for this encounter.
            </p>
            <ul v-else class="space-y-3">
              <li
                v-for="entry in record.entries"
                :key="entry.id"
                class="rounded-md border border-default p-3"
              >
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span class="font-medium text-default">{{ entry.authorName }}</span>
                  <span>{{ formatDateTime(entry.createdAt) }}</span>
                </div>
                <p class="mt-2 text-sm whitespace-pre-wrap text-default">
                  {{ entry.content }}
                </p>
              </li>
            </ul>

            <div v-if="canAddNote(record)" class="border-t border-default pt-3">
              <UForm
                :schema="createMedicalRecordEntrySchema"
                :state="noteForm"
                class="space-y-2"
                @submit="saveNote(record.id)"
              >
                <UFormField
                  name="content"
                  label="Clinical note"
                  description="Notes are permanent and cannot be edited or deleted."
                  required
                >
                  <UTextarea
                    v-model="noteForm.content"
                    :rows="3"
                    placeholder="Add a clinical note…"
                    class="w-full"
                  />
                </UFormField>
                <div class="flex justify-end">
                  <UButton
                    type="submit"
                    label="Save note"
                    icon="i-lucide-save"
                    size="xs"
                    :loading="noteMutation.isPending.value"
                    :disabled="!noteForm.content.trim()"
                  />
                </div>
              </UForm>
            </div>
          </UCard>
        </div>
      </div>
    </template>
  </USlideover>
  <PrescriptionEditorSlideover :record="prescriptionRecord" @close="prescriptionRecord = null" />
  <LabOrderEditorSlideover :record="labOrderRecord" @close="labOrderRecord = null" />
</template>
