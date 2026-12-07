<script setup lang="ts">
  import * as z from 'zod'
  import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
  import { authClient } from '~/utils/auth-client'

  definePageMeta({ middleware: 'guest', path: '/auth/login' })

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
      name: 'password',
      type: 'password',
      label: 'Password',
      placeholder: 'Enter your password',
      required: true
    }
  ]

  const schema = z.object({
    email: z.email('Enter a valid email address'),
    password: z.string('Password must be at least 8 characters').min(8, 'Password must be at least 8 characters').max(128, 'Password must be at most 128 characters')
  })

  type Schema = z.output<typeof schema>

  async function onSubmit(event: FormSubmitEvent<Schema>) {
    const { error } = await authClient.signIn.email({
      email: event.data.email,
      password: event.data.password
    })

    if (error) {
      if (error.status === 403) {
        toast.add({
          color: 'error',
          title: 'Verify your email',
          description: 'Your email must be verified before you can sign in.'
        })

        return navigateTo({ path: '/auth/verify-email', query: { email: event.data.email } }, { replace: true })
      }

      toast.add({ color: 'error', title: 'Sign in failed', description: error.message ?? 'Invalid email or password' })
      return
    }

    // Establish the 15-minute access token and this device's refresh family.
    try {
      await $fetch('/api/auth/token', { method: 'POST' })
    } catch {
      toast.add({ color: 'error', title: 'Session not established', description: 'Sign in again to start a secure session.' })
      return
    }

    return navigateTo('/dashboard', { replace: true })
  }
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center bg-default px-6 py-16">
    <UAuthForm class="w-full max-w-sm" :validate-on="[]" :schema="schema" :fields="fields" :submit="{ label: 'Sign in' }" title="Welcome back" description="Sign in to your MedCore account." icon="i-lucide-lock" @submit="onSubmit">
      <template #password-hint>
        <NuxtLink to="/auth/forgot-password" class="font-medium text-primary">Forgot password?</NuxtLink>
      </template>
      <template #footer>
        Don't have an account?
        <NuxtLink to="/auth/sign-up" class="font-medium text-primary">Sign up</NuxtLink>.
      </template>
    </UAuthForm>
  </main>
</template>
