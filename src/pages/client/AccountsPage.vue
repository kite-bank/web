<script setup lang="ts">
import { KButton, KCard, KEmptyState } from '@kite-post/ui'
import { Wallet } from '@lucide/vue'
import { computed, ref } from 'vue'

import { accounts } from '@/api'
import AccountRow from '@/components/AccountRow.vue'
import OpenAccountDialog from '@/components/OpenAccountDialog.vue'
import PageTitle from '@/components/PageTitle.vue'
import QueryState from '@/components/QueryState.vue'
import { useProfile } from '@/lib/profile'
import { useQuery } from '@/lib/query'

const profile = useProfile()
const { data, error, loading, reload } = useQuery(() => accounts.list())
const opening = ref(false)
const verified = computed(() => profile.data.value?.kycStatus === 'VERIFIED')
const groups = computed(() =>
  [
    { title: 'Діючі', items: (data.value ?? []).filter((a) => a.status !== 'CLOSED') },
    { title: 'Закриті', items: (data.value ?? []).filter((a) => a.status === 'CLOSED') },
  ].filter((g) => g.items.length),
)
</script>

<template>
  <div>
    <PageTitle title="Рахунки" description="До п’яти діючих рахунків у гривні, доларах або євро.">
      <template v-if="verified" #actions>
        <KButton variant="primary" @click="opening = true">Відкрити рахунок</KButton>
      </template>
    </PageTitle>
    <QueryState :ready="!!data" :error="error" :loading="loading" @retry="reload">
      <div v-if="groups.length" class="grid gap-8">
        <section v-for="g in groups" :key="g.title">
          <h2 class="m-0 mb-3 font-display text-h3">{{ g.title }}</h2>
          <KCard>
            <ul class="m-0 list-none p-0 py-2">
              <AccountRow v-for="a in g.items" :key="a.id" :account="a" />
            </ul>
          </KCard>
        </section>
      </div>
      <KEmptyState
        v-else
        :icon="Wallet"
        title="Рахунків ще немає"
        :description="
          verified
            ? 'Відкрийте перший, це безкоштовно.'
            : 'Рахунок можна відкрити після верифікації.'
        "
      />
    </QueryState>
    <OpenAccountDialog v-model:open="opening" @opened="reload" />
  </div>
</template>
