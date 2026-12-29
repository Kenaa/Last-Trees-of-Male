import { useSyncExternalStore } from 'react'
import { SUBMIT_URL } from '../config'
import type { Reason, Status, Ward } from './types'

/** Signing in as a moderator, and what the Google script answers to one. The script checks who is asking each time. */

export type Session = { token: string; until: number; name: string; owner: boolean }
export type WaitingRecord = {
  id: string
  kind: 'new' | 'change'
  treeId: string
  status: Status
  received: string
  place: string
  species: string
  speciesText: string
  photos: number
  near: boolean
}
export type PublishedRow = { id: string; hidden: boolean; status: Status; verified: boolean; place: string; species: string; calledLocally: string }
export type Did = { when: string; who: string; mine: boolean; what: string }
export type Overview = {
  name: string
  owner: boolean
  fresh: WaitingRecord[]
  changes: WaitingRecord[]
  trees: PublishedRow[]
  behind: boolean
  problem: string
  activity: Did[]
  volunteers: number
}
/** The parts of a record that a moderator can correct. */
export type Fields = {
  status: Status
  date: string
  reason: Reason | ''
  place: string
  ward: Ward | ''
  island: string
  species: string
  speciesText: string
  notes: string
  name: string
  privateLand: 'yes' | ''
}
export type Sent = Fields & {
  id: string
  kind: 'new' | 'change'
  treeId: string
  received: string
  lat: string
  lng: string
  /** "blurred" when the sender ticked that no one can be identified, "yes" for the older words, which allowed people who agreed. */
  people: string
  /** Pictures as data addresses. An empty one is missing from Drive. */
  photos: string[]
  nearby: { id: string; place: string; metres: number }[]
  /** The tree that a change is about, as it is now. A script from before December 2026 sends only the first four. */
  tree: ({ id: string; status: Status; place: string; species: string } & Partial<{ ward: Ward | ''; island: string; lat: string; lng: string; speciesText: string; privateLand: 'yes' | '' }>) | null
  /** Only the owner gets this. */
  email?: string
}
export type Published = Fields & { id: string; hidden: boolean; verified: boolean; lat: string; lng: string; photo: string }
export type People = {
  people: { id: string; name: string; email: string; seen: string }[]
  volunteers: { id: string; received: string; name: string; email: string; message: string }[]
}
export type Result = { published: boolean; treeId: string; problem: string }
type Answer<T> = ({ ok: true } & T) | { ok: false; error: string }

export const isEmail = (text: string) => /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(text.trim())

/* ---------- who is signed in on this device ---------- */

const KEY = 'moderator'
function stored(): Session | null {
  try {
    const session = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null
    return session && typeof session.token === 'string' && session.until > Date.now() ? session : null
  } catch {
    return null
  }
}

type State = { session: Session | null; overview: Overview | null; waiting: number }
const OUT: State = { session: null, overview: null, waiting: 0 }
let state: State = { ...OUT, session: stored() }
let loadedAt = 0
const readers = new Set<() => void>()
function set(next: Partial<State>) {
  state = { ...state, ...next }
  state.waiting = state.overview ? state.overview.fresh.length + state.overview.changes.length : 0
  readers.forEach((read) => read())
}
const subscribe = (reader: () => void) => {
  readers.add(reader)
  return () => void readers.delete(reader)
}
export const useModerate = () => useSyncExternalStore(subscribe, () => state)

function remember(session: Session | null) {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session))
    else localStorage.removeItem(KEY)
  } catch {
    // private browsing: signed in until the page closes
  }
}
/** Forgets everything a moderator saw, so the next person with this phone does not see it. */
function forget() {
  remember(null)
  records.clear()
  thumbs.clear()
  edits.clear()
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(EDIT)) sessionStorage.removeItem(key)
  } catch {
    // nothing was kept
  }
  loadedAt = 0
  set(OUT)
}
// signing out in one tab signs out the others
addEventListener('storage', (event) => {
  if (event.key !== KEY) return
  const session = stored()
  if (!session) forget()
  else set({ session, overview: null })
})

/* ---------- asking the script ---------- */

async function ask<T>(action: string, more: object): Promise<Answer<T>> {
  if (!SUBMIT_URL) return { ok: false, error: 'off' }
  try {
    const response = await fetch(SUBMIT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ kind: 'moderate', action, ...more }),
      redirect: 'follow',
      credentials: 'omit',
      signal: AbortSignal.timeout(90_000),
    })
    const answer = (await response.json()) as Answer<T>
    // an older script does not know what a moderator is
    if (!answer.ok && answer.error === 'broken') return { ok: false, error: 'off' }
    return answer
  } catch {
    return { ok: false, error: 'no-answer' }
  }
}

