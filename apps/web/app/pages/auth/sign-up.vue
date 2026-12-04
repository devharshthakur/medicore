<script setup lang="ts">
  import * as z from 'zod'
  import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
  import { authClient } from '~/utils/auth-client'

  definePageMeta({ middleware: 'guest' })

  const toast = useToast()

  const fields: AuthFormField[] = [
    {
      name: 'name',
      type: 'text',
      label: 'Name',
      placeholder: 'Enter your name',
      required: true
    },
    {
      name: 'email',
      type: 'email',
      label: 'Email',
      placeholder: 'Enter your email',
      required: true
    },
    {
      name: 'password',
      type: 'password',
      label: 'Password',
      placeholder: 'At least 8 characters',
      required: true
    }
  ]

  const schema = z.object({
    name: z.string('Name is required').min(1, 'Name is required'),
    email: z.email('Enter a valid email address'),
    password: z.string('Password must be at least 8 characters').min(8, 'Password must be at least 8 characters').max(128, 'Password must be at most 128 characters')
  })

  type Schema = z.output<typeof schema>

  async function onSubmit(event: FormSubmitEvent<Schema>) {
    const { error } = await authClient.signUp.email({
      name: event.data.name,
      email: event.data.email,
      password: event.data.password
    })

    if (error) {
      toast.add({
        color: 'error',
        title: 'Sign up failed',
        description: error.message ?? 'Could not create your account'
      })
      return
    }

    return navigateTo('/dashboard', { replace: true })
  }
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center bg-default px-6 py-16">
    <UAuthForm class="w-full max-w-sm" :schema="schema" :fields="fields" :submit="{ label: 'Sign up' }" title="Create your account" description="Sign up for MedCore." icon="i-lucide-user-plus" @submit="onSubmit">
      <template #footer>
        Already have an account?
        <NuxtLink to="/auth/login" class="font-medium text-primary">Sign in</NuxtLink>.
      </template>
    </UAuthForm>
  </main>
</template>
