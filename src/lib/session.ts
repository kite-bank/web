import { computed, ref } from 'vue'

import { auth } from '@/api'
import { refreshSession, setAccessToken } from '@/api/http'
import type { Session, SessionUser } from '@/api/types'

const user = ref<SessionUser | null>(null)
let restored: Promise<void> | null = null

function start(session: Session | null) {
  setAccessToken(session?.accessToken ?? null)
  user.value = session?.user ?? null
}

/** Після перезавантаження сторінки токена в пам'яті немає — беремо новий за refresh-cookie. */
export function restoreSession(): Promise<void> {
  restored ??= refreshSession()
    .then(start)
    .catch(() => start(null))
  return restored
}

export function useSession() {
  return {
    user,
    isStaff: computed(() => user.value?.role === 'OPERATOR' || user.value?.role === 'ADMIN'),
    isAdmin: computed(() => user.value?.role === 'ADMIN'),
    login: async (email: string, password: string) => start(await auth.login(email, password)),
    logout: async () => {
      // Навіть якщо сервер недоступний, локально сеанс закінчено.
      await auth.logout().catch(() => {})
      start(null)
    },
    expire: () => start(null),
  }
}
