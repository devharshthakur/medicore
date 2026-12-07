<script setup lang="ts">
  import * as z from 'zod'
  import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
  import { authClient } from '~/utils/auth-client'

  definePageMeta({ middleware: 'guest', path: '/auth/verify-email' })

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
      defaultValue: email,
      disabled: email !== ''
    },
    {
      name: 'otp',
      type: 'otp',
      label: 'Verification code',
      placeholder: '-',
      length: 6,
      required: true
    }
  ]

  const schema = z.object({
    email: z.email('Enter a valid email address'),
    otp: z.string('Enter the 6-digit code from your email').length(6, 'Enter the 6-digit code from your email')
  })

  type Schema = z.output<typeof schema>

  async function onSubmit(event: FormSubmitEvent<Schema>) {
    const { error } = await authClient.emailOtp.verifyEmail({
      email: event.data.email,
      otp: event.data.otp
    })

    if (error) {
      toast.add({ color: 'error', title: 'Verification failed', description: error.message ?? 'Could not verify your email' })
      return
    }

    try {
      await $fetch('/api/auth/token', { method: 'POST' })
    } catch {
      toast.add({ color: 'error', title: 'Session not established', description: 'Sign in to start a secure session.' })
      return navigateTo('/auth/login', { replace: true })
    }

    return navigateTo('/dashboard', { replace: true })
  }

  const authForm = useTemplateRef('authForm')

  async function resendCode() {
    const target = authForm.value?.state.email || email
    const { error } = await authClient.emailOtp.sendVerificationOtp({
      email: target,
      type: 'email-verification'
    })

    toast.add({
      color: error ? 'error' : 'success',
      title: error ? 'Could not resend the code' : 'Code sent',
      description: error?.message ?? `A new 6-digit code was sent to ${target || 'your email'}.`
    })
  }
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center bg-default px-6 py-16">
    <UAuthForm ref="authForm" class="w-full max-w-sm" :validate-on="[]" :schema="schema" :fields="fields" :submit="{ label: 'Verify email' }" title="Verify your email" description="Enter the 6-digit code we sent you." icon="i-lucide-mail-check" @submit="onSubmit">
      <template #validation>
        <UButton color="neutral" variant="outline" label="Resend code" icon="i-lucide-refresh-cw" block @click="resendCode" />
      </template>
      <template #footer>
        Wrong email?
        <NuxtLink to="/auth/sign-up" class="font-medium text-primary">Sign up again</NuxtLink>.
      </template>
    </UAuthForm>
  </main>
</template>
