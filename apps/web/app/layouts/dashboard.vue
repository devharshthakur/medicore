<script setup lang="ts">
  import type { NavigationMenuItem } from '@nuxt/ui';
  import UserMenu from '~/components/UserMenu.vue';
  import { useAuth } from '~/composables/useAuth';

  const { user } = useAuth();
  const sidebarOpen = shallowRef(false);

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

  const navigationGroups = computed<NavigationMenuItem[][]>(() => {
    const role = user.value?.role;

    const primary: NavigationMenuItem[] = [
      {
        label: 'Overview',
        icon: 'i-lucide-layout-dashboard',
        to: '/dashboard',
        exact: true,
        onSelect: closeSidebar,
      },
    ];

    if (role === 'super-admin') {
      primary.push({
        label: 'Hospitals',
        icon: 'i-lucide-building-2',
        to: '/admin/hospitals',
        onSelect: closeSidebar,
      });
    }

    primary.push(
      {
        label: 'Departments',
        icon: 'i-lucide-layout-grid',
        to: '/departments',
        onSelect: closeSidebar,
      },
      {
        label: 'Doctors',
        icon: 'i-lucide-stethoscope',
        to: '/doctors',
        onSelect: closeSidebar,
      },
    );

    if (
      role === 'super-admin' ||
      role === 'hospital-admin' ||
      role === 'receptionist' ||
      role === 'doctor' ||
      role === 'nurse'
    ) {
      primary.push({
        label: 'Patients',
        icon: 'i-lucide-heart-handshake',
        to: '/patients',
        onSelect: closeSidebar,
      });
    }

    if (role === 'super-admin' || role === 'hospital-admin' || role === 'receptionist') {
      primary.push({
        label: 'Invitations',
        icon: 'i-lucide-mail-plus',
        to: '/invitations',
        onSelect: closeSidebar,
      });
    }

    if (role === 'super-admin' || role === 'hospital-admin') {
      primary.push({
        label: role === 'super-admin' ? 'Hospital Admins' : 'Staff Directory',
        icon: 'i-lucide-users',
        to: '/admin/staff',
        onSelect: closeSidebar,
      });
    }

    const account: NavigationMenuItem[] = [];

    if (role === 'patient') {
      account.push({
        label: 'My Profile',
        icon: 'i-lucide-user-round',
        to: '/profile',
        onSelect: closeSidebar,
      });
    }

    account.push({
      label: 'Active Sessions',
      icon: 'i-lucide-shield-check',
      to: '/settings/sessions',
      onSelect: closeSidebar,
    });

    return [primary, account];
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
          :items="navigationGroups[0]"
          orientation="vertical"
          tooltip
        />

        <UNavigationMenu
          :collapsed="collapsed"
          :items="navigationGroups[1]"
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
