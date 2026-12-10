<script setup lang="ts">
  import type { ApiErrorCode } from '@medcore/shared/errors'
  import {
    acceptInvitationFormSchema,
    type AcceptInvitationFormInput
  } from '@medcore/shared/schemas'
  import type { AcceptInvitationResponse } from '@medcore/shared/types'
  import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
  import { apiFetch, extractApiError } from '~/utils/api'

  definePageMeta({
    layout: 'auth',
    middleware: 'guest',
    path: '/auth/accept-invitation'
  })

  interface TerminalErrorState {
    title: string
    description: string
    icon: string
    showSignIn?: boolean
  }

  const TERMINAL_INVITATION_ERRORS: Partial<
    Record<ApiErrorCode, TerminalErrorState>
  > = {
    INVITATION_NOT_FOUND: {
      title: 'Invitation link is invalid',
      description:
        'This invitation could not be found or was revoked. Ask your administrator for a new link.',
      icon: 'i-lucide-mail-x'
    },
    INVITATION_ALREADY_USED: {
      title: 'Invitation already accepted',
      description:
        'This single-use link has already been used to create an account. Sign in to continue.',
      icon: 'i-lucide-check-circle-2',
      showSignIn: true
    },
    INVITATION_EXPIRED: {
      title: 'Invitation link expired',
      description:
        'Invitation links expire after 24 hours. Ask your administrator to send a fresh invitation.',
      icon: 'i-lucide-clock-alert'
    },
    HOSPITAL_UNVERIFIED: {
      title: 'Hospital unavailable',
      description:
        'The hospital for this invitation is not currently active. Contact your administrator for help.',
      icon: 'i-lucide-building-2'
    },
    INVITATION_ROLE_INVALID: {
      title: 'Invitation role unavailable',
      description:
        'The role attached to this invitation is no longer valid. Ask your administrator for a new invitation.',
      icon: 'i-lucide-shield-alert'
    },
    INVITATION_EXISTING_USER: {
      title: 'Account already exists',
      description:
        'An account with this email address already exists. Sign in or reset your password instead.',
      icon: 'i-lucide-user-check',
      showSignIn: true
    }
  }

  const route = useRoute()
  const toast = useToast()

  const token = computed(() =>
    typeof route.query.token === 'string' ? route.query.token.trim() : ''
  )
  const tokenUsable = computed(
    () => token.value.length >= 20 && token.value.length <= 200
  )
  const submitting = shallowRef(false)
  const terminalError = shallowRef<TerminalErrorState | null>(null)

  watch(token, () => {
    terminalError.value = null
  })

  const fields: AuthFormField[] = [
    {
      name: 'name',
      type: 'text',
      label: 'Full name',
      placeholder: 'Enter your full name',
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
      name: 'confirmPassword',
      type: 'password',
      label: 'Confirm password',
      placeholder: 'Re-enter your password',
      required: true
    }
  ]

  async function onSubmit(event: FormSubmitEvent<AcceptInvitationFormInput>) {
    if (!tokenUsable.value || submitting.value) {
      return
    }

    submitting.value = true

    try {
      const response = await apiFetch<AcceptInvitationResponse>(
        '/api/invitations/accept',
        {
          method: 'POST',
          skipAuthRefresh: true,
          body: {
            token: token.value,
            name: event.data.name,
            password: event.data.password
          }
        }
      )

      toast.add({
        color: response.verificationSent ? 'success' : 'warning',
        title: 'Account created',
        description:
          response.verificationSent ?
            `Enter the 6-digit verification code sent to ${response.user.email}.`
          : 'Your account was created. Use Resend code on the next step to get a verification code.'
      })

      return navigateTo(
        {
          path: '/auth/verify-email',
          query: {
            email: response.user.email,
            ...(response.verificationSent ? {} : { verificationSent: 'false' })
          }
        },
        { replace: true }
      )
    } catch (error) {
      const parsed = extractApiError(error, 'Could not accept this invitation')
      const terminal =
        parsed.code ? TERMINAL_INVITATION_ERRORS[parsed.code] : undefined

      if (terminal) {
        terminalError.value = terminal
        return
      }

      toast.add({
        color: 'error',
        title: 'Could not accept invitation',
        description: parsed.message
      })
    } finally {
      submitting.value = false
    }
  }
</script>

<template>
  <UAuthForm
    v-if="tokenUsable && !terminalError"
    class="w-full max-w-sm"
    :validate-on="[]"
    :schema="acceptInvitationFormSchema"
    :fields="fields"
    :loading="submitting"
    :submit="{ label: 'Create account' }"
    title="Accept your invitation"
    description="Set your name and password to join MedCore. You will verify your email next."
    icon="i-lucide-mail-open"
    @submit="onSubmit"
  >
    <template #footer>
      Already have an account?
      <NuxtLink to="/auth/login" class="font-medium text-primary"
        >Sign in</NuxtLink
      >.
    </template>
  </UAuthForm>

  <div v-else class="flex w-full max-w-sm flex-col items-center text-center">
    <div
      class="mb-4 flex size-12 items-center justify-center rounded-full bg-elevated text-highlighted ring ring-default"
    >
      <UIcon
        :name="terminalError?.icon ?? 'i-lucide-link-2-off'"
        class="size-6"
      />
    </div>
    <h1 class="text-2xl font-semibold text-highlighted">
      {{ terminalError?.title ?? 'Invitation link is missing' }}
    </h1>
    <p class="mt-2 text-pretty text-muted">
      {{
        terminalError?.description ??
        'Open the full single-use invitation link from your email to finish creating your account.'
      }}
    </p>
    <div class="mt-6 flex flex-wrap justify-center gap-2">
      <UButton
        to="/auth/login"
        :label="terminalError?.showSignIn ? 'Go to sign in' : 'Back to sign in'"
        color="primary"
      />
      <UButton
        v-if="terminalError?.showSignIn"
        to="/auth/forgot-password"
        label="Reset password"
        color="neutral"
        variant="outline"
      />
    </div>
  </div>
</template>
