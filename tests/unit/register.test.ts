import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dv } from '../../src/i18n/dv'
import { en } from '../../src/i18n/en'
import { dateParts, formatDate, splitPlace } from '../../src/lib/format'
import { countByStatus, findSpecies, lossesByYear, matches, namesOf, sortTrees, SPECIES, speciesOptions } from '../../src/lib/register'
import { EDGES } from '../../src/config'
import { REASONS, STATUSES, type Register, type Tree } from '../../src/lib/types'
import { WARDS } from '../../src/lib/wards'

const tree = (from: Partial<Tree>): Tree => ({
  id: 'MLE-0001', status: 'standing', verified: false, species: null, place: {}, lat: null, lng: null, photos: [], history: [], recorded: '2026-01-01', ...from,
})
const banyan = tree({ id: 'MLE-0002', species: 'ficus-benghalensis', place: { en: 'Majeedhee Magu', dv: 'މަޖީދީ މަގު' }, ward: 'galolhu', recorded: '2026-02-01' })
const lost = (id: string, date: string) => tree({ id, status: 'lost', history: [{ status: 'cutback', date: '2001' }, { status: 'lost', date }] })

describe('dates', () => {
  it('reads a year, a month or a day', () => {
    expect(formatDate('2026', 'en')).toBe('2026')
    expect(formatDate('2026-07', 'en')).toBe('July 2026')
    expect(formatDate('2026-07-08', 'en')).toBe('8 July 2026')
    expect(formatDate('2026-07', 'dv')).toBe('ޖުލައި 2026')
  })
  it.each(['', undefined, 'last July', '2026-13', '2026-07-40', '08/07/2026'])('treats %s as not known', (date) => {
    expect(dateParts(date)).toBeNull()
    expect(formatDate(date, 'en')).toBe('')
  })
})

describe('places', () => {
  it('parts the street from the landmark, in both languages', () => {
    expect(splitPlace('Hushnuheenaa Magu, in front of Seera')).toEqual({ street: 'Hushnuheenaa Magu', detail: 'In front of Seera' })
    expect(splitPlace('މަޖީދީ މަގު، ސްކޫލް')).toEqual({ street: 'މަޖީދީ މަގު', detail: 'ސްކޫލް' })
    expect(splitPlace('Sultan Park')).toEqual({ street: 'Sultan Park', detail: '' })
  })
})

describe('searching', () => {
  it.each(['majeedhee', 'MAJEEDHEE magu', 'mle-0002', 'ficus', 'މަޖީދީ', 'magu galolhu'])('finds the banyan by "%s"', (q) => {
    expect(matches(banyan, { q })).toBe(true)
  })
  it('needs every word to match', () => expect(matches(banyan, { q: 'majeedhee mango' })).toBe(false))
  it('joins the filters together', () => {
    expect(matches(banyan, { ward: 'galolhu', species: 'ficus-benghalensis', status: 'standing' })).toBe(true)
    expect(matches(banyan, { ward: 'galolhu', status: 'lost' })).toBe(false)
  })
})

describe('sorting', () => {
  it('puts the newest first, and trees with no street last', () => {
    const plain = tree({})
    expect(sortTrees([plain, banyan], 'newest', 'en').map((t) => t.id)).toEqual(['MLE-0002', 'MLE-0001'])
    expect(sortTrees([plain, banyan], 'street', 'en').map((t) => t.id)).toEqual(['MLE-0002', 'MLE-0001'])
  })
})

describe('lost trees', () => {
  it('groups them by the year they were lost, with unknown dates at the end', () => {
    const years = lossesByYear([lost('MLE-0003', ''), lost('MLE-0004', '2025'), banyan, lost('MLE-0005', '2026-07'), lost('MLE-0006', '2026-08')])
    expect(years.map(([year, trees]) => [year, trees.map((t) => t.id)])).toEqual([[2026, ['MLE-0006', 'MLE-0005']], [2025, ['MLE-0004']], [null, ['MLE-0003']]])
  })
  it('counts every status', () => expect(countByStatus([banyan, lost('MLE-0003', '')])).toEqual({ standing: 1, lost: 1, cutback: 0, threatened: 0, relocated: 0 }))
})

