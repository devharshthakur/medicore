<script setup lang="ts">
  definePageMeta({ path: '/' });

  const workflows = [
    {
      title: 'Appointments',
      description: 'Schedule visits and track appointment status.',
      icon: 'i-lucide-calendar-days',
    },
    {
      title: 'Patient records',
      description: 'Review patient histories and document visits.',
      icon: 'i-lucide-clipboard-list',
    },
    {
      title: 'Billing',
      description: 'Create invoices and record payments.',
      icon: 'i-lucide-receipt-text',
    },
  ];
</script>

<template>
  <main>
    <UPageHero
      class="border-b border-default bg-muted/50"
      title="Hospital management in one place"
      description="A workspace for hospital teams to coordinate clinical and administrative work across branches."
      :ui="{
        container: 'pt-28 pb-14 sm:pt-36 sm:pb-20 lg:pt-40 lg:pb-24',
        headline: 'flex items-center justify-center gap-2.5',
        title: 'mx-auto max-w-3xl text-4xl text-balance sm:text-6xl',
        description: 'mx-auto max-w-xl',
        footer: 'mt-8',
      }"
    >
      <template #headline>
        <span
          class="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary ring ring-primary/20"
        >
          <UIcon name="i-lucide-heart-pulse" class="size-4.5" aria-hidden="true" />
        </span>
        <span class="text-sm font-semibold text-highlighted">MedCore HMS</span>
      </template>

      <template #footer>
        <UButton size="xl" to="/auth/login" trailing-icon="i-lucide-arrow-right">Sign in</UButton>
        <p class="mt-4 text-sm text-muted">Under development. Use invented data only.</p>
      </template>
    </UPageHero>

    <UPageSection
      title="Core workflows"
      :ui="{
        container: 'max-w-5xl py-10 sm:py-12 lg:py-14',
        title: 'text-xl sm:text-2xl lg:text-2xl',
        body: 'mt-6',
        features: 'gap-3 sm:grid-cols-3',
      }"
    >
      <template #features>
        <UPageFeature
          v-for="workflow in workflows"
          :key="workflow.title"
          v-bind="workflow"
          :as="{ root: 'li', title: 'h3' }"
          class="rounded-xl border border-default bg-elevated/50 p-4"
        />
      </template>
    </UPageSection>
  </main>
</template>
