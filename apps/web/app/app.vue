<script setup lang="ts">
  import { VueQueryDevtools } from '@tanstack/vue-query-devtools';
</script>

<template>
  <UApp>
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <DevOnly>
      <VueQueryDevtools />
    </DevOnly>
  </UApp>
</template>
