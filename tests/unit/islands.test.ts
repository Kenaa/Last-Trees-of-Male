import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import list from '../../public/data/islands.json'
import atolls from '../../public/map/atolls.json'
import settings from '../../island.json'
import { findIslands, isHere, keyOf, readDirectory, withOwn, type Atoll } from '../../src/lib/directory'
// @ts-expect-error a plain script
import { MAPS, problems, useIsland } from '../../tools/use-island.mjs'

const all = atolls as unknown as Atoll[]

describe('the list of islands that have joined', () => {
  it('names only islands that are on the map, and has each code once', () => {
    const known = new Set(all.flatMap((atoll) => atoll.islands.map(([name]) => keyOf(atoll, name))))
    expect(list.islands.filter(({ at }) => !known.has(at))).toEqual([])
    const codes = list.islands.flatMap((line) => line.codes)
    expect(new Set(codes).size).toBe(codes.length)
    expect(readDirectory(list).islands).toHaveLength(list.islands.length)
  })
  it('leaves out lines it can not use, and never a script or an unsafe address', () => {
    const line = (address: unknown, at: unknown = 'B/Eydhafushi') => ({ at, address })
    const read = (...islands: unknown[]) => readDirectory({ join: 'https://a.example/islands', islands }).islands
    expect(read(line('javascript:alert(1)'), line('http://a.example/'), line('https://me:you@a.example/'), line('x'), line(4), null, line('https://a.example/', 7))).toEqual([])
    expect(read(line('https://a.example/trees'), line('https://b.example/'))).toEqual([{ at: 'B/Eydhafushi', address: 'https://a.example/trees/' }])
  })
  it('knows its own island before it is on the list, unless two have that name', () => {
    const other = { join: 'https://a.example/', islands: [{ at: 'K/Male’ City', address: 'https://b.example/' }] }
    expect(withOwn(other, all, 'Eydhafushi').islands.filter(isHere)).toMatchObject([{ at: 'B/Eydhafushi' }])
    expect(withOwn(other, all, 'Thinadhoo')).toEqual(other)
    expect(withOwn(readDirectory(list), all)).toEqual(readDirectory(list))
  })
  it('refuses something that is not a list', () => {
    for (const other of [null, [], {}, { join: 'https://a.example' }, { join: 'x', islands: [] }]) expect(() => readDirectory(other)).toThrow()
  })
})

describe('the map of the atolls', () => {
  it('has 20 atolls and every inhabited island once', () => {
    expect(all).toHaveLength(20)
    const keys = all.flatMap((atoll) => atoll.islands.map(([name]) => keyOf(atoll, name)))
    expect(keys).toHaveLength(187)
    expect(new Set(keys).size).toBe(187)
  })
  it('finds an island by any part of its name, and both of two with one name', () => {
    expect(findIslands(all, 'thinadhoo').map(({ atoll }) => atoll.code).sort()).toEqual(['GDh', 'V'])
    expect(findIslands(all, "male'")[0].place[0]).toBe('Male’ City')
    expect(findIslands(all, ' ')).toEqual([])
  })
})

describe('the starter kit', () => {
  const eydhafushi = {
    ...settings, name: { en: 'Eydhafushi' }, about: { en: 'Its trees.' }, repository: 'a/b', address: 'https://a.example/b/', photos: 'https://p.example', code: 'EYD', otherCodes: [], wards: [],
    map: { edges: [73.03, 5.07, 73.1, 5.14], cut: [73.05, 5.09, 73.09, 5.12], opensOn: [73.06, 5.095, 73.08, 5.11], centre: { lat: 5.1, lng: 73.07 } },
  }
  it('accepts Male’ City and a finished island', () => {
    expect(problems(settings, list)).toEqual([])
    expect(problems(eydhafushi, list)).toEqual([])
  })
  it('says what is wrong', () => {
    const wrong = (part: object) => problems({ ...eydhafushi, ...part }, list).join(' ')
    expect(wrong({ code: 'HML' })).toContain('already used by Male’ City')
    expect(wrong({ code: 'MDV' })).toContain('Choose another')
    expect(wrong({ code: 'eyd' })).toContain('three capital letters')
    expect(wrong({ address: 'https://a.example/b' })).toContain('ending with a slash')
    expect(wrong({ address: 'https://A.example/b/' })).toContain('small letters')
    expect(wrong({ photos: '' })).toContain('photos')
    expect(problems({ ...eydhafushi, photos: '' }, list, true)).toEqual([])
    expect(wrong({ map: { ...eydhafushi.map, centre: { lat: 73.07, lng: 5.1 } } })).toContain('map.centre')
    expect(wrong({ wards: [{ id: 'one', en: 'One' }, { id: 'one', en: 'Two' }] })).toContain('same id')
    expect(problems({}, list).length).toBeGreaterThan(5)
  })
  it('replaces everything of the island the app came with, and nothing until all is right', async () => {
    const [from, to] = await Promise.all(['from-', 'to-'].map((name) => mkdtemp(path.join(tmpdir(), name))))
    await cp('kit', from, { recursive: true })
    for (const name of ['island.json', '.env.production', 'public/data', 'public/map']) await cp(name, path.join(to, name), { recursive: true })
    const before = await readFile(path.join(to, '.env.production'), 'utf8')
    await writeFile(path.join(from, 'island.json'), JSON.stringify(eydhafushi))
    expect((await useIsland(from, to)).join(' ')).toContain('Make the map')
    expect(await readFile(path.join(to, '.env.production'), 'utf8')).toBe(before)

    for (const file of MAPS) await writeFile(path.join(from, file), '{"type":"FeatureCollection","features":[]}')
    expect(await useIsland(from, to)).toEqual([])
    const settled = await readFile(path.join(to, '.env.production'), 'utf8')
    expect(settled).not.toMatch(/=(?!off$)./m)
    expect(JSON.parse(await readFile(path.join(to, 'public/data/trees.json'), 'utf8')).trees).toEqual([])
    expect(JSON.parse(await readFile(path.join(to, 'island.json'), 'utf8')).code).toBe('EYD')
    for (const file of MAPS) expect((await readFile(path.join(to, file), 'utf8')).length).toBeLessThan(100)
  })
})
