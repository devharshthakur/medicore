<script setup lang="ts">
  import { useQuery } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatDateTime } from '~/utils/dates';
  import { notificationsQueryOptions } from '~/utils/queries';

  definePageMeta({
    layout: 'dashboard',
    middleware: 'auth',
    path: '/notifications',
  });

  const { suspense: authSuspense } = useAuth();
  const toast = useToast();
  const notificationsQuery = useQuery(notificationsQueryOptions());

  onServerPrefetch(async () => {
    await authSuspense();
    await notificationsQuery.suspense();
  });

  const notifications = computed(() => notificationsQuery.data.value?.notifications ?? []);
  const unreadCount = computed(() => notificationsQuery.data.value?.unreadCount ?? 0);
  const errorMessage = computed(() =>
    notificationsQuery.error.value
      ? extractApiError(notificationsQuery.error.value, 'Could not load notifications').message
      : null,
  );

  const readMutation = useApiMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/notifications/${encodeURIComponent(id)}`, { method: 'PATCH' }),
    error: { title: 'Could not mark notification read', fallback: 'Update failed' },
    invalidate: ['notifications'],
  });

  const readAllMutation = useApiMutation({
    mutationFn: () => apiFetch('/api/notifications/read-all', { method: 'POST' }),
    error: { title: 'Could not mark all read', fallback: 'Update failed' },
    invalidate: ['notifications'],
    onSuccess: () => toast.add({ color: 'success', title: 'All notifications marked read' }),
  });
</script>

<template>
  <UDashboardPanel id="notifications">
    <template #header>
      <UDashboardNavbar title="Notifications">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UBadge
            v-if="unreadCount"
            color="primary"
            variant="subtle"
            :label="`${unreadCount} unread`"
          />
          <UButton
            v-if="unreadCount"
            size="sm"
            variant="soft"
            icon="i-lucide-mail-check"
            label="Mark all read"
            :loading="readAllMutation.isPending.value"
            @click="readAllMutation.mutate(undefined)"
          />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="mx-auto max-w-3xl space-y-3">
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          :title="errorMessage"
        />
        <p v-else-if="notificationsQuery.isPending.value" class="text-muted">
          Loading notifications…
        </p>
        <UEmpty
          v-else-if="!notifications.length"
          icon="i-lucide-bell-off"
          title="No notifications yet"
          description="Appointment, lab, prescription, and billing updates will appear here."
        />
        <UCard v-for="notification in notifications" :key="notification.id" :ui="{ body: 'p-4' }">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="font-medium" :class="notification.readAt ? '' : 'text-highlighted'">
                {{ notification.title }}
              </p>
              <p class="text-sm text-muted">{{ notification.body }}</p>
              <p class="mt-1 text-xs text-muted">{{ formatDateTime(notification.createdAt) }}</p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <UBadge v-if="!notification.readAt" color="primary" variant="subtle" label="New" />
              <UButton
                v-if="!notification.readAt"
                size="xs"
                variant="ghost"
                icon="i-lucide-mail-open"
                aria-label="Mark as read"
                @click="readMutation.mutate(notification.id)"
              />
              <UButton
                v-if="notification.link"
                size="xs"
                variant="soft"
                label="Open"
                :to="notification.link"
              />
            </div>
          </div>
        </UCard>
      </div>
    </template>
  </UDashboardPanel>
</template>
