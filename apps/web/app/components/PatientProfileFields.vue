<script setup lang="ts">
  import { BLOOD_GROUP_ITEMS, PATIENT_GENDER_ITEMS, type PatientFormState } from '~/utils/clinical';

  const state = defineModel<PatientFormState>('state', { required: true });

  // Shows the explanatory sentence under each section heading.
  defineProps<{
    described?: boolean;
  }>();
</script>

<template>
  <div class="space-y-5">
    <div v-if="described">
      <h3 class="text-sm font-medium text-highlighted">Demographics &amp; Contact</h3>
      <p class="text-sm text-muted">
        Core details used by receptionists, nurses, and doctors during visits.
      </p>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField name="dateOfBirth" label="Date of birth" required>
        <UInput v-model="state.dateOfBirth" type="date" class="w-full" />
      </UFormField>

      <UFormField name="gender" label="Gender" required>
        <USelect
          v-model="state.gender"
          :items="PATIENT_GENDER_ITEMS"
          value-key="value"
          label-key="label"
          class="w-full"
        />
      </UFormField>

      <UFormField name="bloodGroup" label="Blood group" hint="Optional">
        <USelect
          v-model="state.bloodGroup"
          :items="BLOOD_GROUP_ITEMS"
          value-key="value"
          label-key="label"
          class="w-full"
        />
      </UFormField>

      <UFormField name="phone" label="Phone" hint="Optional">
        <UInput v-model="state.phone" placeholder="+1 555-0140" class="w-full" />
      </UFormField>
    </div>

    <section class="space-y-3 border-t border-default pt-4">
      <div>
        <h3 class="text-sm font-medium text-highlighted">Emergency contact</h3>
        <p v-if="described" class="text-sm text-muted">
          Someone the care team can notify in an emergency.
        </p>
      </div>

      <div class="grid gap-4 sm:grid-cols-3">
        <UFormField name="emergencyContactName" label="Name" hint="Optional">
          <UInput v-model="state.emergencyContactName" placeholder="Full name" class="w-full" />
        </UFormField>

        <UFormField name="emergencyContactPhone" label="Phone" hint="Optional">
          <UInput v-model="state.emergencyContactPhone" placeholder="+1 555-0199" class="w-full" />
        </UFormField>

        <UFormField name="emergencyContactRelation" label="Relationship" hint="Optional">
          <UInput
            v-model="state.emergencyContactRelation"
            placeholder="Spouse, Parent..."
            class="w-full"
          />
        </UFormField>
      </div>
    </section>

    <section class="space-y-3 border-t border-default pt-4">
      <div class="flex items-center justify-between gap-4">
        <div>
          <h3 class="text-sm font-medium text-highlighted">Address</h3>
          <p v-if="described" class="text-sm text-muted">Optional mailing and billing address.</p>
        </div>

        <USwitch v-model="state.includeAddress" label="Include address" size="sm" />
      </div>

      <div v-if="state.includeAddress" class="grid gap-4 sm:grid-cols-2">
        <UFormField name="address.line1" label="Line 1" required class="sm:col-span-2">
          <UInput v-model="state.addressLine1" placeholder="123 Main Street" class="w-full" />
        </UFormField>

        <UFormField name="address.line2" label="Line 2" hint="Optional" class="sm:col-span-2">
          <UInput v-model="state.addressLine2" placeholder="Apt 4B" class="w-full" />
        </UFormField>

        <UFormField name="address.city" label="City" required>
          <UInput v-model="state.addressCity" placeholder="Austin" class="w-full" />
        </UFormField>

        <UFormField name="address.state" label="State / Province" required>
          <UInput v-model="state.addressState" placeholder="TX" class="w-full" />
        </UFormField>

        <UFormField name="address.postalCode" label="Postal code" required>
          <UInput v-model="state.addressPostalCode" placeholder="78701" class="w-full" />
        </UFormField>

        <UFormField name="address.country" label="Country" required>
          <UInput v-model="state.addressCountry" placeholder="United States" class="w-full" />
        </UFormField>
      </div>
    </section>
  </div>
</template>
