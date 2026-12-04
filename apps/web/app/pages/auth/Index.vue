<script setup lang="ts">
  definePageMeta({ middleware: 'guest', path: '/auth' })

  await navigateTo('/auth/login', { replace: true })
</script>

<template>
  <div>
    <!-- Empty -->
  </div>
</template>
