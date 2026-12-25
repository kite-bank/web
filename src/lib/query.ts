import { onScopeDispose, ref, shallowRef, watch, type Ref, type WatchSource } from 'vue'

import { errorText } from '@/api/http'

/** Завантаження даних екрана. Відповідь на застарілий запит відкидається. */
export function useQuery<T>(load: () => Promise<T>, deps: WatchSource[] = []) {
  const data = shallowRef<T | null>(null) as Ref<T | null>
  const error = ref<string | null>(null)
  const loading = ref(false)
  let run = 0

  async function reload() {
    const id = ++run
    loading.value = true
    error.value = null
    try {
      const result = await load()
      if (id === run) data.value = result
    } catch (e) {
      if (id === run) error.value = errorText(e)
    } finally {
      if (id === run) loading.value = false
    }
  }

  if (deps.length) watch(deps, reload)
  onScopeDispose(() => run++)
  void reload()
  return { data, error, loading, reload }
}

/** Дія користувача: стан очікування і текст помилки. true — вдалося. */
export function useAction() {
  const pending = ref(false)
  const error = ref<string | null>(null)

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    if (pending.value) return false
    pending.value = true
    error.value = null
    try {
      await action()
      return true
    } catch (e) {
      error.value = errorText(e)
      return false
    } finally {
      pending.value = false
    }
  }
  return { pending, error, run }
}
