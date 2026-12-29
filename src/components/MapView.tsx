import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Map as MapLibre, setWorkerUrl, type PaddingOptions } from 'maplibre-gl'
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { CITY_BOUNDS, MALE_BOUNDS } from '../config'
import { useLanguage } from '../i18n'
import { useTheme } from '../lib/look'
import { drawImage, mapStyle } from '../lib/map-style'
import type { Tree } from '../lib/types'

setWorkerUrl(workerUrl)

export type Spot = { lat: number; lng: number }
export type Hit = { id: string; spot: Spot }
export type MapHandle = { flyTo: (spot: Spot, zoom?: number) => void; zoom: (by: number) => void }

type Props = {
  label: string
  ref?: Ref<MapHandle>
  start?: Spot & { zoom: number }
  trees?: Tree[]
  selected?: string | null
  me?: Spot | null
  satellite?: boolean
  padding?: PaddingOptions
  /** A picture of a place rather than a map to use. */
  still?: boolean
  onSelect?: (hit: Hit | null, zoom: number) => void
  /** Called with the place a person tapped, which the map then moves to. */
  onTap?: (spot: Spot) => void
  /** Called when a person moves the map, not when the app does. */
  onMove?: (centre: Spot, zoom: number) => void
  className?: string
}

const NO_TREES: Tree[] = []
const [west, south, east, north] = CITY_BOUNDS

export default function MapView({
  label,
  ref,
  start,
  trees = NO_TREES,
  selected = null,
  me = null,
  satellite = false,
  padding,
  still = false,
  onSelect,
  onTap,
  onMove,
  className,
}: Props) {
  const { lang, t } = useLanguage()
  const theme = useTheme()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibre | null>(null)
  const [failed, setFailed] = useState(false)
  const handlers = useRef({ onSelect, onTap, onMove })
  useEffect(() => {
    handlers.current = { onSelect, onTap, onMove }
  })

  const style = () => mapStyle({ theme, lang, satellite, trees, selected, me })

  useEffect(() => {
    let made: MapLibre
    try {
      made = new MapLibre({
        container: box.current!,
        style: style(),
        ...(start ? { center: [start.lng, start.lat] as [number, number], zoom: start.zoom } : { bounds: MALE_BOUNDS, fitBoundsOptions: { padding } }),
        minZoom: 11.5,
        maxZoom: 20,
        maxBounds: [west - 0.05, south - 0.05, east + 0.05, north + 0.05],
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        interactive: !still,
        fadeDuration: 0,
      })
    } catch {
      // no WebGL on this device
      setFailed(true)
      return
    }
    map.current = made
    if (padding) made.setPadding(padding)
    made.touchZoomRotate.disableRotation()
    made.keyboard.disableRotation()
    made.getCanvas().setAttribute('aria-label', label)
    if (still) made.getCanvas().setAttribute('role', 'img')
    made.setMissingStyleImageResolver(async (id) => {
      const drawn = await drawImage(id)
      if (drawn && !made.hasImage(id)) made.addImage(id, drawn.image, { pixelRatio: drawn.pixelRatio })
    })

    made.on('click', ({ point, lngLat, originalEvent }) => {
      if (originalEvent.defaultPrevented) return
      if (handlers.current.onTap) {
        made.easeTo({ center: lngLat, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300 })
        return handlers.current.onTap({ lat: lngLat.lat, lng: lngLat.lng })
      }
      const near = made.queryRenderedFeatures(
        [
          [point.x - 22, point.y - 22],
          [point.x + 22, point.y + 22],
        ],
        { layers: ['trees'] },
      )
      const away = (f: (typeof near)[number]) => {
        if (f.geometry.type !== 'Point') return Infinity
        const at = made.project(f.geometry.coordinates as [number, number])
        return Math.hypot(at.x - point.x, at.y - point.y)
      }
      const hit = near.sort((a, b) => away(a) - away(b))[0]
      if (!hit || hit.geometry.type !== 'Point') return handlers.current.onSelect?.(null, made.getZoom())
      const [lng, lat] = hit.geometry.coordinates as [number, number]
      handlers.current.onSelect?.({ id: String(hit.properties.id), spot: { lat, lng } }, made.getZoom())
    })
    made.on('mousemove', ({ point }) => {
      if (!handlers.current.onSelect) return
      made.getCanvas().style.cursor = made.queryRenderedFeatures(point, { layers: ['trees'] }).length ? 'pointer' : ''
    })
    made.on('moveend', (event) => {
      if (!('originalEvent' in event) || !event.originalEvent) return
      const { lat, lng } = made.getCenter()
      handlers.current.onMove?.({ lat, lng }, made.getZoom())
    })
    return () => {
      made.remove()
      map.current = null
    }
    // the map is made once; everything that changes goes through the style below
  }, [])

  const drawn = useRef(false)
  useEffect(() => {
    if (!drawn.current) {
      drawn.current = true
      return
    }
    map.current?.setStyle(style(), { diff: true })
    map.current?.getCanvas().setAttribute('aria-label', label)
  }, [theme, lang, satellite, trees, selected, me, label])

  useImperativeHandle(ref, () => ({
    zoom: (by) => void map.current?.easeTo({ zoom: map.current.getZoom() + by, duration: 200 }),
    flyTo: ({ lat, lng }, zoom) => {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      map.current?.easeTo({ center: [lng, lat], zoom: Math.max(zoom ?? 0, map.current.getZoom()), duration: calm ? 0 : 500 })
    },
  }))

  return (
    <div className={`relative overflow-hidden bg-sea ${className ?? ''}`}>
      {failed ? (
        <p className="m-0 flex h-full items-center justify-center p-8 text-center text-balance">{t('map.failed')}</p>
      ) : (
        <div ref={box} dir="ltr" className="absolute! inset-0" />
      )}
    </div>
  )
}

/** The least the sources allow: OpenStreetMap's name, linked to its licence, and the names behind the satellite
    pictures, whose streets are still OpenStreetMap's. About names everybody else. */
export function MapCredit({ satellite, className }: { satellite?: boolean; className?: string }) {
  const { t } = useLanguage()
  return (
    <div className={`pointer-events-none ${className ?? ''}`}>
      <p dir="ltr" lang="en" className="m-0 w-fit rounded bg-ground px-1 text-[0.625rem] leading-normal text-muted">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="pointer-events-auto relative text-inherit no-underline before:absolute before:-inset-1.5">{t('map.credit')}</a>
        {satellite && ` · ${t('map.creditSatellite')}`}
      </p>
    </div>
  )
}
