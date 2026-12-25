<script setup lang="ts">
import AppLogo from '@/components/AppLogo.vue'

defineProps<{ title: string; description: string }>()
</script>

<template>
  <div class="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <main class="flex flex-col px-4 py-6 sm:px-8">
      <AppLogo to="/login" />
      <div class="mx-auto my-auto grid w-full max-w-[26rem] gap-6 py-10">
        <div class="grid gap-2">
          <h1 class="m-0 font-display text-h2 sm:text-h1">{{ title }}</h1>
          <p class="m-0 text-fg-muted">{{ description }}</p>
        </div>
        <slot />
      </div>
    </main>
    <!-- Змій із логотипа на весь екран; хвіст-мотузка веде до форми. -->
    <div
      data-theme="dark"
      class="relative hidden overflow-hidden bg-surface lg:block"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 600 800"
        preserveAspectRatio="xMidYMid slice"
        class="absolute inset-0 size-full"
      >
        <path d="M340 130 L540 360 L340 590 L140 360 Z" fill="var(--kite-color-primary)" />
        <path
          d="M340 130 V590 M140 360 H540"
          stroke="var(--kite-color-surface)"
          stroke-width="4"
          opacity="0.5"
        />
        <path
          d="M340 590 C 340 690, 180 640, 150 720 S 20 760, -20 700"
          fill="none"
          stroke="var(--kite-color-primary)"
          stroke-width="4"
        />
      </svg>
    </div>
  </div>
</template>
