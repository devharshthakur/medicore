<script setup lang="ts">
  import {
    BLOOD_GROUPS,
    PATIENT_GENDERS,
    type BloodGroup,
    type PatientGender,
  } from '@medcore/shared/constants';
  import {
    upsertOwnPatientProfileSchema,
    type UpsertOwnPatientProfileInput,
  } from '@medcore/shared/schemas';
  import type { PatientDto, PatientResponse } from '@medcore/shared/types';
  import type { FormSubmitEvent } from '@nuxt/ui';
  import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
  import { useAuth } from '~/composables/useAuth';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatGender } from '~/utils/clinical';
  import { ownPatientProfileQueryOptions } from '~/utils/queries';

  definePageMeta({
    layout: 'dashboard',
    middleware: ['auth', 'role'],
    roles: ['patient'],
    path: '/profile',
  });

  const toast = useToast();
  const queryClient = useQueryClient();
  const { user, suspense: authSuspense } = useAuth();

  const profileQuery = useQuery(ownPatientProfileQueryOptions());

  onServerPrefetch(async () => {
    await authSuspense();
    await profileQuery.suspense();
  });

  const genderItems = PATIENT_GENDERS.map((gender) => ({
    label: formatGender(gender),
    value: gender,
  }));

  const bloodGroupItems = [
    { label: 'Not specified', value: 'none' },
    ...BLOOD_GROUPS.map((group) => ({
      label: group,
      value: group,
    })),
  ];

  const form = reactive({
    dateOfBirth: '',
    gender: 'prefer_not_to_say' as PatientGender,
    bloodGroup: 'none' as 'none' | BloodGroup,
    phone: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactRelation: '',
    includeAddress: false,
    addressLine1: '',
    addressLine2: '',
    addressCity: '',
    addressState: '',
    addressPostalCode: '',
    addressCountry: '',
  });

  function populateForm(patient: PatientDto | null) {
    if (!patient) {
      return;
    }

    form.dateOfBirth = patient.dateOfBirth;
    form.gender = patient.gender;
    form.bloodGroup = patient.bloodGroup ?? 'none';
    form.phone = patient.phone ?? '';
    form.emergencyContactName = patient.emergencyContactName ?? '';
    form.emergencyContactPhone = patient.emergencyContactPhone ?? '';
    form.emergencyContactRelation = patient.emergencyContactRelation ?? '';
    form.includeAddress = patient.address !== null;
    form.addressLine1 = patient.address?.line1 ?? '';
    form.addressLine2 = patient.address?.line2 ?? '';
    form.addressCity = patient.address?.city ?? '';
    form.addressState = patient.address?.state ?? '';
    form.addressPostalCode = patient.address?.postalCode ?? '';
    form.addressCountry = patient.address?.country ?? '';
  }

  watch(
    () => profileQuery.data.value?.patient,
    (patient) => {
      if (patient) {
        populateForm(patient);
      }
    },
    { immediate: true },
  );

  const normalizedFormState = computed(() => ({
    dateOfBirth: form.dateOfBirth,
    gender: form.gender,
    bloodGroup: form.bloodGroup === 'none' ? null : form.bloodGroup,
    phone: form.phone,
    emergencyContactName: form.emergencyContactName,
    emergencyContactPhone: form.emergencyContactPhone,
    emergencyContactRelation: form.emergencyContactRelation,
    address: form.includeAddress
      ? {
          line1: form.addressLine1,
          line2: form.addressLine2,
          city: form.addressCity,
          state: form.addressState,
          postalCode: form.addressPostalCode,
          country: form.addressCountry,
        }
      : null,
  }));

  const saveMutation = useMutation({
    mutationFn: (payload: UpsertOwnPatientProfileInput) =>
      apiFetch<PatientResponse>('/api/patients/me', {
        method: 'PUT',
        body: payload,
      }),
    onSuccess: async (data) => {
      const wasNew = !profileQuery.data.value?.patient;
      toast.add({
        color: 'success',
        title: wasNew ? 'Health profile created' : 'Health profile saved',
        description: wasNew
          ? `Your Medical Record Number (${data.patient.mrn}) is now active.`
          : 'Your demographics, emergency contact, and address were updated.',
      });
      await queryClient.invalidateQueries({ queryKey: ['patients', 'me'] });
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: 'Could not save profile',
        description: extractApiError(error, 'Failed to save patient profile').message,
      });
    },
  });

  function onSubmit(event: FormSubmitEvent<UpsertOwnPatientProfileInput>) {
    saveMutation.mutate(event.data);
  }

  const patient = computed(() => profileQuery.data.value?.patient ?? null);

  const errorMessage = computed(() =>
    profileQuery.error.value
      ? extractApiError(profileQuery.error.value, 'Could not load your health profile').message
      : null,
  );
</script>

