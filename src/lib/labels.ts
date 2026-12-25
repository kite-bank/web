import type { BadgeTone } from '@kite-post/ui'
import { Ban, CircleCheck, CircleX, Clock, Snowflake, type LucideIcon } from '@lucide/vue'

import type {
  AccessStatus,
  AccountStatus,
  CardStatus,
  Category,
  KycStatus,
  Role,
  TransferStatus,
} from '@/api/types'

export interface StatusLabel {
  text: string
  tone: BadgeTone
  icon: LucideIcon
}

export const kycLabel: Record<KycStatus, StatusLabel> = {
  PENDING: { text: 'Очікує перевірки', tone: 'warning', icon: Clock },
  VERIFIED: { text: 'Верифіковано', tone: 'success', icon: CircleCheck },
  REJECTED: { text: 'Відмовлено', tone: 'danger', icon: CircleX },
}
export const accessLabel: Record<AccessStatus, StatusLabel> = {
  ACTIVE: { text: 'Доступ відкрито', tone: 'success', icon: CircleCheck },
  BLOCKED: { text: 'Заблоковано', tone: 'danger', icon: Ban },
}
export const accountLabel: Record<AccountStatus, StatusLabel> = {
  OPEN: { text: 'Відкритий', tone: 'success', icon: CircleCheck },
  FROZEN: { text: 'Заморожений', tone: 'info', icon: Snowflake },
  CLOSED: { text: 'Закритий', tone: 'neutral', icon: Ban },
}
export const cardLabel: Record<CardStatus, StatusLabel> = {
  ACTIVE: { text: 'Активна', tone: 'success', icon: CircleCheck },
  FROZEN: { text: 'Заморожена', tone: 'info', icon: Snowflake },
  CLOSED: { text: 'Закрита', tone: 'neutral', icon: Ban },
}
export const transferLabel: Record<TransferStatus, StatusLabel> = {
  CREATED: { text: 'Обробляється', tone: 'warning', icon: Clock },
  COMPLETED: { text: 'Виконано', tone: 'success', icon: CircleCheck },
  REJECTED: { text: 'Відхилено', tone: 'danger', icon: CircleX },
}
export const categoryLabel: Record<Category, string> = {
  OWN: 'Між своїми рахунками',
  KITE: 'Клієнтам Kite',
  EXTERNAL: 'В інші банки',
  CARD: 'Карткові оплати',
  INCOMING: 'Надходження',
  REVERSAL: 'Сторно',
}
export const roleLabel: Record<Role | 'SYSTEM', string> = {
  CLIENT: 'Клієнт',
  OPERATOR: 'Оператор',
  ADMIN: 'Адміністратор',
  SYSTEM: 'Система',
}
