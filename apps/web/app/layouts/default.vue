<script setup lang="ts">
  import AppNavbar from '~/components/AppNavbar.vue';
</script>

<template>
  <div class="min-h-dvh bg-default">
    <AppNavbar />
    <slot />
  </div>
</template>
