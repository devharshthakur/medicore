<script setup lang="ts">
  import {
    resetPasswordSchema,
    type ResetPasswordInput
  } from '@medcore/shared/schemas'
  import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
  import { authClient } from '~/utils/auth-client'

  definePageMeta({
    layout: 'auth',
    middleware: 'guest',
    path: '/auth/reset-password'
  })

  const route = useRoute()
  const toast = useToast()

  const token = computed(() =>
    typeof route.query.token === 'string' ? route.query.token : ''
  )

  const linkUsable = computed(
    () => token.value !== '' && route.query.error !== 'INVALID_TOKEN'
  )

  const fields: AuthFormField[] = [
    {
      name: 'password',
      type: 'password',
      label: 'New password',
      placeholder: 'At least 8 characters',
      required: true
    },
    {
      name: 'confirmPassword',
      type: 'password',
      label: 'Confirm new password',
      placeholder: 'Re-enter your new password',
      required: true
    }
  ]

  async function onSubmit(event: FormSubmitEvent<ResetPasswordInput>) {
    const { error } = await authClient.resetPassword({
      newPassword: event.data.password,
      token: token.value
    })

    if (error) {
      toast.add({
        color: 'error',
        title: 'Could not reset your password',
        description:
          'The link may have expired or been used already. Request a new one.'
      })
      return
    }

    toast.add({
      color: 'success',
      title: 'Password reset',
      description:
        'Every other session was signed out. Sign in with your new password.'
    })

    return navigateTo('/auth/login', { replace: true })
  }
</script>

<template>
  <UAuthForm
    v-if="linkUsable"
    class="w-full max-w-sm"
    :validate-on="[]"
    :schema="resetPasswordSchema"
    :fields="fields"
    :submit="{ label: 'Reset password' }"
    title="Set a new password"
    description="Choose a new password for your account."
    icon="i-lucide-shield-check"
    @submit="onSubmit"
  >
    <template #footer>
      <NuxtLink to="/auth/forgot-password" class="font-medium text-primary"
        >Request a new link</NuxtLink
      >
    </template>
  </UAuthForm>
  <div v-else class="w-full max-w-sm text-center">
    <h1 class="text-2xl font-semibold text-highlighted">
      Reset link no longer valid
    </h1>
    <p class="mt-2 text-muted">The link expired or was already used.</p>
    <UButton to="/auth/forgot-password" class="mt-6"
      >Request a new link</UButton
    >
  </div>
</template>
