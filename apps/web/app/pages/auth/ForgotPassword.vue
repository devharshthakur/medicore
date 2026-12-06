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
    const { error } = await authClient.requestPasswordReset({
      email: event.data.email,
      redirectTo: `${window.location.origin}/auth/reset-password`
    })

    if (error) {
      toast.add({
        color: 'error',
        title: 'Could not start the reset',
        description: error.message ?? 'Please try again'
      })
      return
    }

    // Enumeration-safe: the same confirmation shows for any address.
    toast.add({
      color: 'success',
      title: 'Check your email',
      description: 'If that address has an account, a single-use reset link is waiting in its inbox.'
    })
  }
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center bg-default px-6 py-16">
    <UAuthForm class="w-full max-w-sm" :validate-on="[]" :schema="schema" :fields="fields" :submit="{ label: 'Send reset link' }" title="Forgot your password?" description="We will email you a single-use link to set a new password. The link expires in one hour." icon="i-lucide-key-round" @submit="onSubmit">
      <template #footer>
        Remembered it?
        <NuxtLink to="/auth/login" class="font-medium text-primary">Sign in</NuxtLink>.
      </template>
    </UAuthForm>
  </main>
</template>
