<script setup lang="ts">
  import * as z from 'zod'
  import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
  import { authClient } from '~/utils/auth-client'

  definePageMeta({ middleware: 'guest', path: '/auth/forgot-password' })

  const toast = useToast()

  const fields: AuthFormField[] = [
    {
      name: 'email',
      type: 'email',
      label: 'Email',
      placeholder: 'Enter your email',
      required: true
    }
  ]

  const schema = z.object({
    email: z.email('Enter a valid email address')
  })

  type Schema = z.output<typeof schema>

  async function onSubmit(event: FormSubmitEvent<Schema>) {
    const { error } = await authClient.emailOtp.requestPasswordReset({
      email: event.data.email
    })

    if (error) {
      toast.add({
        color: 'error',
        title: 'Could not start the reset',
        description: error.message ?? 'Please try again'
      })
      return
    }

    return navigateTo({ path: '/auth/reset-password', query: { email: event.data.email } }, { replace: true })
  }
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center bg-default px-6 py-16">
    <UAuthForm class="w-full max-w-sm" :schema="schema" :fields="fields" :submit="{ label: 'Send reset code' }" title="Forgot your password?" description="We will email you a 6-digit code to set a new password." icon="i-lucide-key-round" @submit="onSubmit">
      <template #footer>
        Remembered it?
        <NuxtLink to="/auth/login" class="font-medium text-primary">Sign in</NuxtLink>.
      </template>
    </UAuthForm>
  </main>
</template>
