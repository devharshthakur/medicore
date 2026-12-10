<script setup lang="ts">
  import { loginSchema, type LoginInput } from '@medcore/shared/schemas';
  import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui';
  import { apiFetch } from '~/utils/api';
  import { authClient } from '~/utils/auth-client';
  import { getSessionUser } from '~/utils/session';

  definePageMeta({ layout: 'auth', middleware: 'guest', path: '/auth/login' });

  const route = useRoute();
  const toast = useToast();

  const email = typeof route.query.email === 'string' ? route.query.email : '';

  const fields: AuthFormField[] = [
    {
      name: 'email',
      type: 'email',
      label: 'Email',
      placeholder: 'Enter your email',
      required: true,
      defaultValue: email,
    },
    {
      name: 'password',
      type: 'password',
      label: 'Password',
      placeholder: 'Enter your password',
      required: true,
    },
  ];

  async function onSubmit(event: FormSubmitEvent<LoginInput>) {
    const { error } = await authClient.signIn.email({
      email: event.data.email,
      password: event.data.password,
    });

    if (error) {
      if (error.code === 'EMAIL_NOT_VERIFIED') {
        toast.add({
          color: 'error',
          title: 'Verify your email',
          description: 'Your email must be verified before you can sign in.',
        });

        return navigateTo(
          { path: '/auth/verify-email', query: { email: event.data.email } },
          { replace: true },
        );
      }

      toast.add({
        color: 'error',
        title: 'Sign in failed',
        description: error.message ?? 'Invalid email or password',
      });
      return;
    }

    try {
      await apiFetch('/api/auth/token', {
        method: 'POST',
        skipAuthRefresh: true,
      });
      await getSessionUser({ force: true });
    } catch {
      toast.add({
        color: 'error',
        title: 'Session not established',
        description: 'Sign in again to start a secure session.',
      });
      return;
    }

    return navigateTo('/dashboard', { replace: true });
  }
</script>

<template>
  <UAuthForm
    class="w-full max-w-sm"
    :validate-on="[]"
    :schema="loginSchema"
    :fields="fields"
    :submit="{ label: 'Sign in' }"
    title="Welcome back"
    description="Sign in to your MedCore account."
    icon="i-lucide-lock"
    @submit="onSubmit"
  >
    <template #password-hint>
      <NuxtLink to="/auth/forgot-password" class="font-medium text-primary"
        >Forgot password?</NuxtLink
      >
    </template>
    <template #footer>
      Don't have an account?
      <NuxtLink to="/auth/sign-up" class="font-medium text-primary">Sign up</NuxtLink>.
    </template>
  </UAuthForm>
</template>
