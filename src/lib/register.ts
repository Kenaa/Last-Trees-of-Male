import speciesList from '../data/species.json'
import { asset, photoAt } from '../config'
import { dateParts } from './format'
import { wardName } from './wards'
import { STATUSES, type Lang, type Register, type Species, type Status, type Tree } from './types'

export const SPECIES = speciesList as Species[]
const byId = new Map(SPECIES.map((s) => [s.id, s]))
export const speciesOf = (tree: Pick<Tree, 'species'>) => (tree.species ? byId.get(tree.species) : undefined)

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(asset(path), init)
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  return response.json() as Promise<T>
}

/** How long a page goes on using the register it has before it looks for a newer one. */
const STALE = 5 * 60_000
let latest: Register | null = null
let loadedAt = 0
let loading: Promise<Register> | null = null
const readers = new Set<() => void>()

/** The register as it was last loaded. Pages start from it, so going back to a list finds the list as it was. */
export const latestRegister = () => latest
export function onRegister(reader: () => void) {
  readers.add(reader)
  return () => void readers.delete(reader)
}

/** Fails only when there is no register at all. An old one is better than none. */
export function loadRegister(): Promise<Register> {
  if (latest && Date.now() - loadedAt < STALE) return Promise.resolve(latest)
  // a second look has to get past the browser's own copy, which GitHub Pages lets it keep for ten minutes
  loading ??= getJson<Register>('data/trees.json', latest ? { cache: 'no-cache' } : undefined)
    .then(
      (found) => {
        latest = found
        loadedAt = Date.now()
        readers.forEach((read) => read())
        void dropPhotos(found).catch(() => {})
        return found
      },
      (error: unknown) => {
        if (latest) return latest
        throw error
      },
    )
    .finally(() => (loading = null))
  return loading
}

/** Photographs of a tree that was taken down leave this device too, once the register no longer lists them. */
async function dropPhotos(register: Register) {
  if (typeof caches === 'undefined' || !(await caches.has('photos'))) return
  const listed = new Set(register.trees.flatMap((tree) => tree.photos.flatMap((p) => [p.src, p.thumb])).map((path) => new URL(photoAt(path), location.href).href))
  const kept = await caches.open('photos')
  for (const request of await kept.keys()) if (!listed.has(request.url)) await kept.delete(request)
}

/** An installed app can stay open for days, so it looks again when somebody comes back to it. */
export function keepRegisterFresh() {
  const look = () => {
    if (latest && document.visibilityState === 'visible') void loadRegister()
  }
  document.addEventListener('visibilitychange', look)
  addEventListener('online', look)
  return () => {
    document.removeEventListener('visibilitychange', look)
    removeEventListener('online', look)
  }
}

