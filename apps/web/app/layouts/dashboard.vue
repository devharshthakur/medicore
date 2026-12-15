<script setup lang="ts">
  import type { AppRole } from '@medcore/shared/constants';
  import type { NavigationMenuItem } from '@nuxt/ui';
  import { useQuery } from '@tanstack/vue-query';
  import UserMenu from '~/components/UserMenu.vue';
  import { useAuth } from '~/composables/useAuth';
  import { notificationsQueryOptions } from '~/utils/queries';
  import { roleAllows } from '~/utils/roles';

  const { user } = useAuth();
  const sidebarOpen = shallowRef(false);

  const notificationsQuery = useQuery(
    notificationsQueryOptions(computed(() => Boolean(user.value))),
  );
  const unreadCount = computed(() => notificationsQuery.data.value?.unreadCount ?? 0);

  const closeSidebar = () => {
    sidebarOpen.value = false;
  };

  const scopeLabel = computed(() => {
    if (!user.value) {
      return 'MedCore HMS';
    }

    if (user.value.role === 'super-admin') {
      return 'Platform Administration';
    }

    return user.value.hospitalName ?? 'Hospital Workspace';
  });

  interface NavItem {
    label: string;
    icon: string;
    to: string;
    exact?: boolean;
    roles?: AppRole[];
  }

  const navigation = computed(() => {
    const primary: NavItem[] = [
      { label: 'Overview', icon: 'i-lucide-layout-dashboard', to: '/dashboard', exact: true },
      {
        label: 'Hospitals',
        icon: 'i-lucide-building-2',
        to: '/admin/hospitals',
        roles: ['super-admin'],
      },
      { label: 'Departments', icon: 'i-lucide-layout-grid', to: '/departments' },
      { label: 'Doctors', icon: 'i-lucide-stethoscope', to: '/doctors' },
      {
        label: 'Appointments',
        icon: 'i-lucide-calendar-days',
        to: '/appointments',
        roles: ['patient', 'receptionist', 'doctor'],
      },
      {
        label: 'Billing',
        icon: 'i-lucide-receipt-text',
        to: '/billing',
        roles: ['receptionist', 'accountant'],
      },
      {
        label: 'Pharmacy',
        icon: 'i-lucide-pill',
        to: '/pharmacy',
        roles: ['pharmacist', 'hospital-admin'],
      },
      {
        label: 'Laboratory',
        icon: 'i-lucide-flask-conical',
        to: '/lab',
        roles: ['lab-technician', 'hospital-admin', 'doctor'],
      },
      {
        label: 'Rooms & beds',
        icon: 'i-lucide-bed-double',
        to: '/rooms',
        roles: ['hospital-admin', 'nurse', 'doctor', 'receptionist'],
      },
      {
        label: 'Patients',
        icon: 'i-lucide-heart-handshake',
        to: '/patients',
        roles: ['super-admin', 'hospital-admin', 'receptionist', 'doctor', 'nurse'],
      },
      {
        label: 'Invitations',
        icon: 'i-lucide-mail-plus',
        to: '/invitations',
        roles: ['super-admin', 'hospital-admin', 'receptionist'],
      },
      {
        label: user.value?.role === 'super-admin' ? 'Hospital Admins' : 'Staff Directory',
        icon: 'i-lucide-users',
        to: '/admin/staff',
        roles: ['super-admin', 'hospital-admin'],
      },
    ];

    const account: NavItem[] = [
      { label: 'Notifications', icon: 'i-lucide-bell', to: '/notifications' },
      { label: 'My Profile', icon: 'i-lucide-user-round', to: '/profile', roles: ['patient'] },
      { label: 'Active Sessions', icon: 'i-lucide-shield-check', to: '/settings/sessions' },
    ];

    const visible = (items: NavItem[]): NavigationMenuItem[] =>
      items
        .filter((item) => roleAllows(item.roles, user.value?.role))
        .map(({ label, icon, to, exact }) => ({
          label,
          icon,
          to,
          exact,
          badge: to === '/notifications' && unreadCount.value > 0 ? unreadCount.value : undefined,
          onSelect: closeSidebar,
        }));

    return { primary: visible(primary), account: visible(account) };
  });
</script>

<template>
  <UDashboardGroup unit="rem">
    <UDashboardSidebar
      id="medcore-sidebar"
      v-model:open="sidebarOpen"
      collapsible
      resizable
      class="bg-elevated/25"
      :ui="{ footer: 'lg:border-t lg:border-default' }"
    >
      <template #header="{ collapsed }">
        <NuxtLink to="/dashboard" class="flex min-w-0 items-center gap-2.5 px-1 py-1">
          <div
            class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary ring ring-primary/20"
          >
            <UIcon name="i-lucide-heart-pulse" class="size-4.5" />
          </div>
          <div v-if="!collapsed" class="min-w-0">
            <p class="truncate text-sm font-semibold text-highlighted">MedCore</p>
            <p class="truncate text-xs text-muted">{{ scopeLabel }}</p>
          </div>
        </NuxtLink>
      </template>

      <template #default="{ collapsed }">
        <UNavigationMenu
          :collapsed="collapsed"
          :items="navigation.primary"
          orientation="vertical"
          tooltip
        />

        <UNavigationMenu
          :collapsed="collapsed"
          :items="navigation.account"
          orientation="vertical"
          tooltip
          class="mt-auto"
        />
      </template>

      <template #footer="{ collapsed }">
        <UserMenu :collapsed="collapsed" />
      </template>
    </UDashboardSidebar>

    <slot />
  </UDashboardGroup>
</template>
