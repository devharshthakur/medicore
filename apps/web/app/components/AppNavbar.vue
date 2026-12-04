<script setup lang="ts">
  const repositoryUrl = 'https://github.com/devharshthakur/medicore'
</script>

<template>
  <header class="fixed inset-x-0 top-0 z-50 flex items-center justify-end gap-2 bg-default/75 px-4 py-3 backdrop-blur-sm sm:px-6">
    <UColorModeButton aria-label="Toggle color mode" />
    <UButton color="neutral" variant="ghost" :to="repositoryUrl" target="_blank" rel="noopener noreferrer" icon="i-simple-icons-github" aria-label="GitHub repository" />
  </header>
</template>