/** Marks and apostrophes do not count, so "anbu" finds An’bu. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f’'`]/g, '')
    .toLowerCase()

function haystack(tree: Tree) {
  const species = speciesOf(tree)
  return fold(
    [
      tree.id,
      tree.name?.en,
      tree.name?.dv,
      tree.place.en,
      tree.place.dv,
      ...(tree.ward ? [tree.ward, wardName(tree.ward, 'en'), wardName(tree.ward, 'dv')] : []),
      tree.island,
      tree.calledLocally,
      species?.en,
      species?.dv,
      species?.dvLatin,
      species?.sci,
      ...(species?.also ?? []),
    ]
      .filter(Boolean)
      .join(' '),
  )
}

export type Sort = 'newest' | 'street' | 'species' | 'ward'
export const SORTS: Sort[] = ['newest', 'street', 'species', 'ward']
export type Filters = { q?: string; status?: Status | null; ward?: string; species?: string }

export function matches(tree: Tree, { q, status, ward, species }: Filters) {
  if (status && tree.status !== status) return false
  if (ward && tree.ward !== ward) return false
  if (species && tree.species !== species) return false
  if (!q?.trim()) return true
  const text = haystack(tree)
  return fold(q)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word))
}

export function sortTrees(trees: Tree[], sort: Sort, lang: 'en' | 'dv') {
  const collator = new Intl.Collator(lang === 'dv' ? 'dv' : 'en', { numeric: true })
  const key = (tree: Tree) => {
    if (sort === 'street') return tree.place[lang] || tree.place.en || tree.place.dv || ''
    if (sort === 'ward') return tree.ward ? wardName(tree.ward, lang) : tree.island || ''
    const species = speciesOf(tree)
    return (lang === 'dv' && species?.dv) || species?.en || tree.calledLocally || ''
  }
  return [...trees].sort((a, b) => {
    if (sort !== 'newest') {
      const [x, y] = [key(a), key(b)]
      // records with nothing to sort by go last
      if (!x !== !y) return x ? -1 : 1
      const order = collator.compare(x, y)
      if (order) return order
    }
    return b.recorded.localeCompare(a.recorded) || collator.compare(b.id, a.id)
  })
}

export function countByStatus(trees: Tree[]) {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>
  for (const tree of trees) counts[tree.status] += 1
  return counts
}

export const lossOf = (tree: Tree) => tree.history.findLast((e) => e.status === tree.status)

/** Lost and relocated trees by year, newest first. Trees with no known date come last, under null. */
export function lossesByYear(trees: Tree[]) {
  const years = new Map<number | null, Tree[]>()
  const gone = trees
    .filter((t) => t.status === 'lost' || t.status === 'relocated')
    .sort((a, b) => (lossOf(b)?.date ?? '').localeCompare(lossOf(a)?.date ?? '') || b.id.localeCompare(a.id))
  for (const tree of gone) {
    const year = dateParts(lossOf(tree)?.date)?.year ?? null
    years.set(year, [...(years.get(year) ?? []), tree])
  }
  return [...years].sort(([a], [b]) => (b ?? -1) - (a ?? -1))
}

/** What a species is called where people choose one: its Dhivehi name first, which more people here know, in the reader's letters. */
export function speciesName(s: Species, lang: Lang): Name {
  if (lang === 'dv' && s.dv) return { text: s.dv, lang: 'dv' }
  return s.dvLatin ? { text: s.dvLatin, lang: 'dv-Latn' } : { text: s.en, lang: 'en' }
}

export type SpeciesOption = { id: string; name: string; lang?: string; note?: string }
/** Species to choose from, in the order of the names shown, with the English name under each. "Not yet identified" comes last. */
export function speciesOptions(lang: Lang, from: Species[] = SPECIES): SpeciesOption[] {
  const collator = new Intl.Collator(lang === 'dv' ? 'dv' : 'en', { ignorePunctuation: true })
  return from
    .map((s) => {
      const name = speciesName(s, lang)
      return { id: s.id, name: name.text, lang: name.lang, note: name.lang === 'en' ? undefined : s.en }
    })
    .sort((a, b) => Number(a.id === 'unknown') - Number(b.id === 'unknown') || collator.compare(a.name, b.name))
}

/** The species that match what somebody typed, in any of their names. Names that start with it come first. */
export function findSpecies(options: SpeciesOption[], typed: string) {
  const words = fold(typed.trim())
  if (!words) return options
  const rank = (id: string) => {
    const s = byId.get(id)!
    const names = [s.dvLatin, s.dv, s.en, s.sci, ...(s.also ?? [])].filter((n) => n !== undefined).map(fold)
    if (names.some((n) => n.startsWith(words))) return 0
    if (names.some((n) => n.includes(` ${words}`))) return 1
    return names.some((n) => n.includes(words)) ? 2 : 3
  }
  return options
    .map((option) => ({ option, rank: rank(option.id) }))
    .filter((o) => o.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map((o) => o.option)
}

/** The species in the reader's language, with the other name beside it. */
export function namesOf(tree: Pick<Tree, 'species' | 'calledLocally' | 'name'>, lang: Lang): Name[] {
  const species = speciesOf(tree)
  const english: Name | null = species ? { text: species.en, lang: 'en' } : null
  const dhivehi: Name | null = species?.dv
    ? { text: species.dv, lang: 'dv' }
    : species?.dvLatin
      ? { text: species.dvLatin, lang: 'dv-Latn' }
      : null
  const names = lang === 'dv' ? [dhivehi, english] : [english, dhivehi]
  const found = names.filter((n) => n !== null)
  if (!found.length && tree.calledLocally) return [{ text: tree.calledLocally }]
  return found
}
export type Name = { text: string; lang?: string }
