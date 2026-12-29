import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl'
import { asset } from '../config'
import { DISC, PLACE, SIGNS, signWeight, type Drawing } from './mark'
import type { Lang, Status, Tree } from './types'

export type Theme = 'light' | 'dark'

/** `sea` is also --sea in index.css, which colours the top of the screen. */
const COLOURS = {
  light: {
    sea: '#a9dfe6', land: '#f8fbfa', green: '#d2ebda', building: '#cddcdf', road: '#ffffff',
    ink: '#05222b', halo: '#f8fbfa',
    leaf: '#13704f', onLeaf: '#ffffff', lost: '#d43a22', onLost: '#ffffff',
  },
  dark: {
    sea: '#05303d', land: '#0d1f26', green: '#17483b', building: '#2b4650', road: '#07151a',
    ink: '#ffffff', halo: '#031319',
    leaf: '#4fd396', onLeaf: '#04150f', lost: '#ff7d66', onLost: '#1d0601',
  },
} as const

type Options = {
  theme: Theme
  lang: Lang
  satellite: boolean
  trees: Tree[]
  selected: string | null
  me: { lat: number; lng: number } | null
}

const points = (list: { id: string; lat: number; lng: number; image: string; top: number }[]) => ({
  type: 'geojson' as const,
  data: {
    type: 'FeatureCollection' as const,
    features: list.map(({ id, lat, lng, image, top }) => ({
      type: 'Feature' as const,
      properties: { id, image, top },
      geometry: { type: 'Point' as const, coordinates: [lng, lat] },
    })),
  },
})

const grow = (small: number, large: number): ExpressionSpecification => [
  'interpolate', ['linear'], ['zoom'], 13, small, 18, large,
]

/** The whole map in one object, so a change of language, colours or trees is just a new style. */
export function mapStyle({ theme, lang, satellite, trees, selected, me }: Options): StyleSpecification {
  const c = COLOURS[theme]
  const placed = trees.filter((t): t is Tree & { lat: number; lng: number } => t.lat !== null && t.lng !== null)
  return {
    version: 8,
    sources: {
      land: { type: 'geojson', data: asset('map/land.json') },
      green: { type: 'geojson', data: asset('map/green.json') },
      buildings: { type: 'geojson', data: asset('map/buildings.json') },
      streets: { type: 'geojson', data: asset('map/streets.json') },
      satellite: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 19,
      },
      trees: points(
        placed.map((t) => ({ ...t, image: `${t.status}|${theme}|${t.id === selected}`, top: t.id === selected ? 1 : 0 })),
      ),
      me: points(me ? [{ id: 'me', ...me, image: `me|${theme}|false`, top: 0 }] : []),
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': c.sea } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': c.land } },
      { id: 'green', type: 'fill', source: 'green', paint: { 'fill-color': c.green } },
      {
        id: 'streets',
        type: 'line',
        source: 'streets',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': c.road,
          'line-width': [
            'interpolate', ['exponential', 1.7], ['zoom'],
            13, ['match', ['get', 'w'], 2, 2, 1, 1, 0.5],
            19, ['match', ['get', 'w'], 2, 26, 1, 14, 5],
          ],
        },
      },
      {
        id: 'buildings',
        type: 'fill',
        source: 'buildings',
        minzoom: 13,
        paint: { 'fill-color': c.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.75, 15, 1] },
      },
      {
        id: 'satellite',
        type: 'raster',
        source: 'satellite',
        layout: { visibility: satellite ? 'visible' : 'none' },
      },
      {
        id: 'street-names',
        type: 'symbol',
        source: 'streets',
        minzoom: 15.5,
        filter: ['any', ['has', 'en'], ['has', 'dv']],
        layout: {
          'symbol-placement': 'line-center',
          'icon-image': [
            'concat', 'street|', satellite ? 'dark' : theme, '|',
            lang === 'dv' ? ['coalesce', ['get', 'dv'], ['get', 'en']] : ['coalesce', ['get', 'en'], ['get', 'dv']],
          ],
          'icon-rotation-alignment': 'map',
          'icon-keep-upright': true,
          'icon-padding': 12,
          'symbol-sort-key': ['-', 0, ['get', 'w']],
        },
      },
      { id: 'me', type: 'symbol', source: 'me', layout: { 'icon-image': ['get', 'image'], 'icon-allow-overlap': true } },
      {
        id: 'trees',
        type: 'symbol',
        source: 'trees',
        layout: {
          'icon-image': ['get', 'image'],
          'icon-size': grow(0.75, 1.2),
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['get', 'top'],
        },
      },
    ],
  }
}

