<script setup lang="ts">
  import * as z from 'zod'
  import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
  import { authClient } from '~/utils/auth-client'

  definePageMeta({ middleware: 'guest', path: '/auth/sign-up' })

  const toast = useToast()

  const { data: hospitals } = await useFetch<{ hospitals: Array<{ id: string; name: string }> }>('/api/hospitals')

  const hospitalItems = (hospitals.value?.hospitals ?? []).map((hospital) => ({
    label: hospital.name,
    value: hospital.id
  }))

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
    },
    {
      name: 'hospitalId',
      type: 'select',
      label: 'Hospital',
      placeholder: 'Choose your hospital',
      description: 'You will book appointments at this hospital.',
      items: hospitalItems,
      required: true
    }
  ]

  const schema = z.object({
    name: z.string('Name is required').min(1, 'Name is required'),
    email: z.email('Enter a valid email address'),
    password: z.string('Password must be at least 8 characters').min(8, 'Password must be at least 8 characters').max(128, 'Password must be at most 128 characters'),
    hospitalId: z.string('Choose a hospital').min(1, 'Choose a hospital')
  })

  type Schema = z.output<typeof schema>

  async function onSubmit(event: FormSubmitEvent<Schema>) {
    const { error } = await authClient.signUp.email({
      name: event.data.name,
      email: event.data.email,
      password: event.data.password,
      hospitalId: event.data.hospitalId
    })

    if (error) {
      toast.add({
        color: 'error',
        title: 'Sign up failed',
        description: error.message ?? 'Could not create your account'
      })
      return
    }

    return navigateTo({ path: '/auth/verify-email', query: { email: event.data.email } }, { replace: true })
  }
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center bg-default px-6 py-16">
    <UAuthForm class="w-full max-w-sm" :validate-on="[]" :schema="schema" :fields="fields" :submit="{ label: 'Sign up' }" title="Create your account" description="Sign up for MedCore." icon="i-lucide-user-plus" @submit="onSubmit">
      <template #footer>
        Already have an account?
        <NuxtLink to="/auth/login" class="font-medium text-primary">Sign in</NuxtLink>.
      </template>
    </UAuthForm>
  </main>
</template>
