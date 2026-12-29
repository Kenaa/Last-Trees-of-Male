import island from '../island.json'
import { readDonate } from './lib/donate'

/** Where the app sends new records: the "/exec" address of the Google script. See google/README.md. */
export const SUBMIT_URL: string = import.meta.env.VITE_SUBMIT_URL ?? ''

/** Whether readers can choose Dhivehi. While it is off, every /dv address leads to the same page in English. */
export const DHIVEHI = import.meta.env.VITE_DHIVEHI === 'on'

/** Where donations go. The page and its button stay hidden until this is filled in. See README.md. */
export const DONATE = readDonate(import.meta.env)

/** Everything that belongs to this island and not to the app is in island.json. See DEVELOPMENT.md. */
export const REPO_URL = `https://github.com/${island.repository}`
/** The code that every island's app is built from. */
export const APP_URL = 'https://github.com/Kenaa/Last-Trees-of-Male'

export const MAX_PHOTOS = 5

type Box = [west: number, south: number, east: number, north: number]
/** How far the map can be moved. */
export const EDGES = island.map.edges as Box
/** What the map opens on. */
export const OPENS_ON = island.map.opensOn as Box
/** Where the pin of a new record starts. */
export const CENTRE = island.map.centre

export const ISLAND_NAME = island.name.en
export const ADDRESS = new URL(island.address).href

/** The list of islands that have joined, the same one for every island's app. Each app also carries a copy, for when it can't be reached. */
export const DIRECTORY = 'https://kenaa.github.io/Last-Trees-of-Male/data/islands.json'

/** Where the photographs are kept, with no slash at the end. The Google script puts them there. See google/README.md. */
export const PHOTO_URL: string = import.meta.env.VITE_PHOTO_URL ?? ''
export const photoAt = (path: string) => `${PHOTO_URL}/${path}`

export const asset = (path: string) => import.meta.env.BASE_URL + path.replace(/^\//, '')