const SCALE = 2
type Drawn = { image: ImageData; pixelRatio: number }

function sheet(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): Drawn {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * SCALE)
  canvas.height = Math.ceil(height * SCALE)
  const g = canvas.getContext('2d')!
  g.scale(SCALE, SCALE)
  draw(g)
  return { image: g.getImageData(0, 0, canvas.width, canvas.height), pixelRatio: SCALE }
}

function mark(kind: string, theme: Theme, selected: boolean): Drawn {
  const c = COLOURS[theme]
  if (kind === 'me') {
    const size = 34
    return sheet(size, size, (g) => {
      g.beginPath()
      g.arc(size / 2, size / 2, size / 3, 0, 7)
      g.fillStyle = '#1769d2'
      g.strokeStyle = '#ffffff'
      g.lineWidth = 3.5
      g.fill()
      g.stroke()
    })
  }
  const { line, shade, falls = '2 2' }: Drawing = SIGNS[kind as Status]
  const gone = kind === 'lost'
  const size = selected ? 60 : 38
  return sheet(size, size, (g) => {
    g.scale(size / 54, size / 54)
    g.translate(3, 3)
    // an edge keeps the sign apart from buildings and satellite pictures
    const disc = new Path2D(DISC)
    g.strokeStyle = c.halo
    g.lineWidth = 5
    g.stroke(disc)
    g.fillStyle = gone ? c.lost : c.leaf
    g.fill(disc)
    g.fillStyle = g.strokeStyle = gone ? c.onLost : c.onLeaf
    g.translate(PLACE.x, PLACE.y)
    g.scale(PLACE.scale, PLACE.scale)
    const [x, y] = falls.split(' ').map(Number)
    g.save()
    g.translate(x, y)
    g.globalAlpha = PLACE.shade
    g.fill(new Path2D(shade))
    g.restore()
    g.lineWidth = signWeight(size)
    g.lineCap = g.lineJoin = 'round'
    g.stroke(new Path2D(line))
  })
}

/** Street names are drawn by the browser itself, because the map library cannot shape Dhivehi or load Faruma. */
function street(name: string, theme: Theme): Drawn {
  const c = COLOURS[theme]
  const dhivehi = /[\u0780-\u07bf]/.test(name)
  const font = `600 ${dhivehi ? 14 : 12}px ${dhivehi ? 'Faruma' : 'Madefor'}, sans-serif`
  const ruler = document.createElement('canvas').getContext('2d')!
  ruler.font = font
  return sheet(ruler.measureText(name).width + 8, 24, (g) => {
    g.font = font
    g.direction = dhivehi ? 'rtl' : 'ltr'
    g.textAlign = 'center'
    g.textBaseline = 'alphabetic'
    g.lineJoin = 'round'
    g.lineWidth = 3.5
    g.strokeStyle = c.halo
    g.fillStyle = c.ink
    const x = (ruler.measureText(name).width + 8) / 2
    g.strokeText(name, x, dhivehi ? 15 : 16)
    g.fillText(name, x, dhivehi ? 15 : 16)
  })
}

export async function drawImage(id: string): Promise<Drawn | null> {
  const [kind, theme, rest] = id.split('|') as [string, Theme, string]
  if (!theme) return null
  if (kind !== 'street') return mark(kind, theme, rest === 'true')
  await Promise.all([document.fonts.load('600 12px Madefor', 'A'), document.fonts.load('14px Faruma', 'ހ')])
  return street(rest, theme)
}
