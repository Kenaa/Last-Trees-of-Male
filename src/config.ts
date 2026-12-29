import { readDonate } from './lib/donate'

/** Where the app sends new records: the "/exec" address of the Google script. See google/README.md. */
export const SUBMIT_URL: string = import.meta.env.VITE_SUBMIT_URL ?? ''

/** Whether readers can choose Dhivehi. While it is off, every /dv address leads to the same page in English. */
export const DHIVEHI = import.meta.env.VITE_DHIVEHI === 'on'

/** Where donations go. The page and its button stay hidden until this is filled in. See README.md. */
export const DONATE = readDonate(import.meta.env)

export const REPO_URL = 'https://github.com/Kenaa/Last-Trees-of-Male'

export const MAX_PHOTOS = 5

/** Malé, Villimalé, Hulhulé and Hulhumalé. */
export const CITY_BOUNDS: [number, number, number, number] = [73.44, 4.13, 73.6, 4.28]
/** The island of Malé, which the map opens on. */
export const MALE_BOUNDS: [number, number, number, number] = [73.4995, 4.1675, 73.5204, 4.1818]
export const MALE_CENTRE = { lat: 4.1755, lng: 73.5093 }

/** Where the photographs are kept, with no slash at the end. The Google script puts them there. See google/README.md. */
export const PHOTO_URL: string = import.meta.env.VITE_PHOTO_URL ?? ''
export const photoAt = (path: string) => `${PHOTO_URL}/${path}`

export const asset = (path: string) => import.meta.env.BASE_URL + path.replace(/^\//, '')
