<script setup lang="ts">
  definePageMeta({ path: '/' })
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center px-6 py-16">
    <section class="flex w-full max-w-xl flex-col items-center text-center">
      <h1
        class="text-4xl font-semibold tracking-tight text-balance text-highlighted sm:text-5xl"
      >
        Medcore
      </h1>
      <p class="mt-4 max-w-sm text-pretty text-muted">Nuxt Icon is ready.</p>
      <UButton class="mt-6" color="primary" to="/auth/login"
        >Go to auth</UButton
      >
    </section>
  </main>
</template>
