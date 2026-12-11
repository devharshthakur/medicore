<script setup lang="ts">
  import type { AppRole } from '@medcore/shared/constants';
  import type { ButtonProps } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import { useAuth } from '~/composables/useAuth';
  import {
    adminHospitalsQueryOptions,
    invitationsQueryOptions,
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

  // The first quick action of a role is its primary one; the rest are secondary.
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

  const showClinicalRoadmapNote = computed(() => {
    const role = user.value?.role;
    return role !== undefined && role !== 'super-admin' && role !== 'hospital-admin';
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

        <section aria-label="Role responsibilities" class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-semibold text-highlighted">
                {{ roleMeta.label }} workspace
              </h2>
              <p class="text-sm text-muted">Modules and workflows assigned to your role.</p>
            </div>
            <UBadge
              v-if="showClinicalRoadmapNote"
              label="Clinical modules in progress"
              color="neutral"
              variant="outline"
              icon="i-lucide-clock"
            />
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
