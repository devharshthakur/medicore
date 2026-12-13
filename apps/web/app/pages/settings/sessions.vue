<script setup lang="ts">
  import type { OkResponse, SessionSummaryDto } from '@medcore/shared/types';
  import { useQuery } from '@tanstack/vue-query';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { useConfirmDialog } from '~/composables/useConfirmDialog';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatDateTime } from '~/utils/dates';
  import { sessionsQueryOptions } from '~/utils/queries';
  import { summarizeUserAgent } from '~/utils/roles';
  import { clearSessionCache } from '~/utils/session';

  definePageMeta({
    layout: 'dashboard',
    middleware: 'auth',
    path: '/settings/sessions',
  });

  const toast = useToast();
  const { confirm } = useConfirmDialog();

  const sessionsQuery = useQuery(sessionsQueryOptions());

  onServerPrefetch(async () => {
    await sessionsQuery.suspense();
  });

  const sessions = computed(() => sessionsQuery.data.value ?? []);
  const errorMessage = computed(() =>
    sessionsQuery.error.value
      ? extractApiError(sessionsQuery.error.value, 'Could not load active sessions').message
      : null,
  );

  async function signOut(title: string, description: string) {
    clearSessionCache();
    toast.add({ color: 'success', title, description });
    await navigateTo('/auth/login', { replace: true });
  }

  const revokeOneMutation = useApiMutation({
    mutationFn: (session: SessionSummaryDto) =>
      apiFetch<OkResponse>(`/api/auth/sessions/${encodeURIComponent(session.id)}`, {
        method: 'DELETE',
      }),
    error: { title: 'Could not revoke session', fallback: 'Failed to revoke session' },
    invalidate: ['auth', 'sessions'],
    onSuccess: (_data, session) => {
      if (session.current) {
        return signOut('Signed out', 'Your current session has been revoked.');
      }

      toast.add({
        color: 'success',
        title: 'Session revoked',
        description: 'That device has been signed out.',
      });
    },
  });

  const revokeAllMutation = useApiMutation({
    mutationFn: () => apiFetch<OkResponse>('/api/auth/sessions', { method: 'DELETE' }),
    error: { title: 'Could not revoke all sessions', fallback: 'Failed to revoke sessions' },
    onSuccess: () =>
      signOut('Signed out everywhere', 'Every active session for your account has been revoked.'),
  });

  function requestRevoke(session: SessionSummaryDto) {
    if (session.current) {
      confirm({
        title: 'Revoke current session?',
        description: 'Revoking your current session will sign you out of this browser immediately.',
        confirmLabel: 'Sign out',
        confirmIcon: 'i-lucide-log-out',
        onConfirm: () => revokeOneMutation.mutateAsync(session),
      });
      return;
    }

    revokeOneMutation.mutate(session);
  }

  function confirmRevokeAll() {
    confirm({
      title: 'Sign out of all devices?',
      description:
        'Every active session, including this browser, will be revoked immediately. You will need to sign in again.',
      confirmLabel: 'Sign out all devices',
      confirmIcon: 'i-lucide-log-out',
      onConfirm: () => revokeAllMutation.mutateAsync(),
    });
  }
</script>

<template>
  <UDashboardPanel id="settings-sessions">
    <template #header>
      <UDashboardNavbar title="Active sessions">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            icon="i-lucide-refresh-cw"
            label="Refresh"
            color="neutral"
            variant="outline"
            :loading="sessionsQuery.isFetching.value"
            @click="sessionsQuery.refetch()"
          />
          <UButton
            icon="i-lucide-log-out"
            label="Sign out all devices"
            color="error"
            variant="soft"
            :disabled="sessions.length === 0"
            @click="confirmRevokeAll"
          />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <div class="space-y-1">
          <h1 class="text-lg font-semibold text-highlighted">Devices signed in to your account</h1>
          <p class="text-sm text-muted">
            Each device holds a rotating refresh token. Revoke any unrecognized device immediately,
            or sign out everywhere.
          </p>
        </div>

        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Failed to load sessions"
          :description="errorMessage"
        >
          <template #actions>
            <UButton
              label="Try again"
              color="error"
              variant="outline"
              size="xs"
              @click="sessionsQuery.refetch()"
            />
          </template>
        </UAlert>

        <div v-else-if="sessionsQuery.isPending.value" class="space-y-3">
          <USkeleton v-for="index in 3" :key="index" class="h-20 w-full rounded-lg" />
        </div>

        <UEmpty
          v-else-if="sessions.length === 0"
          icon="i-lucide-shield-check"
          title="No active sessions"
          description="Your active sessions will appear here when signed in."
        />

        <div v-else class="space-y-3">
          <UCard
            v-for="session in sessions"
            :key="session.id"
            variant="outline"
            :ui="{ body: 'p-4 sm:p-5' }"
          >
            <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div class="flex items-start gap-3.5">
                <div
                  class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-elevated text-highlighted ring ring-default"
                >
                  <UIcon :name="summarizeUserAgent(session.userAgent).icon" class="size-5" />
                </div>

                <div class="min-w-0 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <p class="font-medium text-highlighted">
                      {{ summarizeUserAgent(session.userAgent).device }}
                    </p>
                    <UBadge
                      v-if="session.current"
                      label="Current device"
                      color="success"
                      variant="subtle"
                      size="sm"
                    />
                  </div>

                  <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                    <span>IP: {{ session.ipAddress ?? 'Unknown' }}</span>
                    <span>Signed in: {{ formatDateTime(session.createdAt) }}</span>
                    <span>Expires: {{ formatDateTime(session.expiresAt) }}</span>
                  </div>

                  <p v-if="session.userAgent" class="truncate text-xs text-dimmed">
                    {{ session.userAgent }}
                  </p>
                </div>
              </div>

              <div class="flex shrink-0 items-center justify-end">
                <UButton
                  :label="session.current ? 'Sign out' : 'Revoke'"
                  icon="i-lucide-trash-2"
                  :color="session.current ? 'neutral' : 'error'"
                  variant="outline"
                  size="sm"
                  :loading="
                    revokeOneMutation.isPending.value &&
                    revokeOneMutation.variables.value?.id === session.id
                  "
                  :disabled="revokeOneMutation.isPending.value || revokeAllMutation.isPending.value"
                  @click="requestRevoke(session)"
                />
              </div>
            </div>
          </UCard>
        </div>
      </div>
    </template>
  </UDashboardPanel>
</template>
