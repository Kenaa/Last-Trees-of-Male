/**
 * Puts one island's settings, map and trees in this copy of the app, before it is built.
 *
 *     node tools/use-island.mjs ../island
 *
 * It first checks them, and says in plain words what is missing. With --before-map it does not ask for the map yet.
 * Everything that belongs to the island this copy came with is replaced, so none of its accounts can be left behind.
 */
import { copyFile, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const MAPS = ['buildings', 'green', 'land', 'streets'].map((name) => `public/map/${name}.json`)
const ROOT = fileURLToPath(new URL('..', import.meta.url))

const isText = (value) => typeof value === 'string' && value.trim() !== ''
const web = (value) => typeof value === 'string' && URL.canParse(value) && new URL(value).protocol === 'https:'
/** West, south, east, north, somewhere in the Maldives. */
const isBox = (box) => Array.isArray(box) && box.length === 4 && box.every(Number.isFinite) && box[0] < box[2] && box[1] < box[3] && box[0] > 72 && box[2] < 74.5 && box[1] > -1.2 && box[3] < 7.6
const inside = (a, b) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3]
const CODE = /^[A-Z]{3}$/

/** What has to be put right in an island.json, in words for the person who fills it in. `directory` is the list of islands that have joined.
 * The address of the photographs is only made after the map, so `beforeMap` does not ask for it. */
export function problems(island, directory = { islands: [] }, beforeMap = false) {
  const wrong = []
  const need = (right, words) => right || wrong.push(words)
  const { name, about, repository, address, photos, map, code, otherCodes, wards } = island ?? {}
  need(isText(name?.en), 'name: write the island’s name in English.')
  need(isText(about?.en), 'about: write a sentence or two about the island’s trees in English.')
  need(/^[\w.-]+\/[\w.-]+$/.test(repository ?? ''), 'repository: write it like account/repository.')
  need(web(address) && address.endsWith('/'), 'address: write the whole address of the site, starting with https:// and ending with a slash.')
  if (web(address)) need(new URL(address).href === address, 'address: write the part before the first single slash in small letters, and leave out spaces.')
  need((beforeMap && !photos) || (web(photos) && !photos.endsWith('/')), 'photos: write the address of the photographs, starting with https:// and with no slash at the end.')

  const boxes = ['edges', 'cut', 'opensOn'].filter((part) => {
    const right = isBox(map?.[part])
    need(right, `map.${part}: write west, south, east and north, in that order.`)
    return right
  })
  if (boxes.length === 3) {
    need(inside(map.cut, map.edges), 'map.cut: it has to be inside map.edges.')
    need(inside(map.opensOn, map.cut), 'map.opensOn: it has to be inside map.cut.')
    const { lat, lng } = map.centre ?? {}
    need(Number.isFinite(lat) && Number.isFinite(lng) && inside([lng, lat, lng, lat], map.cut), 'map.centre: it has to be inside map.cut.')
  }

  const lists = Array.isArray(otherCodes) && Array.isArray(wards)
  need(lists, 'otherCodes and wards: leave them as [] when there are none.')
  const codes = [code, ...(lists ? otherCodes.map((other) => other?.code) : [])]
  need(codes.every((one) => CODE.test(one ?? '')), 'code: write three capital letters.')
  need(new Set(codes).size === codes.length, 'code: each one can be used only once.')
  need(!codes.includes('MDV'), 'code: MDV is for islands with no register of their own. Choose another.')
  for (const other of directory.islands)
    if (other.address !== address)
      for (const one of codes) need(!other.codes?.includes(one), `code: ${one} is already used by ${other.at.split('/')[1]}. Choose another.`)
  if (lists) {
    const ids = wards.map((ward) => ward?.id)
    need(wards.every((ward) => /^[a-z][a-z0-9-]*$/.test(ward?.id ?? '') && isText(ward?.en)), 'wards: each needs an id in small letters, and a name.')
    need(new Set(ids).size === ids.length, 'wards: two have the same id.')
    need(otherCodes.every((other) => Array.isArray(other?.wards) && Array.isArray(other?.boxes) && other.wards.every((id) => ids.includes(id)) && other.boxes.every(isBox)), 'otherCodes: each needs a list of wards that are in wards, and a list of boxes.')
  }
  return wrong
}

const read = async (file) => JSON.parse(await readFile(file, 'utf8'))

/** Checks the island in `from`, then puts it in the app in `to`. Returns what is wrong, and changes nothing if anything is. */
export async function useIsland(from, to = ROOT, { beforeMap = false } = {}) {
  let island
  try {
    island = await read(path.join(from, 'island.json'))
  } catch (error) {
    return [`island.json can't be read. Look for a missing comma or quotation mark. (${error.message})`]
  }
  const wrong = problems(island, await read(path.join(to, 'public/data/islands.json')), beforeMap)
  const ready = async (file, words) => read(path.join(from, file)).catch(() => void wrong.push(words))
  const register = await ready('public/data/trees.json', 'public/data/trees.json can’t be read.')
  if (register && !Array.isArray(register.trees)) wrong.push('public/data/trees.json has no list of trees.')
  if (!beforeMap) for (const file of MAPS) await ready(file, `${file} is missing. Run “Make the map” first.`)
  if (wrong.length) return wrong

  for (const file of ['island.json', 'public/data/trees.json']) await copyFile(path.join(from, file), path.join(to, file))
  // never the ones that came with the app, not even when the island has none
  await writeFile(path.join(to, '.env.production'), await readFile(path.join(from, '.env.production'), 'utf8').catch(() => ''))
  for (const file of MAPS) {
    await rm(path.join(to, file), { force: true })
    if (!beforeMap) await copyFile(path.join(from, file), path.join(to, file))
  }
  return []
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [from, ...options] = process.argv.slice(2)
  if (!from) throw new Error('Say which folder the island is in.')
  const wrong = await useIsland(path.resolve(from), ROOT, { beforeMap: options.includes('--before-map') })
  if (wrong.length) {
    for (const line of wrong) console.error(process.env.GITHUB_ACTIONS ? `::error::${line}` : `- ${line}`)
    process.exit(1)
  }
  console.log('The island is in place.')
}
