<script setup lang="ts">
import { KAppShellPageHeader, KCard, KSearchInput } from '@kite-post/ui'
import { ref } from 'vue'

import AuditTable from '@/components/AuditTable.vue'

const typed = ref('')
const query = ref('')
</script>

<template>
  <div>
    <KAppShellPageHeader title="Журнал дій" description="Записи не можна змінити чи видалити." />
    <KSearchInput
      v-model="typed"
      class="mb-4 max-w-[28rem]"
      label="Пошук у журналі"
      placeholder="Email, об’єкт або причина"
      @search="(q: string) => (query = q.trim())"
      @clear="query = ''"
    />
    <KCard><AuditTable :query="query" /></KCard>
  </div>
</template>
