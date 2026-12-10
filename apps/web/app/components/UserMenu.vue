<script setup lang="ts">
  import type { DropdownMenuItem } from '@nuxt/ui';
  import { useAuth } from '~/composables/useAuth';
  import { formatRole, getInitials } from '~/utils/roles';

  const { collapsed = false } = defineProps<{
    collapsed?: boolean;
  }>();

  const colorMode = useColorMode();
  const toast = useToast();
  const { user, signOut } = useAuth();

  const initials = computed(() => (user.value ? getInitials(user.value.name) : 'MC'));
  const roleLabel = computed(() => (user.value ? formatRole(user.value.role) : ''));

  async function handleSignOut() {
    try {
      await signOut();
    } catch {
      toast.add({
        color: 'error',
        title: 'Sign out failed',
        description: 'Could not end your session. Please try again.',
      });
    }
  }

  const items = computed<DropdownMenuItem[][]>(() => [
    [
      {
        type: 'label',
        label: user.value?.name ?? 'Account',
        description: user.value ? `${roleLabel.value} · ${user.value.email}` : undefined,
        avatar: { text: initials.value },
      },
    ],
    [
      {
        label: 'Active sessions',
        icon: 'i-lucide-monitor-smartphone',
        to: '/settings/sessions',
      },
      {
        label: 'Appearance',
        icon: 'i-lucide-sun-moon',
        children: [
          {
            label: 'System',
            icon: 'i-lucide-monitor',
            type: 'checkbox',
            checked: colorMode.preference === 'system',
            onSelect(event: Event) {
              event.preventDefault();
              colorMode.preference = 'system';
            },
          },
          {
            label: 'Light',
            icon: 'i-lucide-sun',
            type: 'checkbox',
            checked: colorMode.preference === 'light',
            onSelect(event: Event) {
              event.preventDefault();
              colorMode.preference = 'light';
            },
          },
          {
            label: 'Dark',
            icon: 'i-lucide-moon',
            type: 'checkbox',
            checked: colorMode.preference === 'dark',
            onSelect(event: Event) {
              event.preventDefault();
              colorMode.preference = 'dark';
            },
          },
        ],
      },
    ],
    [
      {
        label: 'Sign out',
        icon: 'i-lucide-log-out',
        color: 'error',
        onSelect: handleSignOut,
      },
    ],
  ]);
</script>

<template>
  <UDropdownMenu
    :items="items"
    :content="{ align: 'center', collisionPadding: 12 }"
    :ui="{
      content: collapsed ? 'w-56' : 'w-(--reka-dropdown-menu-trigger-width)',
    }"
  >
    <UButton
      :avatar="{ text: initials }"
      :label="collapsed ? undefined : user?.name"
      :trailing-icon="collapsed ? undefined : 'i-lucide-chevrons-up-down'"
      color="neutral"
      variant="ghost"
      block
      :square="collapsed"
      class="data-[state=open]:bg-elevated"
      :ui="{ trailingIcon: 'text-dimmed' }"
    />
  </UDropdownMenu>
</template>
