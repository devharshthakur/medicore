<script setup lang="ts">
  import {
    verifyEmailSchema,
    type VerifyEmailInput
  } from '@medcore/shared/schemas'
  import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
  import * as z from 'zod'
  import { apiFetch } from '~/utils/api'
  import { authClient } from '~/utils/auth-client'
  import { getSessionUser } from '~/utils/session'

  definePageMeta({
    layout: 'auth',
    middleware: 'guest',
    path: '/auth/verify-email'
  })

  // UAuthForm binds `type: 'otp'` to UPinInput, which models digits as a string array.
  const verifyEmailFormSchema = z.object({
    email: verifyEmailSchema.shape.email,
    otp: z.preprocess(
      (value) => (Array.isArray(value) ? value.join('') : value),
      verifyEmailSchema.shape.otp
    )
  })

  const route = useRoute()
  const toast = useToast()

  const email = typeof route.query.email === 'string' ? route.query.email : ''
  const initialDeliveryFailed = computed(
    () => route.query.verificationSent === 'false'
  )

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

  async function onSubmit(event: FormSubmitEvent<VerifyEmailInput>) {
    const { error } = await authClient.emailOtp.verifyEmail({
      email: event.data.email,
      otp: event.data.otp
    })

    if (error) {
      toast.add({
        color: 'error',
        title: 'Verification failed',
        description: error.message ?? 'Could not verify your email'
      })
      return
    }

    try {
      await apiFetch('/api/auth/token', {
        method: 'POST',
        skipAuthRefresh: true
      })
      await getSessionUser({ force: true })
    } catch {
      toast.add({
        color: 'error',
        title: 'Session not established',
        description: 'Sign in to start a secure session.'
      })
      return navigateTo(
        { path: '/auth/login', query: { email: event.data.email } },
        { replace: true }
      )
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
      description:
        error?.message ??
        `A new 6-digit code was sent to ${target || 'your email'}.`
    })
  }
</script>

<template>
  <UAuthForm
    ref="authForm"
    class="w-full max-w-sm"
    :validate-on="[]"
    :schema="verifyEmailFormSchema"
    :fields="fields"
    :submit="{ label: 'Verify email' }"
    title="Verify your email"
    description="Enter the 6-digit code we sent you."
    icon="i-lucide-mail-check"
    @submit="onSubmit"
  >
    <template #validation>
      <div class="space-y-3">
        <UAlert
          v-if="initialDeliveryFailed"
          color="warning"
          variant="subtle"
          icon="i-lucide-mail-warning"
          title="Verification code was not sent"
          description="Your account was created, but the verification email could not be delivered. Use Resend code to request a new one."
        />
        <UButton
          color="neutral"
          variant="outline"
          label="Resend code"
          icon="i-lucide-refresh-cw"
          block
          @click="resendCode"
        />
      </div>
    </template>
    <template #footer>
      Wrong email?
      <NuxtLink to="/auth/sign-up" class="font-medium text-primary"
        >Sign up again</NuxtLink
      >.
    </template>
  </UAuthForm>
</template>
