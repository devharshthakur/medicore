<script setup lang="ts">
  import type { AppRole } from '@medcore/shared/constants';
  import type { ButtonProps } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import { useAuth } from '~/composables/useAuth';
  import { formatInr } from '~/utils/billing';
  import { formatDateTime } from '~/utils/dates';
  import {
    adminHospitalsQueryOptions,
    analyticsOverviewQueryOptions,
    appointmentsQueryOptions,
    auditEntriesQueryOptions,
    bedsQueryOptions,
    globalSearchQueryOptions,
    invitationsQueryOptions,
    labOrdersQueryOptions,
    medicinesQueryOptions,
    prescriptionsQueryOptions,
    roomsQueryOptions,
    sessionsQueryOptions,
    usersQueryOptions,
  } from '~/utils/queries';
  import { ROLE_META, roleAllows } from '~/utils/roles';

  definePageMeta({
    layout: 'dashboard',
    middleware: 'auth',
    path: '/dashboard',
  });

  const { user, suspense: authSuspense, isSuperAdmin, hasRole } = useAuth();

  const roleMeta = computed(() => (user.value ? ROLE_META[user.value.role] : null));
  const canManageInvitations = hasRole('super-admin', 'hospital-admin', 'receptionist');
  const canListUsers = hasRole('super-admin', 'hospital-admin');

  const hospitalsQuery = useQuery(adminHospitalsQueryOptions(isSuperAdmin));
  const invitationsQuery = useQuery(invitationsQueryOptions({ enabled: canManageInvitations }));
  const usersQuery = useQuery(usersQueryOptions({ enabled: canListUsers }));
  const sessionsQuery = useQuery(sessionsQueryOptions(() => user.value !== null));

  const globalSearchTerm = shallowRef('');

  const isDoctor = computed(() => user.value?.role === 'doctor');
  const isHospitalAdmin = computed(() => user.value?.role === 'hospital-admin');
  const isAccountant = computed(() => user.value?.role === 'accountant');
  const isNurse = computed(() => user.value?.role === 'nurse');
  const isLab = computed(() => user.value?.role === 'lab-technician');
  const isPharmacist = computed(() => user.value?.role === 'pharmacist');
  const isPatient = computed(() => user.value?.role === 'patient');
  const canAnalytics = computed(() => isHospitalAdmin.value || isAccountant.value);
  const canAudit = computed(() => isHospitalAdmin.value || isSuperAdmin.value);

  const analyticsTo = computed(() => new Date().toLocaleDateString('en-CA'));
  const analyticsFrom = computed(() => {
    const date = new Date();
    date.setDate(date.getDate() - 6);
    return date.toLocaleDateString('en-CA');
  });
  const analyticsQuery = useQuery(
    analyticsOverviewQueryOptions({
      from: analyticsFrom,
      to: analyticsTo,
      hospitalId: computed(() => user.value?.hospitalId ?? undefined),
      enabled: canAnalytics,
    }),
  );
  const analytics = computed(() => analyticsQuery.data.value ?? null);

  const auditQuery = useQuery(
    auditEntriesQueryOptions({
      hospitalId: computed(() => user.value?.hospitalId ?? undefined),
      enabled: canAudit,
    }),
  );

  const appointmentsQuery = useQuery(
    appointmentsQueryOptions(computed(() => Boolean(user.value) && isDoctor.value)),
  );
  const todayKey = computed(() => new Date().toLocaleDateString('en-CA'));
  const todaysAppointments = computed(() =>
    (appointmentsQuery.data.value?.appointments ?? [])
      .filter((a) => new Date(a.startsAt).toLocaleDateString('en-CA') === todayKey.value)
      .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt)),
  );
  const upcomingFollowUps = computed(() => {
    const now = Date.now();
    const horizon = now + 14 * 86_400_000;
    return (appointmentsQuery.data.value?.appointments ?? [])
      .filter((a) => {
        const t = +new Date(a.startsAt);
        return t > now && t <= horizon && ['pending', 'confirmed'].includes(a.status);
      })
      .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))
      .slice(0, 8);
  });

  const pendingLabQuery = useQuery(
    labOrdersQueryOptions({
      status: 'result_submitted',
      enabled: computed(() => isDoctor.value || isLab.value || isHospitalAdmin.value),
    }),
  );
  const recentPrescriptionsQuery = useQuery(prescriptionsQueryOptions({ enabled: isDoctor }));
  const recentPrescriptions = computed(() =>
    (recentPrescriptionsQuery.data.value?.prescriptions ?? []).slice(0, 5),
  );

  const roomsQuery = useQuery(roomsQueryOptions(isHospitalAdmin));
  const bedsQuery = useQuery(
    bedsQueryOptions({ enabled: computed(() => isHospitalAdmin.value || isNurse.value) }),
  );
  const deptOccupancy = computed(() => {
    const byDept = new Map<string, { total: number; occupied: number }>();
    for (const bed of bedsQuery.data.value?.beds ?? []) {
      const room = (roomsQuery.data.value?.rooms ?? []).find((r) => r.id === bed.roomId);
      const dept = room?.departmentName ?? room?.name ?? 'Unassigned';
      const entry = byDept.get(dept) ?? { total: 0, occupied: 0 };
      entry.total += 1;
      if (bed.status === 'occupied') entry.occupied += 1;
      byDept.set(dept, entry);
    }
    return [...byDept.entries()].map(([name, v]) => ({ name, ...v }));
  });

  const lowStockQuery = useQuery(
    medicinesQueryOptions({
      enabled: computed(() => isPharmacist.value),
    }),
  );
  const lowStockMedicines = computed(() =>
    (lowStockQuery.data.value?.medicines ?? []).filter((m) => m.isLowStock),
  );

  const searchTerm = globalSearchTerm;
  const searchQuery = useQuery(
    globalSearchQueryOptions(searchTerm, {
      hospitalId: computed(() => user.value?.hospitalId ?? undefined),
      enabled: computed(
        () =>
          Boolean(user.value) &&
          [
            'super-admin',
            'hospital-admin',
            'doctor',
            'nurse',
            'receptionist',
            'lab-technician',
            'pharmacist',
            'accountant',
          ].includes(user.value?.role ?? ''),
      ),
    }),
  );
  const searchResults = computed(() => searchQuery.data.value ?? null);

  function barHeight(value: number, max: number) {
    if (!max) return '4%';
    return `${Math.max(4, Math.round((value / max) * 100))}%`;
  }
  const appointmentsMax = computed(() =>
    Math.max(0, ...(analytics.value?.appointmentsByDay.map((d) => d.value) ?? [])),
  );
  const revenueMax = computed(() =>
    Math.max(0, ...(analytics.value?.revenueByDay.map((d) => d.value) ?? [])),
  );

  onServerPrefetch(async () => {
    await authSuspense();
    const tasks: Promise<unknown>[] = [];

    if (isSuperAdmin.value) {
      tasks.push(hospitalsQuery.suspense());
    }

    if (canManageInvitations.value) {
      tasks.push(invitationsQuery.suspense());
    }

    if (canListUsers.value) {
      tasks.push(usersQuery.suspense());
    }

    if (user.value) {
      tasks.push(sessionsQuery.suspense());
    }
    if (canAnalytics.value) {
      tasks.push(analyticsQuery.suspense());
    }
    if (canAudit.value) {
      tasks.push(auditQuery.suspense());
    }
    if (isDoctor.value) {
      tasks.push(
        appointmentsQuery.suspense(),
        pendingLabQuery.suspense(),
        recentPrescriptionsQuery.suspense(),
      );
    }
    if (isHospitalAdmin.value || isNurse.value) {
      tasks.push(bedsQuery.suspense());
    }
    if (isHospitalAdmin.value) {
      tasks.push(roomsQuery.suspense());
    }
    if (isPharmacist.value) {
      tasks.push(lowStockQuery.suspense());
    }

    await Promise.all(tasks);
  });

  interface StatCardItem {
    id: string;
    label: string;
    value: string;
    helper: string;
    icon: string;
    to?: string;
  }

  const statCards = computed<StatCardItem[]>(() => {
    const cards: StatCardItem[] = [];

    if (isSuperAdmin.value) {
      const hospitals = hospitalsQuery.data.value?.hospitals ?? [];
      const verifiedCount = hospitals.filter((h) => h.status === 'verified').length;
      const pendingCount = hospitals.filter((h) => h.status === 'pending').length;

      cards.push({
        id: 'hospitals',
        label: 'Hospitals',
        value: hospitalsQuery.isPending.value ? '…' : String(hospitals.length),
        helper: hospitalsQuery.isPending.value
          ? 'Loading tenants'
          : `${verifiedCount} verified · ${pendingCount} pending`,
        icon: 'i-lucide-building-2',
        to: '/admin/hospitals',
      });
    }

    if (canManageInvitations.value) {
      const invitations = invitationsQuery.data.value?.invitations ?? [];
      const pendingInvites = invitations.filter((inv) => inv.status === 'pending').length;
      const acceptedInvites = invitations.filter((inv) => inv.status === 'accepted').length;

      cards.push({
        id: 'invitations',
        label: user.value?.role === 'receptionist' ? 'Patient invitations' : 'Invitations',
        value: invitationsQuery.isPending.value ? '…' : String(pendingInvites),
        helper: invitationsQuery.isPending.value
          ? 'Loading invitations'
          : `${pendingInvites} pending · ${acceptedInvites} accepted`,
        icon: 'i-lucide-mail-plus',
        to: '/invitations',
      });
    }

    if (canListUsers.value) {
      const users = usersQuery.data.value?.users ?? [];
      const activeUsers = users.filter((u) => !u.banned).length;
      const deactivatedUsers = users.filter((u) => u.banned).length;

      cards.push({
        id: 'users',
        label: isSuperAdmin.value ? 'Directory accounts' : 'Hospital accounts',
        value: usersQuery.isPending.value ? '…' : String(activeUsers),
        helper: usersQuery.isPending.value
          ? 'Loading accounts'
          : `${activeUsers} active · ${deactivatedUsers} deactivated`,
        icon: 'i-lucide-users',
        to: '/admin/staff',
      });
    }

    const sessions = sessionsQuery.data.value ?? [];

    cards.push({
      id: 'sessions',
      label: 'Active sessions',
      value: sessionsQuery.isPending.value ? '…' : String(sessions.length),
      helper: sessionsQuery.isPending.value
        ? 'Checking devices'
        : sessions.length === 1
          ? 'Signed in on this device'
          : `Signed in on ${sessions.length} devices`,
      icon: 'i-lucide-monitor-smartphone',
      to: '/settings/sessions',
    });

    return cards;
  });

  interface QuickActionItem {
    label: string;
    icon: string;
    to: string;
    color: ButtonProps['color'];
    variant: ButtonProps['variant'];
  }

  const QUICK_ACTIONS: Array<{
    roles: AppRole[];
    actions: Omit<QuickActionItem, 'color' | 'variant'>[];
  }> = [
    {
      roles: ['super-admin'],
      actions: [
        { label: 'Manage hospitals', icon: 'i-lucide-building-2', to: '/admin/hospitals' },
        { label: 'Invite Hospital Admin', icon: 'i-lucide-mail-plus', to: '/invitations' },
        { label: 'Hospital Admins', icon: 'i-lucide-users', to: '/admin/staff' },
      ],
    },
    {
      roles: ['hospital-admin'],
      actions: [
        { label: 'Departments', icon: 'i-lucide-layout-grid', to: '/departments' },
        { label: 'Doctors', icon: 'i-lucide-stethoscope', to: '/doctors' },
        { label: 'Patients', icon: 'i-lucide-heart-handshake', to: '/patients' },
        { label: 'Invite staff', icon: 'i-lucide-mail-plus', to: '/invitations' },
      ],
    },
    {
      roles: ['receptionist'],
      actions: [
        { label: 'Patient directory', icon: 'i-lucide-heart-handshake', to: '/patients' },
        { label: 'Doctors', icon: 'i-lucide-stethoscope', to: '/doctors' },
        { label: 'Invite patient', icon: 'i-lucide-mail-plus', to: '/invitations' },
      ],
    },
    {
      roles: ['doctor', 'nurse'],
      actions: [
        { label: 'Doctors & schedules', icon: 'i-lucide-stethoscope', to: '/doctors' },
        { label: 'Patients', icon: 'i-lucide-heart-handshake', to: '/patients' },
      ],
    },
    {
      roles: ['patient'],
      actions: [
        { label: 'My health profile', icon: 'i-lucide-user-round', to: '/profile' },
        { label: 'Find a doctor', icon: 'i-lucide-stethoscope', to: '/doctors' },
      ],
    },
  ];

  function actionStyle(index: number): Pick<QuickActionItem, 'color' | 'variant'> {
    return index === 0
      ? { color: 'primary', variant: 'solid' }
      : { color: 'neutral', variant: 'outline' };
  }

  const quickActions = computed<QuickActionItem[]>(() => {
    const roleActions =
      QUICK_ACTIONS.find((group) => roleAllows(group.roles, user.value?.role))?.actions ?? [];

    const actions = roleActions.map((action, index) => ({ ...action, ...actionStyle(index) }));

    actions.push({
      label: 'Review active sessions',
      icon: 'i-lucide-shield-check',
      to: '/settings/sessions',
      ...actionStyle(actions.length),
    });

    return actions;
  });
