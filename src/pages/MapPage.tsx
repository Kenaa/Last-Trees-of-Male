import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { SearchBox, StatusChips } from '../components/Filters'
import { Icon } from '../components/Icon'
import type { Hit, MapHandle, Spot } from '../components/MapView'
import { LoadFailed, Loading, OtherLanguage } from '../components/Shell'
import { useToast } from '../components/Toast'
import { TreeRow } from '../components/TreeRow'
import { useLanguage } from '../i18n'
import { useFilters } from '../lib/filters'
import { usePage, useRegister } from '../lib/hooks'
import { matches, sortTrees } from '../lib/register'
import type { Tree } from '../lib/types'

const MapView = lazy(() => import('../components/MapView'))
const MapCredit = lazy(() => import('../components/MapView').then((m) => ({ default: m.MapCredit })))

const NONE: Tree[] = []
/** The same test as the "side" layout in index.css. */
const SIDE = matchMedia('(width >= 64rem), (orientation: landscape) and (height < 30rem)').matches
/** Where the reader left the map, so coming back from a tree does not lose the place. */
let last: (Spot & { zoom: number }) | undefined

export default function MapPage() {
  const { t, lang } = useLanguage()
  const heading = usePage(t('app'))
  const { register, failed, retry } = useRegister()
  const of = useFilters()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const map = useRef<MapHandle>(null)
  const toast = useToast()
  const [satellite, setSatellite] = useState(false)
  const [open, setOpen] = useState(false)
  const [me, setMe] = useState<Spot | null>(null)

  const all = register?.trees ?? NONE
  // The open tree is in the address, so the back button closes its card and a link can open it.
  const asked = params.get('tree')
  const chosen = asked ? all.find((tree) => tree.id === asked) : undefined
  const hit: Hit | null = chosen?.lat != null && chosen.lng != null ? { id: chosen.id, spot: { lat: chosen.lat, lng: chosen.lng } } : null
  /** Set when a tap on the map opened the card: in a step of its own, or in place of another card. */
  const tapped = (location.state as { card?: 'new' | 'swapped' } | null)?.card

  const show = (id: string | null, options: { replace?: boolean; state?: object }) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now)
        if (id) next.set('tree', id)
        else next.delete('tree')
        return next
      },
      { ...options, preventScrollReset: true },
    )
  const closing = useRef(false)
  useEffect(() => void (closing.current = false), [location.key])
  const close = () => {
    if (!hit || closing.current) return
    closing.current = true
    if (tapped === 'new') navigate(-1)
    else show(null, { replace: true })
  }
  const shownFirst = useRef(hit?.id)
  useEffect(() => {
    if (hit && hit.id !== shownFirst.current) map.current?.flyTo(hit.spot, tapped ? undefined : 17.5)
    shownFirst.current = undefined
  }, [hit?.id])

  const { q, status } = of.filters
  const shown = useMemo(() => sortTrees(all.filter((tree) => matches(tree, { q, status })), 'newest', lang), [all, q, status, lang])

  const locate = () => {
    if (!navigator.geolocation) return toast(t('map.locateFailed'))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const spot = { lat: coords.latitude, lng: coords.longitude }
        setMe(spot)
        map.current?.flyTo(spot, 17)
      },
      () => toast(t('map.locateFailed')),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    )
  }

  const start = hit && !(tapped && last) ? { ...hit.spot, zoom: 17.5 } : last
  const ready = register !== null || failed

  return (
    <>
    {/* An iPhone paints the strip behind its clock in the colour of a wide, fixed bar at the top of the page. In the
        colour of the sea, the map seems to run to the edge of the screen, and the fade hides where land meets it. */}
    <div data-top-strip aria-hidden="true" className={`pointer-events-none fixed inset-x-0 top-0 z-[5] h-3 side:hidden ${satellite ? 'bg-(--sea-satellite)' : 'bg-sea'}`}>
      <div className={`absolute inset-x-0 top-full h-6 bg-linear-to-b to-transparent ${satellite ? 'from-(--sea-satellite)' : 'from-sea'}`} />
    </div>
    <div data-fills-screen data-two-colours className="h-[calc(100dvh-var(--bar-height))] overflow-y-auto [container:map/size] side:h-dvh">
    <div className="relative grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] tight:flex tight:h-auto tight:flex-col side:grid-cols-[min(26rem,52%)_minmax(0,1fr)] side:grid-rows-[auto_auto_minmax(0,1fr)] side:bg-page">
      <div className="pointer-events-none absolute inset-x-4 top-[calc(var(--search-gap)+env(safe-area-inset-top))] z-10 flex flex-col gap-2 *:pointer-events-auto tight:static tight:p-4 side:static side:col-start-1 side:p-4 side:pb-1">
        <SearchBox
          of={of}
          look="h-14"
          end={<OtherLanguage className="group-has-[input:focus]:sr-only" />}
          name={
            <span className="pointer-events-none absolute inset-0 flex flex-col justify-center group-has-[input:focus]:sr-only group-has-[input:not(:placeholder-shown)]:sr-only">
              <h1 ref={heading} tabIndex={-1} className="m-0 truncate text-[min(1.0625rem,5.2cqi)] leading-tight font-extrabold">{t('app')}</h1>
              <span aria-hidden="true" className="truncate text-[min(0.875rem,3.8vw)] leading-snug text-muted"><span className="@max-[18rem]:hidden">{t('search')}</span><span className="hidden @max-[18rem]:inline">{t('map.search')}</span></span>
            </span>
          }
        />
      </div>

      <div className="relative col-start-1 row-start-1 -mb-6 tight:mb-2 tight:h-[60dvh] tight:shrink-0 side:col-start-2 side:row-start-1 side:row-span-3 side:mb-0">
        <Suspense fallback={<div className="h-full bg-sea" />}>
          {ready && (
            <MapView
              ref={map}
              label={t('map.label')}
              className="h-full"
              start={start}
              padding={SIDE ? { top: 16, bottom: 16, left: 16, right: 16 } : { top: 84, bottom: 96, left: 8, right: 8 }}
              trees={shown}
              selected={hit?.id ?? null}
              me={me}
              satellite={satellite}
              onMove={(spot, zoom) => (last = { ...spot, zoom })}
              onSelect={(next, zoom) => {
                if (!next) return close()
                last = { ...next.spot, zoom }
                if (hit) show(next.id, { replace: true, state: { card: tapped ?? 'swapped' } })
                else show(next.id, { state: { card: 'new' } })
              }}
            />
          )}
        </Suspense>
      </div>

      {/* The buttons sit above the filters, however many lines those take. */}
      <div className="pointer-events-none z-10 col-start-1 row-start-1 mb-2 flex flex-col gap-1 self-end tight:self-stretch [&_button]:pointer-events-auto side:contents">
        <div className="flex items-end justify-between gap-2 px-4 max-side:max-[22rem]:flex-col side:z-10 side:col-start-2 side:row-start-1 side:row-span-3 side:self-end side:pe-[calc(1rem+var(--edge-end))] side:pb-4">
          <Suspense fallback={<span />}><MapCredit satellite={satellite} className="max-side:max-[22rem]:order-last max-side:max-[22rem]:self-start" /></Suspense>
          <div className="flex flex-col gap-2">
            <button type="button" className="round float hidden side:flex" aria-label={t('map.zoomIn')} onClick={() => map.current?.zoom(1)}><Icon name="plus" /></button>
            <button type="button" className="round float hidden side:flex" aria-label={t('map.zoomOut')} onClick={() => map.current?.zoom(-1)}><Icon name="minus" /></button>
            <button type="button" className="round float" aria-pressed={satellite} aria-label={satellite ? t('map.streets') : t('map.satellite')} onClick={() => setSatellite(!satellite)}>
              <Icon name={satellite ? 'map' : 'layers'} />
            </button>
            <button type="button" className="round float" aria-label={t('map.locate')} onClick={locate}>
              <Icon name="locate" />
            </button>
          </div>
        </div>
        <div className="side:col-start-1 side:row-start-2">
          <StatusChips of={of} trees={all} />
        </div>
      </div>

      <section className="relative z-10 col-start-1 row-start-2 max-h-[46dvh] overflow-y-auto overscroll-contain tight:max-h-none rounded-[var(--r-sheet)] bg-card px-4 pt-2 pb-3 side:max-h-none side:pb-8 side:col-start-1 side:row-start-3 side:mt-2 side:rounded-none">
        {hit && chosen ? (
          <div role="status">
            <div className="flex items-center justify-between">
              <h2 className="m-0 text-lg leading-7 font-extrabold">{chosen.id}</h2>
              <button type="button" aria-label={t('close')} onClick={close} className="press -my-2 -me-2.5 flex size-11 items-center justify-center rounded-(--r-icon)">
                <Icon name="close" size="small" />
              </button>
            </div>
            <TreeRow tree={chosen} />
          </div>
        ) : (
          <>
            {failed && <LoadFailed retry={retry} />}
            {!ready && <Loading />}
            {register && (
              <>
                <div className="flex min-h-11 items-center justify-between">
                  <h2 className="m-0 text-lg leading-7 font-extrabold" aria-live="polite">
                    {shown.length === 1 ? t('count.one') : t('count.many', { n: shown.length })}
                  </h2>
                  {shown.length > 1 && (
                    <button type="button" aria-expanded={open} aria-label={t('map.list')} onClick={() => setOpen(!open)} className="press -me-2.5 flex size-11 items-center justify-center rounded-(--r-icon) side:hidden">
                      <span className={open ? '' : 'rotate-180'}><Icon name="down" /></span>
                    </button>
                  )}
                </div>
                {shown.length === 0 && <p className="mt-1">{t(all.length ? 'filter.none' : 'filter.empty')}</p>}
                <ul className={`m-0 list-none p-0 ${open ? '' : 'max-side:*:not-first:hidden'}`}>
                  {shown.map((tree) => (
                    <li key={tree.id}><TreeRow tree={tree} /></li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </section>
    </div>
    </div>
    </>
  )
}
