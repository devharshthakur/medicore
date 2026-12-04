<script setup lang="ts">
  import { authClient } from '~/utils/auth-client'
  import { getSessionState } from '~/utils/session'

  definePageMeta({ middleware: 'auth', path: '/dashboard' })

  const toast = useToast()
  const session = await getSessionState()

  async function signOut() {
    const { error } = await authClient.signOut()

    if (error) {
      toast.add({
        color: 'error',
        title: 'Sign out failed',
        description: error.message ?? 'Could not sign out'
      })
      return
    }

    return navigateTo('/auth/login', { replace: true })
  }
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center bg-default px-6 py-16">
    <section v-if="session" class="flex w-full max-w-md flex-col items-center text-center">
      <h1 class="text-2xl font-semibold text-highlighted">Welcome, {{ session.user.name }}</h1>
      <p class="mt-2 text-muted">Signed in as {{ session.user.email }}</p>
      <UButton class="mt-6" color="neutral" variant="outline" icon="i-lucide-log-out" label="Sign out" @click="signOut" />
    </section>
  </main>
</template>
