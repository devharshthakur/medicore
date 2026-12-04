<script setup lang="ts">
  import * as z from 'zod'
  import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
  import { authClient } from '~/utils/auth-client'

  definePageMeta({ middleware: 'guest', path: '/auth/reset-password' })

  const route = useRoute()
  const toast = useToast()

  const email = typeof route.query.email === 'string' ? route.query.email : ''

  const fields: AuthFormField[] = [
    {
      name: 'email',
      type: 'email',
      label: 'Email',
      placeholder: 'Enter your email',
      required: true,
      defaultValue: email
    },
    {
      name: 'otp',
      type: 'otp',
      label: 'Reset code',
      placeholder: '-',
      length: 6,
      required: true
    },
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

  const schema = z
    .object({
      email: z.email('Enter a valid email address'),
      otp: z.string('Enter the 6-digit code from your email').length(6, 'Enter the 6-digit code from your email'),
      password: z.string('Password must be at least 8 characters').min(8, 'Password must be at least 8 characters').max(128, 'Password must be at most 128 characters'),
      confirmPassword: z.string('Re-enter your new password')
    })
    .refine((data) => data.password === data.confirmPassword, {
      path: ['confirmPassword'],
      message: 'Passwords do not match'
    })

  type Schema = z.output<typeof schema>

  async function onSubmit(event: FormSubmitEvent<Schema>) {
    const { error } = await authClient.emailOtp.resetPassword({
      email: event.data.email,
      otp: event.data.otp,
      password: event.data.password
    })

    if (error) {
      toast.add({
        color: 'error',
        title: 'Could not reset your password',
        description: error.message ?? 'Please try again'
      })
      return
    }

    toast.add({
      color: 'success',
      title: 'Password reset',
      description: 'Sign in with your new password.'
    })

    return navigateTo({ path: '/auth/login', query: { email: event.data.email } }, { replace: true })
  }
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center bg-default px-6 py-16">
    <UAuthForm class="w-full max-w-sm" :schema="schema" :fields="fields" :submit="{ label: 'Reset password' }" title="Set a new password" description="Enter the 6-digit code we emailed you and choose a new password." icon="i-lucide-shield-check" @submit="onSubmit">
      <template #footer>
        Did not get the code?
        <NuxtLink to="/auth/forgot-password" class="font-medium text-primary">Send it again</NuxtLink>.
      </template>
    </UAuthForm>
  </main>
</template>
