import type { Lang, Reason } from './types'
import type { LocalPhoto } from './photos'
import { store } from './store'

export type Kind = 'standing' | 'cutback' | 'lost'

export type Draft = {
  id: string
  /** The record this is a change to, such as MLE-0001. */
  change: string
  /** The OpenStreetMap tree this started from. */
  osm: string
  /** Empty until the person says which it is, so a felled tree is never sent as a standing one by mistake. */
  status: Kind | ''
  photos: LocalPhoto[]
  pin: { lat: number; lng: number } | null
  place: string
  ward: string
  island: string
  species: string
  speciesText: string
  year: string
  month: string
  day: string
  reason: Reason | ''
  notes: string
  privateLand: boolean
  name: string
  email: string
  people: boolean
  consent: boolean
  /** Which words they agreed to. */
  terms?: number
  /** Which words about people in the photographs they were shown. */
  faces?: number
  /** Hidden from people. Only a program would fill it in. */
  website: string
  /** When it was last written down on this phone. */
  touched?: number
}

/** 1: photographs and description under CC BY 4.0. 2, since 29 December 2026: photographs under CC BY-SA 4.0, the rest CC0. */
export const TERMS = 2
/** 1: no one can be identified, or everyone has agreed. 2, since 29 December 2026: no one can be identified, and faces are blurred. */
const FACES = 2

export function emptyDraft(from: Partial<Draft> = {}): Draft {
  return {
    id: crypto.randomUUID(),
    change: '',
    osm: '',
    status: '',
    photos: [],
    pin: null,
    place: '',
    ward: '',
    island: '',
    species: '',
    speciesText: '',
    year: '',
    month: '',
    day: '',
    reason: '',
    notes: '',
    privateLand: false,
    name: '',
    email: '',
    people: false,
    consent: false,
    terms: TERMS,
    faces: FACES,
    website: '',
    ...from,
  }
}

export const OTHER_ISLAND = 'other'

export type Problem = 'kind' | 'where' | 'island' | 'email' | 'people' | 'consent'
export const STEP_OF: Record<Problem, number> = { kind: 1, where: 2, island: 2, email: 4, people: 4, consent: 4 }

/** What still has to be put right on the way to this step. A change already knows where its tree is. */
export function problems(draft: Draft, upTo = 4): Problem[] {
  const found: Problem[] = []
  if (!draft.status) found.push('kind')
  if (!draft.change && !draft.pin && !draft.place.trim()) found.push('where')
  if (!draft.change && draft.ward === OTHER_ISLAND && !draft.island.trim()) found.push('island')
  if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) found.push('email')
  if (draft.photos.length && !draft.people) found.push('people')
  if (!draft.consent) found.push('consent')
  return found.filter((p) => STEP_OF[p] <= upTo)
}

export const dateOf = ({ year, month, day }: Pick<Draft, 'year' | 'month' | 'day'>) =>
  [year, year && month, year && month && day].filter(Boolean).join('-')

/** Only a tree that was cut back or cut down has a date and a reason. */
export const happened = (status: Draft['status']) => status === 'cutback' || status === 'lost'

/** The words that are sent. The names here are the names of the columns in the Sheet. */
export function toPayload(draft: Draft, lang: Lang, now = new Date()) {
  const gone = happened(draft.status)
  const elsewhere = draft.ward === OTHER_ISLAND
  return {
    v: TERMS,
    id: draft.id,
    kind: draft.change ? 'change' : 'new',
    treeId: draft.change,
    osm: draft.osm,
    lang,
    written: now.toISOString(),
    // problems() has already stopped a record without one
    status: draft.status as Kind,
    lat: draft.pin?.lat ?? null,
    lng: draft.pin?.lng ?? null,
    place: draft.place.trim(),
    ward: elsewhere ? '' : draft.ward,
    island: elsewhere ? draft.island.trim() : '',
    species: draft.species,
    speciesText: draft.species ? '' : draft.speciesText.trim(),
    date: gone ? dateOf(draft) : '',
    reason: gone ? draft.reason : '',
    notes: draft.notes.trim(),
    privateLand: draft.privateLand,
    name: draft.name.trim(),
    email: draft.email.trim(),
    people: draft.photos.length ? draft.people : false,
    faces: FACES,
    consent: draft.consent,
    website: draft.website,
  }
}
export type Payload = ReturnType<typeof toPayload>