</script>

<template>
  <UDashboardPanel id="dashboard-home">
    <template #header>
      <UDashboardNavbar title="Overview">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UBadge
            v-if="roleMeta"
            :label="roleMeta.label"
            :icon="roleMeta.icon"
            :color="roleMeta.color"
            variant="subtle"
          />
          <UColorModeButton aria-label="Toggle color mode" />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div v-if="user && roleMeta" class="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <UCard variant="subtle">
          <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-xl font-semibold text-highlighted">
                  Welcome back, {{ user.name }}
                </h1>
                <UBadge
                  v-if="user.emailVerified"
                  label="Email verified"
                  icon="i-lucide-badge-check"
                  color="success"
                  variant="subtle"
                  size="sm"
                />
              </div>
              <p class="max-w-2xl text-sm text-muted">{{ roleMeta.summary }}</p>
              <div class="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted">
                <span class="inline-flex items-center gap-1.5">
                  <UIcon name="i-lucide-mail" class="size-3.5" />
                  {{ user.email }}
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <UIcon name="i-lucide-building-2" class="size-3.5" />
                  {{
                    user.role === 'super-admin'
                      ? 'Platform-wide scope'
                      : (user.hospitalName ?? 'Assigned hospital')
                  }}
                </span>
              </div>
            </div>

            <div class="flex flex-wrap gap-2">
              <UButton
                v-for="action in quickActions"
                :key="action.to"
                :to="action.to"
                :label="action.label"
                :icon="action.icon"
                :color="action.color"
                :variant="action.variant"
              />
            </div>
          </div>
        </UCard>

        <section aria-label="Workspace metrics" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <UPageCard
            v-for="stat in statCards"
            :key="stat.id"
            :to="stat.to"
            variant="outline"
            :ui="{ container: 'p-4 sm:p-5' }"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="space-y-1">
                <p class="text-xs font-medium tracking-wide text-muted uppercase">
                  {{ stat.label }}
                </p>
                <p class="text-2xl font-semibold text-highlighted tabular-nums">
                  {{ stat.value }}
                </p>
                <p class="text-xs text-muted">{{ stat.helper }}</p>
              </div>
              <div
                class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-elevated text-muted ring ring-default"
              >
                <UIcon :name="stat.icon" class="size-4.5" />
              </div>
            </div>
          </UPageCard>
        </section>

        <UCard v-if="!isPatient && !isSuperAdmin">
          <template #header>
            <h2 class="font-semibold">Global search</h2>
          </template>
          <UInput
            v-model="searchTerm"
            icon="i-lucide-search"
            placeholder="Search patients, doctors, medicines…"
            aria-label="Global search"
            class="w-full"
          />
          <p v-if="searchTerm.trim().length === 1" class="mt-2 text-sm text-muted">
            Type at least 2 characters.
          </p>
          <div v-else-if="searchResults" class="mt-3 grid gap-4 sm:grid-cols-3">
            <div>
              <p class="mb-1 text-sm font-medium">Patients</p>
              <p v-if="!searchResults.patients.length" class="text-sm text-muted">None</p>
              <ul class="space-y-1 text-sm">
                <li v-for="patient in searchResults.patients" :key="patient.id">
                  <NuxtLink
                    :to="`/patients?patient=${patient.id}`"
                    class="text-primary hover:underline"
                  >
                    {{ patient.name }} ({{ patient.mrn }})
                  </NuxtLink>
                </li>
              </ul>
            </div>
            <div>
              <p class="mb-1 text-sm font-medium">Doctors</p>
              <p v-if="!searchResults.doctors.length" class="text-sm text-muted">None</p>
              <ul class="space-y-1 text-sm">
                <li v-for="doctor in searchResults.doctors" :key="doctor.id">
                  <NuxtLink to="/doctors" class="text-primary hover:underline">
                    {{ doctor.name }} · {{ doctor.specialisation }}
                  </NuxtLink>
                </li>
              </ul>
            </div>
            <div>
              <p class="mb-1 text-sm font-medium">Medicines</p>
              <p v-if="!searchResults.medicines.length" class="text-sm text-muted">None</p>
              <ul class="space-y-1 text-sm">
                <li v-for="medicine in searchResults.medicines" :key="medicine.id">
                  <NuxtLink to="/pharmacy" class="text-primary hover:underline">
                    {{ medicine.name }} ({{ medicine.availableQuantity }} available)
                  </NuxtLink>
                </li>
              </ul>
            </div>
          </div>
        </UCard>

        <template v-if="canAnalytics && analytics">
          <section aria-label="Hospital analytics" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <UPageCard variant="outline" :ui="{ container: 'p-4' }">
              <p class="text-xs text-muted uppercase">Patients today</p>
              <p class="text-2xl font-semibold tabular-nums">{{ analytics.kpis.patientsToday }}</p>
            </UPageCard>
            <UPageCard variant="outline" :ui="{ container: 'p-4' }">
              <p class="text-xs text-muted uppercase">Revenue today</p>
              <p class="text-2xl font-semibold tabular-nums">
                {{ formatInr(analytics.kpis.revenueTodayMinor) }}
              </p>
            </UPageCard>
            <UPageCard variant="outline" :ui="{ container: 'p-4' }">
              <p class="text-xs text-muted uppercase">Occupied beds</p>
              <p class="text-2xl font-semibold tabular-nums">
                {{ analytics.kpis.occupiedBeds
                }}<span class="text-base text-muted"> / {{ analytics.kpis.totalBeds }}</span>
              </p>
            </UPageCard>
            <UPageCard variant="outline" :ui="{ container: 'p-4' }">
              <p class="text-xs text-muted uppercase">Active doctors</p>
              <p class="text-2xl font-semibold tabular-nums">{{ analytics.kpis.activeDoctors }}</p>
            </UPageCard>
          </section>

          <div class="grid gap-4 lg:grid-cols-2">
            <UCard>
              <template #header>
                <h3 class="font-semibold">Appointment volume (7 days)</h3>
              </template>
              <div
                class="flex h-36 items-end gap-2"
                role="img"
                aria-label="Appointment volume by day"
              >
                <div
                  v-for="day in analytics.appointmentsByDay"
                  :key="day.date"
                  class="flex flex-1 flex-col items-center gap-1"
                >
                  <span class="text-xs tabular-nums">{{ day.value }}</span>
                  <div
                    class="w-full rounded bg-primary"
                    :style="{ height: barHeight(day.value, appointmentsMax) }"
                  />
                  <span class="text-[10px] text-muted">{{ day.date.slice(5) }}</span>
                </div>
              </div>
            </UCard>
            <UCard>
              <template #header>
                <h3 class="font-semibold">Revenue (7 days, paid)</h3>
              </template>
              <div class="flex h-36 items-end gap-2" role="img" aria-label="Revenue by day">
                <div
                  v-for="day in analytics.revenueByDay"
                  :key="day.date"
                  class="flex flex-1 flex-col items-center gap-1"
                >
                  <span class="text-xs tabular-nums">{{ formatInr(day.value) }}</span>
                  <div
                    class="w-full rounded bg-success"
                    :style="{ height: barHeight(day.value, revenueMax) }"
                  />
                  <span class="text-[10px] text-muted">{{ day.date.slice(5) }}</span>
                </div>
              </div>
            </UCard>
          </div>

          <UCard v-if="deptOccupancy.length">
            <template #header>
              <h3 class="font-semibold">Department bed occupancy</h3>
            </template>
            <ul class="space-y-2">
              <li
                v-for="dept in deptOccupancy"
                :key="dept.name"
                class="flex items-center gap-3 text-sm"
              >
                <span class="w-36 shrink-0 truncate">{{ dept.name }}</span>
                <span
                  class="h-4 rounded"
                  :class="
                    dept.total && dept.occupied / dept.total > 0.8 ? 'bg-error' : 'bg-primary'
                  "
                  :style="{
                    width: `${dept.total ? Math.round((dept.occupied / dept.total) * 100) : 0}%`,
                    minWidth: dept.occupied ? '2rem' : '0',
                    opacity: dept.total ? 0.35 + 0.65 * (dept.occupied / dept.total) : 0.2,
                  }"
                />
                <span class="text-muted tabular-nums">{{ dept.occupied }}/{{ dept.total }}</span>
              </li>
            </ul>
          </UCard>
        </template>

        <div v-if="isDoctor" class="grid gap-4 lg:grid-cols-2">
          <UCard>
            <template #header>
              <div class="flex items-center justify-between">
                <h3 class="font-semibold">Today's appointments</h3>
                <UButton size="xs" variant="ghost" label="All appointments" to="/appointments" />
              </div>
            </template>
            <p v-if="appointmentsQuery.isPending.value" class="text-sm text-muted">Loading…</p>
            <p v-else-if="!todaysAppointments.length" class="text-sm text-muted">
              Nothing scheduled today.
            </p>
            <ul v-else class="space-y-2 text-sm">
              <li
                v-for="appointment in todaysAppointments"
                :key="appointment.id"
                class="flex items-center justify-between gap-2"
              >
                <span>{{ formatDateTime(appointment.startsAt) }}</span>
                <UBadge
                  :label="appointment.status.replaceAll('_', ' ')"
                  variant="subtle"
                  class="capitalize"
                />
              </li>
            </ul>
          </UCard>

          <UCard>
            <template #header>
              <h3 class="font-semibold">Follow-ups (next 14 days)</h3>
            </template>
            <p v-if="!upcomingFollowUps.length" class="text-sm text-muted">
              No upcoming follow-ups.
            </p>
            <ul v-else class="space-y-2 text-sm">
              <li
                v-for="appointment in upcomingFollowUps"
                :key="appointment.id"
                class="flex items-center justify-between gap-2"
              >
                <span>{{ formatDateTime(appointment.startsAt) }}</span>
                <UBadge
                  :label="appointment.status.replaceAll('_', ' ')"
                  variant="subtle"
                  class="capitalize"
                />
              </li>
            </ul>
          </UCard>

          <UCard>
            <template #header>
              <div class="flex items-center justify-between">
                <h3 class="font-semibold">Pending lab approvals</h3>
                <UButton size="xs" variant="ghost" label="Open lab" to="/lab" />
              </div>
            </template>
            <p class="text-2xl font-semibold tabular-nums">
              {{ pendingLabQuery.data.value?.orders.length ?? 0 }}
            </p>
            <p class="text-sm text-muted">Results waiting for senior review.</p>
          </UCard>

          <UCard>
            <template #header>
              <h3 class="font-semibold">Recent prescriptions</h3>
            </template>
            <p v-if="!recentPrescriptions.length" class="text-sm text-muted">
              No prescriptions yet.
            </p>
            <ul v-else class="space-y-1 text-sm">
              <li v-for="prescription in recentPrescriptions" :key="prescription.id">
                {{ prescription.patientName }} —
                {{ prescription.items.map((i) => i.medicineName).join(', ') }}
              </li>
            </ul>
          </UCard>
        </div>

        <UCard v-if="isPharmacist">
          <template #header>
            <div class="flex items-center justify-between">
              <h3 class="font-semibold">Low-stock alerts</h3>
              <UButton size="xs" variant="ghost" label="Open pharmacy" to="/pharmacy" />
            </div>
          </template>
          <p v-if="!lowStockMedicines.length" class="text-sm text-muted">No low-stock medicines.</p>
          <ul v-else class="space-y-1 text-sm">
            <li v-for="medicine in lowStockMedicines" :key="medicine.id">
              {{ medicine.name }} — {{ medicine.availableQuantity }} available (reorder at
              {{ medicine.reorderLevel }})
            </li>
          </ul>
        </UCard>

        <UCard v-if="isLab">
          <template #header>
            <div class="flex items-center justify-between">
              <h3 class="font-semibold">Lab queue</h3>
              <UButton size="xs" variant="ghost" label="Open lab" to="/lab" />
            </div>
          </template>
          <p class="text-2xl font-semibold tabular-nums">
            {{ pendingLabQuery.data.value?.orders.length ?? 0 }}
          </p>
          <p class="text-sm text-muted">Results submitted and awaiting approval.</p>
        </UCard>

        <UCard v-if="isNurse">
          <template #header>
            <div class="flex items-center justify-between">
              <h3 class="font-semibold">Ward occupancy</h3>
              <UButton size="xs" variant="ghost" label="Open rooms" to="/rooms" />
            </div>
          </template>
          <p class="text-sm text-muted">
            {{ bedsQuery.data.value?.beds.filter((b) => b.status === 'occupied').length ?? 0 }}
            occupied ·
            {{ bedsQuery.data.value?.beds.filter((b) => b.status === 'available').length ?? 0 }}
            available
          </p>
        </UCard>

        <UCard v-if="canAudit">
          <template #header>
            <h3 class="font-semibold">Recent activity</h3>
          </template>
          <p v-if="auditQuery.isPending.value" class="text-sm text-muted">Loading activity…</p>
          <p v-else-if="!auditQuery.data.value?.entries.length" class="text-sm text-muted">
            No activity yet.
          </p>
          <ul v-else class="space-y-1 text-sm">
            <li
              v-for="entry in auditQuery.data.value.entries.slice(0, 8)"
              :key="entry.id"
              class="flex flex-wrap justify-between gap-2"
            >
              <span>
                <span class="font-medium">{{ entry.actorName ?? 'System' }}</span>
                <span class="text-muted">
                  · {{ entry.action.replaceAll('.', ' ').replaceAll('_', ' ') }}</span
                >
              </span>
              <span class="text-xs text-muted">{{ formatDateTime(entry.createdAt) }}</span>
            </li>
          </ul>
        </UCard>

        <section aria-label="Role responsibilities" class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-semibold text-highlighted">
                {{ roleMeta.label }} workspace
              </h2>
              <p class="text-sm text-muted">Modules and workflows assigned to your role.</p>
            </div>
          </div>

          <div class="grid gap-4 md:grid-cols-3">
            <UPageCard
              v-for="area in roleMeta.focusAreas"
              :key="area.title"
              :title="area.title"
              :description="area.description"
              :icon="area.icon"
              variant="outline"
            />
          </div>
        </section>
      </div>
    </template>
  </UDashboardPanel>
</template>
