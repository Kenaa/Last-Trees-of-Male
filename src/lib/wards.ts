import island from '../../island.json'
import type { Lang, Ward } from './types'

/** An island without wards has an empty list, and then nobody is asked for one. */
export const WARDS = island.wards as { id: Ward; en: string; dv?: string }[]

export function wardName(id: Ward, lang: Lang) {
  const ward = WARDS.find((w) => w.id === id)
  return (lang === 'dv' && ward?.dv) || ward?.en || id
}
