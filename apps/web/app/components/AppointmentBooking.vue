<script setup lang="ts">
  import { useQuery, useQueryClient } from '@tanstack/vue-query';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { doctorsQueryOptions, patientsQueryOptions } from '~/utils/queries';

  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isReceptionist = computed(() => user.value?.role === 'receptionist');
  const hospitalId = computed(() => user.value?.hospitalId ?? '');
  const form = reactive({
    doctorId: '',
    departmentId: '',
    patientId: '',
    date: '',
    time: '',
    isEmergency: false,
    durationMinutes: 30,
  });
  const doctorsQuery = useQuery(
    doctorsQueryOptions({ enabled: computed(() => !!hospitalId.value) }),
  );
  const patientsQuery = useQuery(
    patientsQueryOptions({ enabled: computed(() => isReceptionist.value && !!hospitalId.value) }),
  );
  const doctors = computed(() => doctorsQuery.data.value?.doctors ?? []);
  const doctorItems = computed(() =>
    doctors.value.map((doctor) => ({ label: doctor.name, value: doctor.id })),
  );
  const departmentItems = computed(() =>
    (doctors.value.find((doctor) => doctor.id === form.doctorId)?.departments ?? []).map(
      (department) => ({ label: department.name, value: department.id }),
    ),
  );
  const patientItems = computed(() =>
    (patientsQuery.data.value?.patients ?? []).map((patient) => ({
      label: `${patient.name} (${patient.mrn})`,
      value: patient.id,
    })),
  );
  watch(
    () => form.doctorId,
    () => {
      form.departmentId = '';
    },
  );
  watch(
    () => [form.doctorId, form.departmentId, form.patientId, form.date, form.isEmergency],
    () => {
      form.time = '';
    },
  );

  const slotParams = computed(() => ({
    hospitalId: hospitalId.value,
    doctorId: form.doctorId,
    departmentId: form.departmentId,
    patientId: isReceptionist.value ? form.patientId : undefined,
    date: form.date,
  }));
  const slotsQuery = useQuery(() => ({
    queryKey: ['appointments', 'slots', slotParams.value],
    queryFn: () =>
      apiFetch<{ timeZone: string; slots: { startsAt: string; endsAt: string }[] }>(
        '/api/appointments/slots',
        { query: slotParams.value },
      ),
    enabled: Boolean(
      hospitalId.value &&
      form.doctorId &&
      form.departmentId &&
      form.date &&
      (!isReceptionist.value || form.patientId),
    ),
  }));
  const slotItems = computed(() =>
    (slotsQuery.data.value?.slots ?? []).map((slot) => {
      const time = new Intl.DateTimeFormat('en-GB', {
        timeZone: slotsQuery.data.value?.timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(new Date(slot.startsAt));
      return { label: time, value: time };
    }),
  );
  const saving = ref(false);
  const message = ref('');
  const success = ref('');
  async function book() {
    message.value = '';
    success.value = '';
    if (
      !hospitalId.value ||
      !form.doctorId ||
      !form.departmentId ||
      !form.date ||
      !form.time ||
      (isReceptionist.value && !form.patientId)
    ) {
      message.value = 'Complete all required fields.';
      return;
    }
    saving.value = true;
    try {
      await apiFetch('/api/appointments', {
        method: 'POST',
        body: {
          ...slotParams.value,
          time: form.time,
          isEmergency: form.isEmergency,
          ...(form.isEmergency ? { durationMinutes: Number(form.durationMinutes) } : {}),
        },
      });
      success.value = 'Appointment booked.';
      form.time = '';
      await queryClient.invalidateQueries({ queryKey: ['appointments'] });
    } catch (error) {
      const parsed = extractApiError(error, 'Could not book appointment');
      message.value =
        parsed.code === 'SLOT_UNAVAILABLE'
          ? 'This slot is no longer available. Choose another time.'
          : parsed.message;
      if (parsed.code === 'SLOT_UNAVAILABLE') form.time = '';
      await queryClient.invalidateQueries({ queryKey: ['appointments', 'slots'] });
    } finally {
      saving.value = false;
    }
  }
</script>

<template>
  <UCard>
    <template #header><h2 class="font-semibold">Book an appointment</h2></template>
    <form class="grid gap-4 sm:grid-cols-2" @submit.prevent="book">
      <UAlert v-if="message" class="sm:col-span-2" color="error" :description="message" />
      <UAlert v-if="success" class="sm:col-span-2" color="success" :description="success" />
      <UAlert
        v-if="doctorsQuery.isError.value || patientsQuery.isError.value"
        class="sm:col-span-2"
        color="error"
        description="Could not load booking choices."
      />
      <UFormField label="Doctor" required>
        <USelect
          v-model="form.doctorId"
          class="w-full"
          :items="doctorItems"
          placeholder="Select a doctor"
        />
      </UFormField>
      <UFormField label="Department" required>
        <USelect
          v-model="form.departmentId"
          class="w-full"
          :items="departmentItems"
          placeholder="Select a department"
        />
      </UFormField>
      <UFormField v-if="isReceptionist" label="Patient" required>
        <USelect
          v-model="form.patientId"
          class="w-full"
          :items="patientItems"
          placeholder="Select a patient"
        />
      </UFormField>
      <UFormField label="Date" required
        ><UInput v-model="form.date" class="w-full" type="date"
      /></UFormField>
      <UCheckbox
        v-if="isReceptionist"
        v-model="form.isEmergency"
        label="Emergency booking"
        class="sm:col-span-2"
      />
      <template v-if="form.isEmergency">
        <UFormField
          label="Time in hospital time zone"
          required
          :help="slotsQuery.data.value?.timeZone"
          ><UInput v-model="form.time" class="w-full" type="time"
        /></UFormField>
        <UFormField label="Duration in minutes" required
          ><UInput
            v-model.number="form.durationMinutes"
            class="w-full"
            type="number"
            min="1"
            max="1440"
        /></UFormField>
      </template>
      <UFormField v-else label="Available time" required :help="slotsQuery.data.value?.timeZone">
        <USelect
          v-model="form.time"
          class="w-full"
          :items="slotItems"
          placeholder="Select a time"
        />
        <p v-if="slotsQuery.isFetching.value" class="mt-1 text-sm text-muted">
          Loading available times…
        </p>
        <p v-else-if="slotsQuery.isError.value" class="mt-1 text-sm text-error">
          {{ extractApiError(slotsQuery.error.value).message }}
        </p>
        <p v-else-if="slotsQuery.data.value && !slotItems.length" class="mt-1 text-sm text-muted">
          No available times for this date.
        </p>
      </UFormField>
      <div class="sm:col-span-2">
        <UButton type="submit" :loading="saving">Book appointment</UButton>
      </div>
    </form>
  </UCard>
</template>
