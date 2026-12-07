<script setup lang="ts">
  import { VueQueryDevtools } from '@tanstack/vue-query-devtools'
  import AppNavbar from '~/components/AppNavbar.vue'
</script>

<template>
  <UApp>
    <NuxtRouteAnnouncer />
    <AppNavbar />
    <NuxtPage />
    <VueQueryDevtools />
  </UApp>
</template>
