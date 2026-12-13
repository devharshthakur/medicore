<script setup lang="ts">
  import AppNavbar from '~/components/AppNavbar.vue';
</script>

<template>
  <div class="min-h-dvh bg-default">
    <AppNavbar />
    <main class="flex min-h-dvh items-center justify-center px-6 py-16">
      <slot />
    </main>
  </div>
</template>