describe('names', () => {
  it('puts the reader’s language first', () => {
    const [english, dhivehi] = [namesOf(banyan, 'en'), namesOf(banyan, 'dv')]
    expect(english[0]).toEqual(dhivehi[1])
    expect(dhivehi[0]!.lang).toMatch(/^dv/)
  })
  it('uses the local name when the species is not known', () => expect(namesOf(tree({ calledLocally: 'Kaani' }), 'en')).toEqual([{ text: 'Kaani' }]))
})

describe('choosing a species', () => {
  const list = speciesOptions('en')
  const names = (typed: string) => findSpecies(list, typed).map((s) => s.name)
  it('leads with the Dhivehi name in Latin letters, with English under it', () => {
    expect(list).toHaveLength(SPECIES.length)
    expect(list.find((s) => s.id === 'ficus-benghalensis')).toEqual({ id: 'ficus-benghalensis', name: 'Nika', lang: 'dv-Latn', note: 'Banyan' })
    expect(list.filter((s) => !s.note).map((s) => s.id)).toEqual(['unknown'])
  })
  it('follows the order of the names shown, and ends with "Not yet identified"', () => {
    expect(list.slice(0, 3).map((s) => s.name)).toEqual(['Ahi', 'Amanaka', 'An’bu'])
    expect(list.at(-1)!.id).toBe('unknown')
  })
  it.each(['nika', 'banyan', 'ficus bengh', 'ނިކަ'])('finds the banyan by "%s"', (typed) => expect(names(typed)[0]).toBe('Nika'))
  it.each(['anbu', "an'bu", 'An’bu', ' mango '])('finds the mango by "%s"', (typed) => expect(names(typed)[0]).toBe('An’bu'))
  it('puts names that start with the letters before names that only hold them', () => {
    expect(names('ka')[0]).toBe('Kaamaranga')
    expect(names('ka').indexOf('Kandhu')).toBeLessThan(names('ka').indexOf('Amanaka'))
  })
  it.each(["an'mal'thaash", 'anmalthaash', 'އައްމަލްތާޝް'])('finds the golden shower by "%s"', (typed) => expect(names(typed)).toEqual(['An’mal’thaash']))
  it.each(['burmese rosewood', 'narra', 'angsana'])('finds the Burmese rosewood by "%s", in the list and on the register', (typed) => {
    expect(names(typed)).toEqual(['Ofi Eley'])
    expect(matches(tree({ species: 'pterocarpus-indicus' }), { q: typed })).toBe(true)
  })
  it('has no two species with the same name', () => {
    for (const key of ['name', 'note'] as const) {
      const shown = list.map((s) => s[key]).filter(Boolean)
      expect(shown).toHaveLength(new Set(shown).size)
    }
  })
  it('finds nothing for a name it does not have', () => expect(names('zzz')).toEqual([]))
})

describe('the words', () => {
  it('has the same words in both languages, with the same blanks to fill', () => {
    expect(Object.keys(dv).sort()).toEqual(Object.keys(en).sort())
    const blanks = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
    for (const key of Object.keys(en) as (keyof typeof en)[]) expect([key, blanks(dv[key])]).toEqual([key, blanks(en[key])])
  })
  it('has a name for every status and reason', () => {
    for (const key of [...STATUSES.map((s) => `status.${s}`), ...REASONS.map((r) => `reason.${r}`)]) expect(en).toHaveProperty([key])
  })
})

describe('the published data', () => {
  const register = JSON.parse(readFileSync(new URL('../../public/data/trees.json', import.meta.url), 'utf8')) as Register
  const [west, south, east, north] = EDGES
  it('only names species, wards and statuses the app knows', () => {
    const ids = new Set(register.trees.map((t) => t.id))
    expect(ids.size).toBe(register.trees.length)
    for (const one of register.trees) {
      expect(one.id).toMatch(/^[A-Z]{3}-\d{4,6}$/)
      expect(STATUSES).toContain(one.status)
      if (one.ward) expect(WARDS.map((w) => w.id)).toContain(one.ward)
      if (one.species) expect(SPECIES.map((s) => s.id)).toContain(one.species)
      if (one.lat !== null && !one.island) expect(one.lng! > west && one.lat > south && one.lng! < east && one.lat < north).toBe(true)
    }
  })
  it('names every photograph after its tree, as the photo store expects', () => {
    for (const tree of register.trees)
      for (const photo of tree.photos) for (const path of [photo.src, photo.thumb]) expect(path).toMatch(new RegExp(`^photos/${tree.id}-\\d+(-s)?\\.jpg$`))
  })
})
