import { ADDRESS, asset, DIRECTORY, ISLAND_NAME } from '../config'

/** An inhabited island: its name and where it is. */
export type Place = [name: string, lat: number, lng: number]
/** An atoll of public/map/atolls.json. The shapes are SVG paths, in the units that `unit` makes. */
export type Atoll = { code: string; name: string; islands: Place[]; reef: string; land: string }
/** An island that has joined. `at` is its atoll's code and its name, as in atolls.json. */
export type Joined = { at: string; address: string }
export type Directory = { join: string; islands: Joined[] }

export const keyOf = (atoll: Pick<Atoll, 'code'>, name: string) => `${atoll.code}/${name}`
export const unit = (lat: number, lng: number): [number, number] => [(lng - 72.5) * 1000, (7.2 - lat) * 1000]

/** Atolls that are run as a north and a south half, by the name of the whole. The spellings are chosen so that people new to the names can read them, so they differ from the official ones. */
const WHOLE: [name: string, north: string, south: string][] = [
  ['Thiladhun’madulu', 'HA', 'HDh'],
  ['Milandhun’madulu', 'Sh', 'N'],
  ['Maalhos’madulu', 'R', 'B'],
  ['Ari', 'AA', 'ADh'],
  ['Nilandhe', 'F', 'Dh'],
  ['Huvadhu', 'GA', 'GDh'],
]
const wholeOf = ({ code }: Pick<Atoll, 'code'>) => WHOLE.find(([, north, south]) => code === north || code === south)
export const wholeName = (atoll: Pick<Atoll, 'code' | 'name'>) => wholeOf(atoll)?.[0] ?? atoll.name
/** The atolls, with the two halves of one together, north first. */
export function halves(atolls: Atoll[]): Atoll[][] {
  return atolls.flatMap((atoll) => {
    const whole = wholeOf(atoll)
    if (!whole) return [[atoll]]
    const south = atolls.find(({ code }) => code === whole[2])
    return atoll.code === whole[1] ? [south ? [atoll, south] : [atoll]] : atolls.some(({ code }) => code === whole[1]) ? [] : [[atoll]]
  })
}

/** The outline of each inhabited island, in the order of `islands`. Null where the map has none, or where two islands share one. */
export function landOf({ islands, land }: Pick<Atoll, 'islands' | 'land'>): (string | null)[] {
  const shapes = land.split('M').filter(Boolean).map((part) => {
    const n = (part.match(/-?[\d.]+/g) ?? []).map(Number)
    return { d: `M${part}`, points: n.flatMap((x, i) => (i % 2 ? [] : [[x, n[i + 1]]])) }
  })
  const found = islands.map(([, lat, lng]) => {
    const [x, y] = unit(lat, lng)
    const around = shapes.find(({ points }) => points.reduce((inside, [x2, y2], i) => {
      const [x1, y1] = points.at(i - 1)!
      return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !inside : inside
    }, false))
    if (around) return around.d
    const near = shapes.map(({ d, points }) => ({ d, far: Math.min(...points.map(([a, b]) => Math.hypot(a - x, b - y))) })).sort((a, b) => a.far - b.far)[0]
    return near && near.far < 4 ? near.d : null
  })
  return found.map((d) => (found.filter((other) => other === d).length > 1 ? null : d))
}

export const isHere = (joined?: Joined) => joined?.address === ADDRESS

/** Only full https addresses, so a mistake in the list can never put anything else behind a button. */
function web(address: unknown) {
  if (typeof address !== 'string') return null
  try {
    const url = new URL(address)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

/** Leaves out what it can't read, so that one wrong line does not hide the other islands. */
export function readDirectory(found: unknown): Directory {
  const { join, islands } = (found ?? {}) as { join?: unknown; islands?: unknown }
  const start = web(join)
  if (!start || !Array.isArray(islands)) throw new Error('This is not a list of islands.')
  const seen = new Set<string>()
  return {
    join: start,
    islands: islands.flatMap((line: { at?: unknown; address?: unknown } | null) => {
      const address = web(line?.address)
      if (!address || typeof line?.at !== 'string' || seen.has(line.at)) return []
      seen.add(line.at)
      return [{ at: line.at, address: address.endsWith('/') ? address : `${address}/` }]
    }),
  }
}

async function get(address: string, wait = 8_000): Promise<unknown> {
  const response = await fetch(address, { signal: AbortSignal.timeout(wait) })
  if (!response.ok) throw new Error(`${address}: ${response.status}`)
  return response.json()
}

let atolls: Promise<Atoll[]> | null = null
export function loadAtolls() {
  atolls ??= (get(asset('map/atolls.json'), 30_000) as Promise<Atoll[]>).catch((error: unknown) => {
    atolls = null
    throw error
  })
  return atolls
}

const OWN = asset('data/islands.json')
/** The copy of the list that came with this app. It is there at once, so the map does not wait for another site. */
export const loadDirectory = async () => readDirectory(await get(OWN))
/** The shared list, or null when this app has it already, there is no signal, or the list has moved. */
export async function loadShared(): Promise<Directory | null> {
  if (new URL(OWN, ADDRESS).href === DIRECTORY) return null
  return get(DIRECTORY).then(readDirectory).catch(() => null)
}

/** An island's app can be online before it is on the shared list. It still knows its own island, unless two have that name. */
export function withOwn({ join, islands }: Directory, atolls: Atoll[], name = ISLAND_NAME): Directory {
  if (islands.some(isHere)) return { join, islands }
  const own = atolls.flatMap((atoll) => atoll.islands.filter((place) => plain(place[0]) === plain(name)).map((place) => keyOf(atoll, place[0])))
  return { join, islands: own.length === 1 && !islands.some(({ at }) => at === own[0]) ? [...islands, { at: own[0], address: ADDRESS }] : islands }
}

/** How many trees another island has published. Null when its site can't be read, and then the page leaves it out. */
export async function countTrees(address: string): Promise<number | null> {
  try {
    const { trees } = (await get(`${address}data/trees.json`)) as { trees?: unknown }
    return Array.isArray(trees) ? trees.length : null
  } catch {
    return null
  }
}

const plain = (text: string) => text.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '')
/** A name people still search for, where the island's own name does not hold it. */
const ALSO: Record<string, string> = { Hulhumeedhoo: 'Hulhudhoo', Maradhoo: 'Maradhoo-Feydhoo' }
/** Islands whose name holds these letters, the ones that start with them first. */
export function findIslands(atolls: Atoll[], text: string) {
  const wanted = plain(text)
  if (!wanted) return []
  return atolls
    .flatMap((atoll) => atoll.islands.map((place) => ({ atoll, place, name: plain(place[0]) })))
    .filter(({ name, place }) => name.includes(wanted) || plain(ALSO[place[0]] ?? '').includes(wanted))
    .sort((a, b) => Number(b.name.startsWith(wanted)) - Number(a.name.startsWith(wanted)) || a.name.localeCompare(b.name))
}
