<script setup lang="ts">
  import { signUpSchema, type SignUpInput } from '@medcore/shared/schemas';
  import type { VerifiedHospitalsResponse } from '@medcore/shared/types';
  import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui';
  import { authClient } from '~/utils/auth-client';

  definePageMeta({ layout: 'auth', middleware: 'guest', path: '/auth/sign-up' });

  const toast = useToast();

  const { data: hospitals, status: hospitalsStatus } =
    await useFetch<VerifiedHospitalsResponse>('/api/hospitals');

  const hospitalItems = computed(() =>
    (hospitals.value?.hospitals ?? []).map((hospital) => ({
      label: hospital.name,
      value: hospital.id,
    })),
  );

  const noVerifiedHospitals = computed(
    () => hospitalsStatus.value === 'success' && hospitalItems.value.length === 0,
  );

  const fields: AuthFormField[] = [
    {
      name: 'name',
      type: 'text',
      label: 'Name',
      placeholder: 'Enter your name',
      required: true,
    },
    {
      name: 'email',
      type: 'email',
      label: 'Email',
      placeholder: 'Enter your email',
      required: true,
    },
    {
      name: 'password',
      type: 'password',
      label: 'Password',
      placeholder: 'At least 8 characters',
      required: true,
    },
    {
      name: 'hospitalId',
      type: 'select',
      label: 'Hospital',
      description: 'You will book appointments at this hospital.',
      required: true,
    },
  ];

  async function onSubmit(event: FormSubmitEvent<SignUpInput>) {
    const { error } = await authClient.signUp.email({
      name: event.data.name,
      email: event.data.email,
      password: event.data.password,
      hospitalId: event.data.hospitalId,
    });

    if (error) {
      toast.add({
        color: 'error',
        title: 'Sign up failed',
        description: error.message ?? 'Could not create your account',
      });
      return;
    }

    return navigateTo(
      { path: '/auth/verify-email', query: { email: event.data.email } },
      { replace: true },
    );
  }
</script>

<template>
  <UAuthForm
    class="w-full max-w-sm"
    :validate-on="[]"
    :schema="signUpSchema"
    :fields="fields"
    :submit="{ label: 'Sign up', disabled: noVerifiedHospitals }"
    title="Create your account"
    description="Sign up for MedCore."
    icon="i-lucide-user-plus"
    @submit="onSubmit"
  >
    <template #hospitalId-field="{ state }">
      <USelectMenu
        v-model="state.hospitalId"
        :items="hospitalItems"
        value-key="value"
        label-key="label"
        placeholder="Choose your hospital"
        class="w-full"
      />
    </template>
    <template v-if="noVerifiedHospitals" #validation>
      <UAlert
        color="warning"
        variant="subtle"
        icon="i-lucide-building-2"
        title="No verified hospitals available"
        description="Self-registration opens once a hospital is verified by a Super Admin."
      />
    </template>
    <template #footer>
      Already have an account?
      <NuxtLink to="/auth/login" class="font-medium text-primary">Sign in</NuxtLink>.
    </template>
  </UAuthForm>
</template>
