<script setup lang="ts">
  import { DAYS_OF_WEEK, type DayOfWeek } from '@medcore/shared/constants';
  import {
    replaceDoctorAvailabilitySchema,
    type ReplaceDoctorAvailabilityInput,
  } from '@medcore/shared/schemas';
  import type { DoctorAvailabilityResponse, DoctorDto } from '@medcore/shared/types';
  import { useApiMutation } from '~/composables/useApiMutation';
  import { apiFetch, extractApiError } from '~/utils/api';
  import { formatDayOfWeek } from '~/utils/clinical';

  const props = defineProps<{
    doctor: DoctorDto | null;
    canEdit: boolean;
  }>();

  const emit = defineEmits<{
    close: [];
  }>();

  const toast = useToast();

  interface EditableAvailabilityRule {
    key: string;
    departmentId: string;
    dayOfWeek: DayOfWeek;
    startTime: string;
    endTime: string;
    slotDurationMinutes: number;
    isActive: boolean;
  }

  const availabilityRules = ref<EditableAvailabilityRule[]>([]);
  const availabilityError = shallowRef<string | null>(null);

  watch(
    () => props.doctor,
    (doctor, previousDoctor) => {
      if (!doctor || previousDoctor !== null) {
        return;
      }

      availabilityError.value = null;
      availabilityRules.value = doctor.availability.map((rule) => ({
        key: rule.id,
        departmentId: rule.departmentId,
        dayOfWeek: rule.dayOfWeek as DayOfWeek,
        startTime: rule.startTime,
        endTime: rule.endTime,
        slotDurationMinutes: rule.slotDurationMinutes,
        isActive: rule.isActive,
      }));
    },
  );

  function addAvailabilityRule() {
    if (!props.doctor) {
      return;
    }

    const defaultDepartmentId =
      props.doctor.departments.find((dept) => dept.isPrimary)?.id ??
      props.doctor.departments[0]?.id ??
      '';

    availabilityRules.value.push({
      key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      departmentId: defaultDepartmentId,
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '12:00',
      slotDurationMinutes: 30,
      isActive: true,
    });
  }

  function removeAvailabilityRule(key: string) {
    availabilityRules.value = availabilityRules.value.filter((rule) => rule.key !== key);
  }

  const availabilityDepartmentItems = computed(() =>
    (props.doctor?.departments ?? []).map((dept) => ({
      label: dept.name,
      value: dept.id,
    })),
  );

  const dayOfWeekItems = DAYS_OF_WEEK.map((day) => ({
    label: formatDayOfWeek(day),
    value: day,
  }));

  const availabilityMutation = useApiMutation({
    mutationFn: ({
      doctorId,
      payload,
    }: {
      doctorId: string;
      payload: ReplaceDoctorAvailabilityInput;
    }) =>
      apiFetch<DoctorAvailabilityResponse>(
        `/api/doctors/${encodeURIComponent(doctorId)}/availability`,
        {
          method: 'PUT',
          body: payload,
        },
      ),
    error: { title: 'Could not save schedule', fallback: 'Failed to save weekly availability' },
    invalidate: ['doctors'],
    onSuccess: () => {
      const targetName = props.doctor?.name ?? 'Doctor';
      availabilityError.value = null;
      emit('close');
      toast.add({
        color: 'success',
        title: 'Weekly schedule saved',
        description: `Updated repeating availability for ${targetName}.`,
      });
    },
  });

  async function saveAvailability() {
    const doctor = props.doctor;

    if (!doctor) {
      return;
    }

    availabilityError.value = null;

    const parsed = replaceDoctorAvailabilitySchema.safeParse({
      rules: availabilityRules.value.map((rule) => ({
        departmentId: rule.departmentId,
        dayOfWeek: Number(rule.dayOfWeek),
        startTime: rule.startTime,
        endTime: rule.endTime,
        slotDurationMinutes: Number(rule.slotDurationMinutes),
        isActive: rule.isActive,
      })),
    });

    if (!parsed.success) {
      availabilityError.value =
        parsed.error.issues[0]?.message ?? 'Check schedule windows before saving.';
      return;
    }

    try {
      await availabilityMutation.mutateAsync({
        doctorId: doctor.id,
        payload: parsed.data,
      });
    } catch {
      availabilityError.value = extractApiError(
        availabilityMutation.error.value,
        'Failed to save weekly availability',
      ).message;
    }
  }
</script>