<template>
  <UDashboardPanel id="patient-profile">
    <template #header>
      <UDashboardNavbar title="My Health Profile">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UBadge
            v-if="patient"
            :label="`MRN: ${patient.mrn}`"
            color="primary"
            variant="subtle"
            icon="i-lucide-id-card"
          />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Could not load profile"
          :description="errorMessage"
        >
          <template #actions>
            <UButton
              label="Try again"
              color="error"
              variant="outline"
              size="xs"
              @click="profileQuery.refetch()"
            />
          </template>
        </UAlert>

        <template v-else>
          <UAlert
            v-if="!profileQuery.isPending.value && !patient"
            color="info"
            variant="subtle"
            icon="i-lucide-clipboard-plus"
            title="Complete your clinical profile"
            description="Add your date of birth, contact details, and emergency contact so your hospital team can assign your Medical Record Number (MRN)."
          />

          <UCard variant="subtle">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p class="font-semibold text-highlighted">{{ user?.name }}</p>
                <p class="text-sm text-muted">
                  {{ user?.email }} · {{ user?.hospitalName ?? 'Assigned hospital' }}
                </p>
              </div>
              <UBadge
                :label="patient ? 'Profile active' : 'Setup required'"
                :color="patient ? 'success' : 'warning'"
                variant="subtle"
              />
            </div>
          </UCard>

          <UCard>
            <UForm
              :schema="upsertOwnPatientProfileSchema"
              :state="normalizedFormState"
              class="space-y-6"
              @submit="onSubmit"
            >
              <div class="space-y-4">
                <div>
                  <h2 class="text-base font-semibold text-highlighted">Demographics & Contact</h2>
                  <p class="text-sm text-muted">
                    Core details used by receptionists, nurses, and doctors during visits.
                  </p>
                </div>

                <div class="grid gap-4 sm:grid-cols-2">
                  <UFormField name="dateOfBirth" label="Date of birth" required>
                    <UInput v-model="form.dateOfBirth" type="date" class="w-full" />
                  </UFormField>

                  <UFormField name="gender" label="Gender" required>
                    <USelect
                      v-model="form.gender"
                      :items="genderItems"
                      value-key="value"
                      label-key="label"
                      class="w-full"
                    />
                  </UFormField>

                  <UFormField name="bloodGroup" label="Blood group" hint="Optional">
                    <USelect
                      v-model="form.bloodGroup"
                      :items="bloodGroupItems"
                      value-key="value"
                      label-key="label"
                      class="w-full"
                    />
                  </UFormField>

                  <UFormField name="phone" label="Phone number" hint="Optional">
                    <UInput v-model="form.phone" placeholder="+1 555-0140" class="w-full" />
                  </UFormField>
                </div>
              </div>

              <div class="space-y-4 border-t border-default pt-6">
                <div>
                  <h2 class="text-base font-semibold text-highlighted">Emergency Contact</h2>
                  <p class="text-sm text-muted">
                    Someone the care team can notify in an emergency.
                  </p>
                </div>

                <div class="grid gap-4 sm:grid-cols-3">
                  <UFormField name="emergencyContactName" label="Contact name" hint="Optional">
                    <UInput
                      v-model="form.emergencyContactName"
                      placeholder="Full name"
                      class="w-full"
                    />
                  </UFormField>

                  <UFormField name="emergencyContactPhone" label="Contact phone" hint="Optional">
                    <UInput
                      v-model="form.emergencyContactPhone"
                      placeholder="+1 555-0199"
                      class="w-full"
                    />
                  </UFormField>

                  <UFormField name="emergencyContactRelation" label="Relationship" hint="Optional">
                    <UInput
                      v-model="form.emergencyContactRelation"
                      placeholder="Spouse, Parent..."
                      class="w-full"
                    />
                  </UFormField>
                </div>
              </div>

              <div class="space-y-4 border-t border-default pt-6">
                <div class="flex items-center justify-between gap-4">
                  <div>
                    <h2 class="text-base font-semibold text-highlighted">Residential Address</h2>
                    <p class="text-sm text-muted">Optional mailing and billing address.</p>
                  </div>
                  <USwitch v-model="form.includeAddress" label="Include address" />
                </div>

                <div v-if="form.includeAddress" class="grid gap-4 sm:grid-cols-2">
                  <UFormField
                    name="address.line1"
                    label="Address line 1"
                    required
                    class="sm:col-span-2"
                  >
                    <UInput
                      v-model="form.addressLine1"
                      placeholder="123 Main Street"
                      class="w-full"
                    />
                  </UFormField>

                  <UFormField
                    name="address.line2"
                    label="Address line 2"
                    hint="Optional"
                    class="sm:col-span-2"
                  >
                    <UInput v-model="form.addressLine2" placeholder="Apt 4B" class="w-full" />
                  </UFormField>

                  <UFormField name="address.city" label="City" required>
                    <UInput v-model="form.addressCity" placeholder="Austin" class="w-full" />
                  </UFormField>

                  <UFormField name="address.state" label="State / Province" required>
                    <UInput v-model="form.addressState" placeholder="TX" class="w-full" />
                  </UFormField>

                  <UFormField name="address.postalCode" label="Postal code" required>
                    <UInput v-model="form.addressPostalCode" placeholder="78701" class="w-full" />
                  </UFormField>

                  <UFormField name="address.country" label="Country" required>
                    <UInput
                      v-model="form.addressCountry"
                      placeholder="United States"
                      class="w-full"
                    />
                  </UFormField>
                </div>
              </div>

              <div class="flex justify-end border-t border-default pt-4">
                <UButton
                  type="submit"
                  :label="patient ? 'Save profile' : 'Create health profile'"
                  icon="i-lucide-save"
                  :loading="saveMutation.isPending.value"
                />
              </div>
            </UForm>
          </UCard>
        </template>
      </div>
    </template>
  </UDashboardPanel>
</template>
