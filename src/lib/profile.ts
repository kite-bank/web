import { inject, type InjectionKey } from 'vue'

import type { Customer } from '@/api/types'

import type { useQuery } from './query'

type Profile = ReturnType<typeof useQuery<Customer>>
export const profileKey: InjectionKey<Profile> = Symbol('profile')

/** Профіль клієнта, завантажений один раз у ClientLayout. */
export function useProfile(): Profile {
  const profile = inject(profileKey)
  if (!profile) throw new Error('useProfile працює лише всередині ClientLayout')
  return profile
}