<template>
  <USlideover
    :open="doctor !== null"
    :title="doctor ? `${doctor.name} · Weekly Schedule` : 'Weekly Schedule'"
    :description="
      doctor && canEdit
        ? 'Configure repeating weekly consultation windows. Active windows on the same day cannot overlap.'
        : 'Repeating weekly consultation windows for this doctor.'
    "
    :ui="{ content: 'sm:max-w-xl', footer: 'justify-end' }"
    @update:open="
      (open) => {
        if (!open) emit('close');
      }
    "
  >
    <template #body>
      <div v-if="doctor" class="space-y-4">
        <UAlert
          v-if="availabilityError"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Schedule validation error"
          :description="availabilityError"
        />

        <template v-if="canEdit">
          <div class="flex items-center justify-between">
            <p class="text-sm text-muted">
              {{ availabilityRules.length }} window{{ availabilityRules.length === 1 ? '' : 's' }}
              configured
            </p>
            <UButton
              label="Add window"
              icon="i-lucide-plus"
              size="xs"
              variant="soft"
              :disabled="availabilityDepartmentItems.length === 0"
              @click="addAvailabilityRule"
            />
          </div>

          <UEmpty
            v-if="availabilityRules.length === 0"
            icon="i-lucide-calendar-clock"
            title="No weekly schedule configured"
            description="Add repeating consultation windows for each day this doctor sees patients."
          />

          <div v-else class="space-y-3">
            <UCard
              v-for="rule in availabilityRules"
              :key="rule.key"
              variant="subtle"
              :ui="{ body: 'space-y-3 p-4' }"
            >
              <div class="flex items-center justify-between gap-2">
                <USwitch v-model="rule.isActive" label="Active window" size="sm" />
                <UButton
                  icon="i-lucide-trash-2"
                  color="error"
                  variant="ghost"
                  size="xs"
                  aria-label="Remove window"
                  @click="removeAvailabilityRule(rule.key)"
                />
              </div>

              <div class="grid gap-3 sm:grid-cols-2">
                <UFormField label="Day of week">
                  <USelect
                    v-model="rule.dayOfWeek"
                    :items="dayOfWeekItems"
                    value-key="value"
                    label-key="label"
                    class="w-full"
                  />
                </UFormField>

                <UFormField label="Department">
                  <USelect
                    v-model="rule.departmentId"
                    :items="availabilityDepartmentItems"
                    value-key="value"
                    label-key="label"
                    class="w-full"
                  />
                </UFormField>

                <UFormField label="Start time">
                  <UInput v-model="rule.startTime" type="time" class="w-full" />
                </UFormField>

                <UFormField label="End time">
                  <UInput v-model="rule.endTime" type="time" class="w-full" />
                </UFormField>

                <UFormField label="Slot duration (minutes)" class="sm:col-span-2">
                  <UInput
                    v-model.number="rule.slotDurationMinutes"
                    type="number"
                    min="10"
                    max="120"
                    step="5"
                    class="w-full"
                  />
                </UFormField>
              </div>
            </UCard>
          </div>
        </template>

        <template v-else>
          <UEmpty
            v-if="doctor.availability.length === 0"
            icon="i-lucide-calendar-clock"
            title="No weekly hours published"
            description="This doctor does not have repeating consultation hours configured yet."
          />

          <div v-else class="space-y-2">
            <UCard
              v-for="rule in doctor.availability"
              :key="rule.id"
              variant="subtle"
              :ui="{ body: 'flex items-center justify-between gap-3 p-3.5' }"
            >
              <div>
                <p class="font-medium text-highlighted">
                  {{ formatDayOfWeek(rule.dayOfWeek) }} · {{ rule.startTime }} –
                  {{ rule.endTime }}
                </p>
                <p class="text-xs text-muted">
                  {{ rule.departmentName }} · {{ rule.slotDurationMinutes }}-minute slots
                </p>
              </div>
              <UBadge
                :label="rule.isActive ? 'Active' : 'Paused'"
                :color="rule.isActive ? 'success' : 'neutral'"
                variant="subtle"
                size="sm"
              />
            </UCard>
          </div>
        </template>
      </div>
    </template>

    <template v-if="doctor && canEdit" #footer="{ close }">
      <UButton
        label="Cancel"
        color="neutral"
        variant="outline"
        :disabled="availabilityMutation.isPending.value"
        @click="close"
      />
      <UButton
        label="Save schedule"
        icon="i-lucide-save"
        :loading="availabilityMutation.isPending.value"
        @click="saveAvailability"
      />
    </template>
  </USlideover>
</template>
