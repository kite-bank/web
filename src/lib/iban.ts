export const normalizeIban = (raw: string) => raw.replace(/\s/g, '').toUpperCase()

/** Залишок від ділення на 97 по цифрах: ціле число з 30+ цифр у Number не влазить. */
function mod97(iban: string): number {
  const digits = [...iban.slice(4), ...iban.slice(0, 4)].map((c) => parseInt(c, 36)).join('')
  let rest = 0
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97
  return rest
}

/** Український IBAN: UA, 2 контрольні цифри, 6 — код банку, 19 — номер; разом 29. */
export const isValidIban = (iban: string) => /^UA\d{27}$/.test(iban) && mod97(iban) === 1

export function makeIban(bankCode: string, number: string): string {
  const bban = bankCode + number.padStart(19, '0')
  return `UA${String(98 - mod97(`UA00${bban}`)).padStart(2, '0')}${bban}`
}

/** Групами по 4 — так IBAN легше звіряти. */
export const formatIban = (iban: string) => iban.replace(/(.{4})(?=.)/g, '$1 ')
export const shortIban = (iban: string) => `••\u00a0${iban.slice(-4)}`