/** Asks as the person who is signed in. When the script no longer knows them, they are signed out here too. */
export async function call<T = object>(action: string, more: object = {}): Promise<Answer<T>> {
  const { session } = state
  if (!session) return { ok: false, error: 'signin' }
  const answer = await ask<T>(action, { ...more, token: session.token })
  if (!answer.ok && answer.error === 'signin' && state.session?.token === session.token) forget()
  return answer
}

/** Shows the script that somebody signed in here before, so that strangers cannot use up the codes for this device. */
const DEVICE = 'moderator-device'
function device() {
  try {
    return localStorage.getItem(DEVICE) ?? undefined
  } catch {
    return undefined
  }
}

/** Each code only works with the ticket that came with it. The last one is first, and an earlier code still counts. */
let tickets: (string | undefined)[] = []
export async function sendCode(email: string, again = false) {
  const answer = await ask<{ ticket?: string }>('code', { email: email.trim(), device: device() })
  if (answer.ok) tickets = [answer.ticket, ...(again ? tickets : [])].slice(0, 3)
  return answer
}

export async function enter(email: string, code: string) {
  let answer: Answer<Session & { device?: string }> = { ok: false, error: 'code' }
  for (const ticket of tickets) {
    answer = await ask('enter', { email: email.trim(), code, ticket })
    if (answer.ok || answer.error !== 'code') break
  }
  if (answer.ok) {
    tickets = []
    try {
      if (answer.device) localStorage.setItem(DEVICE, answer.device)
    } catch {
      // private browsing: the next sign-in counts as a new device
    }
    const session = { token: answer.token, until: answer.until, name: answer.name, owner: answer.owner }
    remember(session)
    set({ session, overview: null })
  }
  return answer
}

export function leave() {
  void call('leave')
  forget()
}

/** Returns the error, or nothing when the list was brought up to date. */
export async function refresh(): Promise<string | undefined> {
  const answer = await call<Overview>('list')
  if (!answer.ok) return answer.error
  loadedAt = Date.now()
  set({ overview: answer })
  return undefined
}

/** Keeps the number on the About button right while the app is open. */
export function keepReviewFresh() {
  const look = () => {
    if (state.session && document.visibilityState === 'visible' && Date.now() - loadedAt > 5 * 60_000) void refresh()
  }
  look()
  document.addEventListener('visibilitychange', look)
  return () => document.removeEventListener('visibilitychange', look)
}

/** Takes a record out of the list at once. The list from the script follows. */
export function dealtWith(id: string) {
  records.delete(id)
  writeEdit(id, null)
  const { overview } = state
  if (overview) set({ overview: { ...overview, fresh: overview.fresh.filter((s) => s.id !== id), changes: overview.changes.filter((s) => s.id !== id) } })
  void refresh()
}

/* ---------- records that were opened, and corrections that are not published yet ---------- */

const records = new Map<string, Sent>()
export const openedRecord = (id: string) => records.get(id)
export async function loadRecord(id: string) {
  const answer = await call<{ record: Sent }>('record', { id })
  if (answer.ok) records.set(id, answer.record)
  return answer
}

export const thumbs = new Map<string, string>()
/** Loads the pictures a few at a time, and stops when the page is left. Returns when there are no more. */
export async function loadThumbs(ids: string[], more: () => void, signal: AbortSignal) {
  const wanted = ids.filter((id) => !thumbs.has(id))
  for (let i = 0; i < wanted.length && !signal.aborted; i += 15) {
    const group = wanted.slice(i, i + 15)
    const answer = await call<{ thumbs: Record<string, string> }>('thumbs', { ids: group })
    if (!answer.ok) return
    for (const id of group) thumbs.set(id, answer.thumbs[id] ?? '')
    more()
  }
}

/** Only the owner can do this. Returns the error, if there is one. */
export async function rejectMany(ids: string[], why: string): Promise<string | undefined> {
  for (let i = 0; i < ids.length; i += 25) {
    const answer = await call('rejectMany', { ids: ids.slice(i, i + 25), why })
    if (!answer.ok) return answer.error
  }
  return undefined
}

const EDIT = 'review-'
/** `keepPin` leaves the pin of a published tree where it is, whatever the sender did with it. */
export type Edit = Partial<Fields> & { verified?: boolean; keepPin?: boolean }
const edits = new Map<string, Edit>()
export function readEdit(id: string): Edit {
  const now = edits.get(id)
  if (now) return now
  try {
    return JSON.parse(sessionStorage.getItem(EDIT + id) ?? '{}') as Edit
  } catch {
    return {}
  }
}
export function writeEdit(id: string, edit: Edit | null) {
  if (edit) edits.set(id, edit)
  else edits.delete(id)
  try {
    if (edit) sessionStorage.setItem(EDIT + id, JSON.stringify(edit))
    else sessionStorage.removeItem(EDIT + id)
  } catch {
    // private browsing: kept until the page closes
  }
}
