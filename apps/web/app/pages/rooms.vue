<script setup lang="ts">
  import { ROOM_TYPES, type RoomType } from '@medcore/shared/constants';
  import type { BedDto, RoomDto } from '@medcore/shared/types';
  import { useQuery } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatInr } from '~/utils/billing';
  import { formatDateTime } from '~/utils/dates';
  import {
    bedsQueryOptions,
    departmentsQueryOptions,
    patientsQueryOptions,
    roomsQueryOptions,
  } from '~/utils/queries';

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['hospital-admin', 'nurse', 'doctor', 'receptionist'],
    path: '/rooms',
  });

  const { suspense: authSuspense, user } = useAuth();
  const toast = useToast();
  const isAdmin = computed(() => user.value?.role === 'hospital-admin');
  const canAdmit = computed(() => ['nurse', 'hospital-admin'].includes(user.value?.role ?? ''));

  const roomsQuery = useQuery(roomsQueryOptions());
  const bedsQuery = useQuery(bedsQueryOptions());
  const patientsQuery = useQuery(patientsQueryOptions());
  const departmentsQuery = useQuery(
    departmentsQueryOptions({
      hospitalId: computed(() => user.value?.hospitalId ?? undefined),
    }),
  );

  onServerPrefetch(async () => {
    await authSuspense();
    await Promise.all([roomsQuery.suspense(), bedsQuery.suspense()]);
  });

  const rooms = computed(() => roomsQuery.data.value?.rooms ?? []);
  const beds = computed(() => bedsQuery.data.value?.beds ?? []);
  const occupiedCount = computed(
    () => beds.value.filter((bed) => bed.status === 'occupied').length,
  );
  const availableCount = computed(
    () => beds.value.filter((bed) => bed.status === 'available').length,
  );

  const errorMessage = computed(() =>
    roomsQuery.error.value
      ? extractApiError(roomsQuery.error.value, 'Could not load rooms').message
      : null,
  );

  const roomTypeLabels: Record<RoomType, string> = {
    general: 'General',
    icu: 'ICU',
    private: 'Private',
    emergency: 'Emergency',
    other: 'Other',
  };

  function bedsInRoom(roomId: string) {
    return beds.value.filter((bed) => bed.roomId === roomId);
  }

  function bedStatusColor(status: BedDto['status']) {
    if (status === 'available') return 'success' as const;
    if (status === 'occupied') return 'warning' as const;
    return 'neutral' as const;
  }

  const roomOpen = ref(false);
  const roomForm = reactive({
    name: '',
    roomType: 'general' as RoomType,
    departmentId: '',
    dailyRateMinor: '0',
  });

  const createRoomMutation = useApiMutation({
    mutationFn: () =>
      apiFetch('/api/rooms', {
        method: 'POST',
        body: {
          name: roomForm.name.trim(),
          roomType: roomForm.roomType,
          departmentId: roomForm.departmentId || null,
          dailyRateMinor: Number(roomForm.dailyRateMinor) || 0,
        },
      }),
    error: { title: 'Could not create room', fallback: 'Room creation failed' },
    invalidate: ['rooms'],
    onSuccess: () => {
      roomOpen.value = false;
      roomForm.name = '';
      toast.add({ color: 'success', title: 'Room created' });
    },
  });

  const bedRoom = shallowRef<RoomDto | null>(null);
  const bedLabel = ref('');

  const createBedMutation = useApiMutation({
    mutationFn: () =>
      apiFetch(`/api/rooms/${encodeURIComponent(bedRoom.value!.id)}/beds`, {
        method: 'POST',
        body: { label: bedLabel.value.trim() },
      }),
    error: { title: 'Could not add bed', fallback: 'Bed creation failed' },
    invalidateMany: [['beds'], ['rooms']],
    onSuccess: () => {
      bedLabel.value = '';
      toast.add({ color: 'success', title: 'Bed added' });
    },
  });

  const admitBed = shallowRef<BedDto | null>(null);
  const admitPatientId = ref('');
  const patientOptions = computed(() =>
    (patientsQuery.data.value?.patients ?? []).map((patient) => ({
      label: `${patient.name} (${patient.mrn})`,
      value: patient.id,
    })),
  );

  const admitMutation = useApiMutation({
    mutationFn: () =>
      apiFetch(`/api/beds/${encodeURIComponent(admitBed.value!.id)}/admit`, {
        method: 'POST',
        body: { patientId: admitPatientId.value },
      }),
    error: { title: 'Could not admit patient', fallback: 'Admission failed' },
    invalidateMany: [['beds'], ['rooms']],
    onSuccess: () => {
      admitBed.value = null;
      admitPatientId.value = '';
      toast.add({ color: 'success', title: 'Patient admitted to bed' });
    },
  });

  const dischargeMutation = useApiMutation({
    mutationFn: (bedId: string) =>
      apiFetch(`/api/beds/${encodeURIComponent(bedId)}/discharge`, { method: 'POST' }),
    error: { title: 'Could not discharge patient', fallback: 'Discharge failed' },
    invalidateMany: [['beds'], ['rooms']],
    onSuccess: () => toast.add({ color: 'success', title: 'Patient discharged' }),
  });

  const departmentOptions = computed(() => [
    { label: 'No department', value: '' },
    ...(departmentsQuery.data.value?.departments ?? []).map((department) => ({
      label: department.name,
      value: department.id,
    })),
  ]);
