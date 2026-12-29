import { SUBMIT_URL } from '../config'

export type Outcome = 'sent' | 'failed' | 'off'

/** Three forms go straight to a private tab of the Sheet: about another island, corrections and anything else, and offers to be a moderator. */
export type IslandMessage = { id: string; name: string; island: string; contact: string; message: string; website: string }
export type VolunteerMessage = { id: string; name: string; email: string; message: string; website: string }
export type ContactMessage = { id: string; tree: string; message: string; name: string; contact: string; website: string }

const isEmpty = (message: object) => Object.entries(message).every(([key, value]) => key === 'id' || key === 'website' || !value)

/** The message as it was left. It stays on this phone until it is sent, and so does its number, so it is never sent twice. */
export function readMessage<T extends { id: string }>(key: string, blank: Omit<T, 'id'>): T {
  const empty = { ...blank, id: crypto.randomUUID() } as T
  try {
    return { ...empty, ...(JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<T>) }
  } catch {
    return empty
  }
}

export function writeMessage(key: string, message: object | null) {
  try {
    if (message && !isEmpty(message)) localStorage.setItem(key, JSON.stringify(message))
    else localStorage.removeItem(key)
  } catch {
    // private browsing. The form still works
  }
}

export async function sendMessage(kind: 'island' | 'contact' | 'volunteer', message: object, lang: string): Promise<Outcome> {
  if (!SUBMIT_URL) return 'off'
  try {
    const response = await fetch(SUBMIT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ kind, lang, ...message }),
      redirect: 'follow',
      credentials: 'omit',
      signal: AbortSignal.timeout(30_000),
    })
    const answer = (await response.json()) as { ok?: boolean }
    return answer.ok === true ? 'sent' : 'failed'
  } catch {
    return 'failed'
  }
}