/** Whether there is anything in it that a person would miss. A link from the map brings its own pin. */
export const begun = (d: Draft) => Boolean(d.photos.length || (!d.change && ((d.pin && !d.osm) || d.place)) || d.species || d.speciesText || d.notes)

/** What the form was opened for: a change to a record, a tree on OpenStreetMap, or neither. */
export type About = Pick<Draft, 'change' | 'osm' | 'pin'>

const NEW = 'new'
const OSM = 'osm:'
/** An empty record with the person's name and email, for the next one to start from. They stay on this phone. */
const WHO = 'who'
/** Until December 2026 the phone kept a single unfinished record, under this name. */
const OLD = 'current'

/** Every tree has its own unfinished record, so starting one never writes over another. */
export const keyOf = ({ change, osm }: Pick<Draft, 'change' | 'osm'>) => (change ? `change:${change}` : osm ? OSM + osm : NEW)

async function moveOld(db: Awaited<ReturnType<typeof store>>) {
  const tx = db.transaction('draft', 'readwrite')
  const old = await tx.store.get(OLD)
  if (old) await Promise.all([tx.store.put(old, keyOf(old)), tx.store.put(nextDraft(old), WHO), tx.store.delete(OLD)])
  await tx.done
}

/** Opens the unfinished record for this tree, or an empty one. */
export async function openDraft(about: About): Promise<{ draft: Draft; resumed: boolean }> {
  try {
    const db = await store()
    await moveOld(db)
    const who = await db.get('draft', WHO)
    let saved = await db.get('draft', keyOf(about))
    if (keyOf(about) === NEW && !(saved && begun(saved))) {
      // "Add a tree" also finds a record that was started from the map, the last one first
      const started = (await db.getAll('draft', IDBKeyRange.bound(OSM, `${OSM}\uffff`))).filter(begun)
      saved = started.sort((a, b) => (b.touched ?? 0) - (a.touched ?? 0))[0] ?? saved
    }
    const draft = saved ? { ...saved, pin: saved.pin ?? about.pin } : emptyDraft(about)
    // nobody has agreed to words they have not seen
    if (draft.terms !== TERMS) Object.assign(draft, { terms: TERMS, consent: false })
    if (draft.faces !== FACES) Object.assign(draft, { faces: FACES, people: false })
    // until December 2026 every new record began as "standing", so in an untouched one nobody has said so
    if (!begun(draft) && draft.status === 'standing') draft.status = ''
    return { draft: { ...draft, name: draft.name || (who?.name ?? ''), email: draft.email || (who?.email ?? '') }, resumed: Boolean(saved && begun(saved)) }
  } catch {
    return { draft: emptyDraft(about), resumed: false }
  }
}

export async function writeDraft(draft: Draft) {
  try {
    const tx = (await store()).transaction('draft', 'readwrite')
    await Promise.all([tx.store.put({ ...draft, touched: Date.now() }, keyOf(draft)), tx.store.put(nextDraft(draft), WHO), tx.done])
  } catch {
    // The form still works. Only the safety copy is missing.
  }
}

/** Forgets a record that was sent or started again, and keeps the name and email for the next one. */
export async function dropDraft(draft: Draft) {
  try {
    const tx = (await store()).transaction('draft', 'readwrite')
    await Promise.all([tx.store.delete(keyOf(draft)), tx.store.put(nextDraft(draft), WHO), tx.done])
  } catch {
    // nothing was kept, so there is nothing to forget
  }
}

export const nextDraft = (draft: Draft) => emptyDraft({ name: draft.name, email: draft.email })
