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
  const response = await fetch(address, { credentials: 'omit', signal: AbortSignal.timeout(wait) })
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

/** The shared list, or the copy that came with this app. */
export async function loadDirectory(): Promise<Directory> {
  const own = asset('data/islands.json')
  if (new URL(own, ADDRESS).href !== DIRECTORY) {
    try {
      return readDirectory(await get(DIRECTORY, 5_000))
    } catch {
      // no signal, or the list has moved
    }
  }
  return readDirectory(await get(own))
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
/** Islands whose name holds these letters, the ones that start with them first. */
export function findIslands(atolls: Atoll[], text: string) {
  const wanted = plain(text)
  if (!wanted) return []
  return atolls
    .flatMap((atoll) => atoll.islands.map((place) => ({ atoll, place, name: plain(place[0]) })))
    .filter(({ name }) => name.includes(wanted))
    .sort((a, b) => Number(b.name.startsWith(wanted)) - Number(a.name.startsWith(wanted)) || a.name.localeCompare(b.name))
}
