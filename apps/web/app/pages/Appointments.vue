<script setup lang="ts">
  import { useQuery, useQueryClient } from '@tanstack/vue-query';
  import AppointmentBooking from '~/components/AppointmentBooking.vue';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { doctorsQueryOptions, patientsQueryOptions } from '~/utils/queries';

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['patient', 'receptionist', 'doctor'],
    path: '/appointments',
  });

  interface Appointment {
    id: string;
    doctorId: string;
    patientId: string;
    departmentId: string;
    startsAt: string;
    endsAt: string;
    status: 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';
    isEmergency: boolean;
  }

  const { user } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const canBook = computed(() => ['patient', 'receptionist'].includes(user.value?.role ?? ''));
  const appointmentsQuery = useQuery(() => ({
    queryKey: ['appointments', 'list'],
    queryFn: () => apiFetch<{ appointments: Appointment[] }>('/api/appointments'),
    enabled: Boolean(user.value),
  }));
  const doctorsQuery = useQuery(doctorsQueryOptions({ enabled: computed(() => !!user.value) }));
  const patientsQuery = useQuery(
    patientsQueryOptions({
      enabled: computed(() => !!user.value && user.value.role !== 'patient'),
    }),
  );
  const currentDoctorId = computed(
    () =>
      doctorsQuery.data.value?.doctors.find((doctor) => doctor.userId === user.value?.id)?.id ??
      null,
  );
  function isAssignedDoctor(appointment: Appointment) {
    return user.value?.role === 'doctor' && currentDoctorId.value === appointment.doctorId;
  }
  const error = ref('');
  const updating = ref('');
  function actions(appointment: Appointment): Appointment['status'][] {
    if (user.value?.role === 'patient') {
      return ['pending', 'confirmed'].includes(appointment.status) &&
        new Date(appointment.startsAt).getTime() > Date.now()
        ? ['cancelled']
        : [];
    }
    const next: Partial<Record<Appointment['status'], Appointment['status'][]>> = {
      pending: ['confirmed', 'cancelled', 'no_show'],
      confirmed: ['cancelled', 'no_show'],
      in_progress: ['completed', 'cancelled', 'no_show'],
    };
    return next[appointment.status] ?? [];
  }
  function label(status: Appointment['status']) {
    return status.replaceAll('_', ' ');
  }
  function doctorName(id: string) {
    return (
      doctorsQuery.data.value?.doctors.find((doctor) => doctor.id === id)?.name ??
      'Doctor unavailable'
    );
  }
  function patientName(id: string) {
    return (
      patientsQuery.data.value?.patients.find((patient) => patient.id === id)?.name ??
      'Patient unavailable'
    );
  }
  function formatUtc(value: string) {
    return (
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'UTC',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(value)) + ' UTC'
    );
  }
  async function updateStatus(appointment: Appointment, status: Appointment['status']) {
    error.value = '';
    updating.value = appointment.id;
    try {
      await apiFetch(`/api/appointments/${encodeURIComponent(appointment.id)}/status`, {
        method: 'PATCH',
        body: { status },
      });
      await queryClient.invalidateQueries({ queryKey: ['appointments'] });
    } catch (cause) {
      error.value = extractApiError(cause, 'Could not update appointment').message;
    } finally {
      updating.value = '';
    }
  }
  const starting = ref('');
  async function startEncounter(appointment: Appointment) {
    error.value = '';
    starting.value = appointment.id;
    try {
      await apiFetch(`/api/appointments/${encodeURIComponent(appointment.id)}/encounter`, {
        method: 'POST',
      });
      await queryClient.invalidateQueries({ queryKey: ['appointments'] });
      toast.add({
        color: 'success',
        title: 'Encounter started',
        description: 'The medical record is open for notes.',
      });
      await router.push({ path: '/patients', query: { patient: appointment.patientId } });
    } catch (cause) {
      error.value = extractApiError(cause, 'Could not start the encounter').message;
    } finally {
      starting.value = '';
    }
  }
</script>

<template>
  <UDashboardPanel id="appointments">
    <template #header>
      <UDashboardNavbar title="Appointments">
        <template #leading><UDashboardSidebarCollapse /></template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <div class="space-y-6">
        <AppointmentBooking v-if="canBook" />
        <UCard>
          <template #header><h2 class="font-semibold">Appointments</h2></template>
          <UAlert v-if="error" color="error" :description="error" class="mb-4" />
          <p v-if="appointmentsQuery.isPending.value" class="text-muted">Loading appointments…</p>
          <UAlert
            v-else-if="appointmentsQuery.isError.value"
            color="error"
            :description="
              extractApiError(appointmentsQuery.error.value, 'Could not load appointments').message
            "
          />
          <p v-else-if="!appointmentsQuery.data.value?.appointments.length" class="text-muted">
            No appointments yet.
          </p>
          <ul v-else class="divide-y divide-default">
            <li
              v-for="appointment in appointmentsQuery.data.value.appointments"
              :key="appointment.id"
              class="space-y-2 py-4 first:pt-0 last:pb-0"
            >
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">{{ doctorName(appointment.doctorId) }}</span>
                <span v-if="user?.role !== 'patient'" class="text-muted"
                  >· {{ patientName(appointment.patientId) }}</span
                >
                <UBadge variant="subtle" class="capitalize">{{ label(appointment.status) }}</UBadge>
                <UBadge v-if="appointment.isEmergency" color="error" variant="subtle"
                  >Emergency</UBadge
                >
              </div>
              <p class="text-sm text-muted">
                {{ formatUtc(appointment.startsAt) }} – {{ formatUtc(appointment.endsAt) }}
              </p>
              <div class="flex flex-wrap gap-2">
                <UButton
                  v-if="isAssignedDoctor(appointment) && appointment.status === 'confirmed'"
                  size="sm"
                  icon="i-lucide-stethoscope"
                  :loading="starting === appointment.id"
                  :disabled="!!starting || !!updating"
                  @click="startEncounter(appointment)"
                >
                  Start encounter
                </UButton>
                <UButton
                  v-if="
                    user?.role === 'doctor' &&
                    ['in_progress', 'completed'].includes(appointment.status)
                  "
                  size="sm"
                  variant="soft"
                  icon="i-lucide-clipboard-list"
                  :to="`/patients?patient=${appointment.patientId}`"
                >
                  Medical record
                </UButton>
                <UButton
                  v-for="status in actions(appointment)"
                  :key="status"
                  size="sm"
                  variant="outline"
                  :disabled="!!updating || !!starting"
                  class="capitalize"
                  @click="updateStatus(appointment, status)"
                >
                  {{ status === 'cancelled' ? 'Cancel' : label(status) }}
                </UButton>
              </div>
            </li>
          </ul>
        </UCard>
      </div>
    </template>
  </UDashboardPanel>
</template>