</script>

<template>
  <UDashboardPanel id="rooms">
    <template #header>
      <UDashboardNavbar title="Rooms & beds">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            aria-label="Refresh rooms"
            :loading="roomsQuery.isFetching.value"
            @click="roomsQuery.refetch()"
          />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="mx-auto max-w-6xl space-y-6">
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          :title="errorMessage"
        />

        <section aria-label="Bed occupancy" class="grid gap-4 sm:grid-cols-3">
          <UCard>
            <p class="text-sm text-muted">Rooms</p>
            <p class="text-2xl font-semibold">{{ rooms.length }}</p>
          </UCard>
          <UCard>
            <p class="text-sm text-muted">Occupied beds</p>
            <p class="text-2xl font-semibold">{{ occupiedCount }}</p>
          </UCard>
          <UCard>
            <p class="text-sm text-muted">Available beds</p>
            <p class="text-2xl font-semibold">{{ availableCount }}</p>
          </UCard>
        </section>

        <div class="flex justify-end">
          <UButton v-if="isAdmin" label="New room" icon="i-lucide-plus" @click="roomOpen = true" />
        </div>

        <p v-if="roomsQuery.isPending.value" class="text-muted">Loading rooms…</p>
        <UEmpty
          v-else-if="!rooms.length"
          icon="i-lucide-bed-double"
          title="No rooms yet"
          description="Hospital admins can add rooms and beds here."
        />

        <div v-else class="grid gap-4 md:grid-cols-2">
          <UCard v-for="room in rooms" :key="room.id">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <div>
                  <p class="font-semibold">{{ room.name }}</p>
                  <p class="text-xs text-muted capitalize">
                    {{ roomTypeLabels[room.roomType] }}
                    <span v-if="room.departmentName">· {{ room.departmentName }}</span>
                    · {{ formatInr(room.dailyRateMinor) }}/day
                  </p>
                </div>
                <UBadge
                  color="neutral"
                  variant="subtle"
                  :label="`${room.occupiedCount}/${room.bedCount} occupied`"
                />
              </div>
            </template>

            <ul v-if="bedsInRoom(room.id).length" class="space-y-2">
              <li
                v-for="bed in bedsInRoom(room.id)"
                :key="bed.id"
                class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-default p-2 text-sm"
              >
                <span>
                  <span class="font-medium">{{ bed.label }}</span>
                  <span v-if="bed.currentPatientName" class="text-muted">
                    · {{ bed.currentPatientName }} ({{ bed.currentPatientMrn }})
                    <span v-if="bed.admittedAt">since {{ formatDateTime(bed.admittedAt) }}</span>
                  </span>
                </span>
                <span class="flex items-center gap-1">
                  <UBadge
                    :label="bed.status"
                    :color="bedStatusColor(bed.status)"
                    variant="subtle"
                    class="capitalize"
                  />
                  <UButton
                    v-if="canAdmit && bed.status === 'available'"
                    size="xs"
                    variant="soft"
                    label="Admit"
                    @click="admitBed = bed"
                  />
                  <UButton
                    v-if="canAdmit && bed.status === 'occupied'"
                    size="xs"
                    color="success"
                    variant="soft"
                    label="Discharge"
                    :loading="dischargeMutation.isPending.value"
                    @click="dischargeMutation.mutate(bed.id)"
                  />
                </span>
              </li>
            </ul>
            <p v-else class="text-sm text-muted">No beds in this room yet.</p>

            <template v-if="isAdmin" #footer>
              <form
                class="flex gap-2"
                @submit.prevent="
                  bedRoom = room;
                  createBedMutation.mutate(undefined);
                "
              >
                <UInput
                  :model-value="bedRoom?.id === room.id ? bedLabel : ''"
                  placeholder="Bed label, e.g. B1"
                  class="flex-1"
                  @update:model-value="
                    (value) => {
                      bedRoom = room;
                      bedLabel = String(value);
                    }
                  "
                />
                <UButton
                  type="submit"
                  size="sm"
                  variant="soft"
                  icon="i-lucide-plus"
                  label="Add bed"
                  :loading="createBedMutation.isPending.value"
                />
              </form>
            </template>
          </UCard>
        </div>
      </div>

      <USlideover v-model:open="roomOpen" title="New room">
        <template #body>
          <form class="space-y-3" @submit.prevent="createRoomMutation.mutate(undefined)">
            <UFormField label="Name" required>
              <UInput v-model="roomForm.name" class="w-full" required />
            </UFormField>
            <UFormField label="Type">
              <USelect
                v-model="roomForm.roomType"
                :items="ROOM_TYPES.map((type) => ({ label: roomTypeLabels[type], value: type }))"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Department">
              <USelect v-model="roomForm.departmentId" :items="departmentOptions" class="w-full" />
            </UFormField>
            <UFormField label="Daily rate (paise)">
              <UInput v-model="roomForm.dailyRateMinor" type="number" min="0" class="w-full" />
            </UFormField>
            <div class="flex justify-end gap-2">
              <UButton
                type="button"
                color="neutral"
                variant="ghost"
                label="Cancel"
                @click="roomOpen = false"
              />
              <UButton
                type="submit"
                label="Create room"
                :loading="createRoomMutation.isPending.value"
              />
            </div>
          </form>
        </template>
      </USlideover>

      <USlideover
        :open="admitBed !== null"
        :title="admitBed ? `Admit to ${admitBed.roomName} · ${admitBed.label}` : 'Admit patient'"
        @update:open="
          (open) => {
            if (!open) admitBed = null;
          }
        "
      >
        <template #body>
          <form v-if="admitBed" class="space-y-3" @submit.prevent="admitMutation.mutate(undefined)">
            <UFormField label="Patient" required>
              <USelect
                v-model="admitPatientId"
                :items="patientOptions"
                placeholder="Select patient"
                class="w-full"
              />
            </UFormField>
            <div class="flex justify-end gap-2">
              <UButton
                type="button"
                color="neutral"
                variant="ghost"
                label="Cancel"
                @click="admitBed = null"
              />
              <UButton
                type="submit"
                label="Admit"
                :loading="admitMutation.isPending.value"
                :disabled="!admitPatientId"
              />
            </div>
          </form>
        </template>
      </USlideover>
    </template>
  </UDashboardPanel>
</template>
