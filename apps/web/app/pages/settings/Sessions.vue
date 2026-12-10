<script setup lang="ts">
  import type { OkResponse, SessionSummaryDto } from '@medcore/shared/types'
  import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
  import { apiFetch, extractApiError } from '~/utils/api'
  import { sessionsQueryOptions } from '~/utils/queries'
  import { formatDateTime, summarizeUserAgent } from '~/utils/roles'
  import { clearSessionCache } from '~/utils/session'

  definePageMeta({
    layout: 'dashboard',
    middleware: 'auth',
    path: '/settings/sessions'
  })

  const toast = useToast()
  const queryClient = useQueryClient()

  const sessionsQuery = useQuery(sessionsQueryOptions())

  onServerPrefetch(async () => {
    await sessionsQuery.suspense()
  })

  const revokingId = shallowRef<string | null>(null)
  const confirmRevokeAllOpen = shallowRef(false)
  const confirmCurrentSession = shallowRef<SessionSummaryDto | null>(null)

  const sessions = computed(() => sessionsQuery.data.value ?? [])
  const errorMessage = computed(() =>
    sessionsQuery.error.value ?
      extractApiError(
        sessionsQuery.error.value,
        'Could not load active sessions'
      ).message
    : null
  )

  const revokeOneMutation = useMutation({
    mutationFn: (sessionId: string) =>
      apiFetch<OkResponse>(
        `/api/auth/sessions/${encodeURIComponent(sessionId)}`,
        { method: 'DELETE' }
      ),
    onMutate: (sessionId) => {
      revokingId.value = sessionId
    },
    onSuccess: async (_data, sessionId) => {
      const revoked = sessions.value.find((item) => item.id === sessionId)

      if (revoked?.current) {
        clearSessionCache()
        toast.add({
          color: 'success',
          title: 'Signed out',
          description: 'Your current session has been revoked.'
        })
        await navigateTo('/auth/login', { replace: true })
        return
      }

      toast.add({
        color: 'success',
        title: 'Session revoked',
        description: 'That device has been signed out.'
      })
      await queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] })
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: 'Could not revoke session',
        description: extractApiError(error, 'Failed to revoke session').message
      })
    },
    onSettled: () => {
      revokingId.value = null
      confirmCurrentSession.value = null
    }
  })

  const revokeAllMutation = useMutation({
    mutationFn: () =>
      apiFetch<OkResponse>('/api/auth/sessions', { method: 'DELETE' }),
    onSuccess: async () => {
      confirmRevokeAllOpen.value = false
      clearSessionCache()
      toast.add({
        color: 'success',
        title: 'Signed out everywhere',
        description: 'Every active session for your account has been revoked.'
      })
      await navigateTo('/auth/login', { replace: true })
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: 'Could not revoke all sessions',
        description: extractApiError(error, 'Failed to revoke sessions').message
      })
    }
  })

  function requestRevoke(session: SessionSummaryDto) {
    if (session.current) {
      confirmCurrentSession.value = session
      return
    }

    revokeOneMutation.mutate(session.id)
  }

  function confirmRevokeCurrent() {
    if (!confirmCurrentSession.value) {
      return
    }

    revokeOneMutation.mutate(confirmCurrentSession.value.id)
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
            @click="confirmRevokeAllOpen = true"
          />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <div class="space-y-1">
          <h1 class="text-lg font-semibold text-highlighted">
            Devices signed in to your account
          </h1>
          <p class="text-sm text-muted">
            Each device holds a rotating refresh token. Revoke any unrecognized
            device immediately, or sign out everywhere.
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
          <USkeleton
            v-for="index in 3"
            :key="index"
            class="h-20 w-full rounded-lg"
          />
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
            <div
              class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
            >
              <div class="flex items-start gap-3.5">
                <div
                  class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-elevated text-highlighted ring ring-default"
                >
                  <UIcon
                    :name="summarizeUserAgent(session.userAgent).icon"
                    class="size-5"
                  />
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

                  <div
                    class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted"
                  >
                    <span>IP: {{ session.ipAddress ?? 'Unknown' }}</span>
                    <span
                      >Signed in: {{ formatDateTime(session.createdAt) }}</span
                    >
                    <span
                      >Expires: {{ formatDateTime(session.expiresAt) }}</span
                    >
                  </div>

                  <p
                    v-if="session.userAgent"
                    class="truncate text-xs text-dimmed"
                  >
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
                  :loading="revokingId === session.id"
                  :disabled="
                    revokeOneMutation.isPending.value ||
                    revokeAllMutation.isPending.value
                  "
                  @click="requestRevoke(session)"
                />
              </div>
            </div>
          </UCard>
        </div>
      </div>

      <UModal
        v-model:open="confirmRevokeAllOpen"
        title="Sign out of all devices?"
        description="Every active session, including this browser, will be revoked immediately. You will need to sign in again."
        :ui="{ footer: 'justify-end' }"
      >
        <template #footer="{ close }">
          <UButton
            label="Cancel"
            color="neutral"
            variant="outline"
            :disabled="revokeAllMutation.isPending.value"
            @click="close"
          />
          <UButton
            label="Sign out all devices"
            color="error"
            icon="i-lucide-log-out"
            :loading="revokeAllMutation.isPending.value"
            @click="revokeAllMutation.mutate()"
          />
        </template>
      </UModal>

      <UModal
        :open="confirmCurrentSession !== null"
        title="Revoke current session?"
        description="Revoking your current session will sign you out of this browser immediately."
        :ui="{ footer: 'justify-end' }"
        @update:open="
          (open) => {
            if (!open) confirmCurrentSession = null
          }
        "
      >
        <template #footer="{ close }">
          <UButton
            label="Cancel"
            color="neutral"
            variant="outline"
            :disabled="revokeOneMutation.isPending.value"
            @click="close"
          />
          <UButton
            label="Sign out"
            color="error"
            icon="i-lucide-log-out"
            :loading="revokeOneMutation.isPending.value"
            @click="confirmRevokeCurrent"
          />
        </template>
      </UModal>
    </template>
  </UDashboardPanel>
</template>
