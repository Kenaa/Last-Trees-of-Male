import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLanguage } from '../i18n'
import { isHere, keyOf, unit, type Atoll, type Joined, type Place } from '../lib/directory'
import { SIGNS } from '../lib/mark'

type Props = {
  atolls: Atoll[]
  joined: Map<string, Joined>
  atoll?: Atoll
  island?: string
  onAtoll: (atoll: Atoll) => void
  onIsland: (name: string) => void
}
type Size = { w: number; h: number }
type View = { s: number; x: number; y: number }

/** Atolls whose names stand to the left of the chain. The others stand to the right. */
const LEFT = new Set(['HA', 'Sh', 'R', 'B', 'AA', 'ADh', 'F', 'Dh', 'Th', 'GDh'])
const LABEL = '700 13px Madefor, sans-serif'

/** Fits a box of map units into the space, with room left at the top, the sides and the bottom. */
function fit([x0, y0, x1, y1]: number[], { w, h }: Size, top: number, side: number, bottom: number): View {
  const s = Math.max(0.001, Math.min((w - 2 * side) / (x1 - x0), (h - top - bottom) / (y1 - y0)))
  return { s, x: (w - s * (x1 + x0)) / 2, y: top + (h - top - bottom - s * (y1 - y0)) / 2 - s * y0 }
}
const middle = (atoll: Atoll) => {
  const all = atoll.islands.map(([, lat, lng]) => unit(lat, lng))
  return [0, 1].map((i) => all.reduce((sum, p) => sum + p[i], 0) / all.length)
}

/** The whole country, or one atoll of it. The atolls are the trunk of a tree, and each name is a branch with a leaf. */
export function AtollMap(props: Props) {
  const { t } = useLanguage()
  const { atolls, atoll } = props
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size | null>(null)
  useLayoutEffect(() => {
    const look = () => setSize({ w: box.current!.clientWidth, h: box.current!.clientHeight })
    look()
    const watch = new ResizeObserver(look)
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])

  const view = useMemo(() => {
    if (!size) return null
    if (!atoll) return fit([45, 90, 1275, 7910], size, 12, 0, 12)
    const all = atoll.islands.map(([, lat, lng]) => unit(lat, lng))
    const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])]
    return fit([Math.min(...xs) - 45, Math.min(...ys) - 45, Math.max(...xs) + 45, Math.max(...ys) + 45], size, 24, 64, 28)
  }, [size, atoll])

  return (
    // the names are only in Latin letters, and west is on the left in every language
    <div ref={box} role="group" aria-label={t('atolls.map')} lang="en" dir="ltr" className={`relative overflow-hidden bg-sea ${atoll ? 'h-[52dvh] min-h-80' : 'min-h-[29rem] flex-1'}`}>
      <svg aria-hidden="true" className="absolute inset-0 size-full">
        <g style={view ? { transform: `translate(${view.x}px,${view.y}px) scale(${view.s})` } : { opacity: 0 }} className="origin-top-left transition-transform duration-500 ease-out">
          {atolls.map((a) => (
            <g key={a.code} className="transition-opacity" opacity={atoll && atoll !== a ? 0.35 : 1}>
              <path d={a.reef} vectorEffect="non-scaling-stroke" className="fill-(--reef) stroke-(--reef)" />
              <path d={a.land} vectorEffect="non-scaling-stroke" className="fill-(--sand) stroke-(--sand)" />
            </g>
          ))}
        </g>
      </svg>
      {size && view && (atoll ? <Islands {...props} atoll={atoll} size={size} view={view} /> : <Atolls {...props} size={size} view={view} />)}
      <a href="https://www.openstreetmap.org/copyright" className="absolute end-1.5 bottom-0.5 text-[0.6875rem] text-ink no-underline">© OpenStreetMap</a>
    </div>
  )
}

function Atolls({ atolls, joined, onAtoll, size, view }: Props & { size: Size; view: View }) {
  const { t } = useLanguage()
  const branches = useMemo(() => {
    const all = atolls.map((atoll) => ({ atoll, at: middle(atoll) })).sort((a, b) => a.at[1] - b.at[1])
    return [true, false].flatMap((left) => {
      const side = all.filter(({ atoll }) => LEFT.has(atoll.code) === left)
      const gap = Math.min(52, (size.h - 12) / side.length)
      const ys: number[] = []
      side.forEach(({ at }, i) => ys.push(Math.max(view.y + at[1] * view.s, i ? ys[i - 1] + gap : gap / 2 + 4)))
      for (let i = ys.length - 1, next = size.h - 6 + gap / 2; i >= 0; i--) next = ys[i] = Math.min(ys[i], next - gap)
      return side.map(({ atoll, at }, i) => ({ atoll, left, x: view.x + at[0] * view.s, y: view.y + at[1] * view.s, end: ys[i], gap }))
    })
  }, [atolls, size, view])
  return (
    <>
      <svg aria-hidden="true" className="absolute inset-0 size-full">
        {branches.map(({ atoll, left, x, y, end }) => {
          const has = atoll.islands.some(([name]) => joined.has(keyOf(atoll, name)))
          const words = 10 + 34 + 7 + width(atoll.name, '600 14px Madefor, sans-serif') + 6
          const to = left ? words : size.w - words
          return <path key={atoll.code} d={`M${x} ${y}C${(x + to) / 2} ${y} ${(x + to) / 2} ${end} ${to} ${end}`} fill="none" strokeLinecap="round" strokeWidth={has ? 2.6 : 1} opacity={has ? 1 : 0.55} className="stroke-(--branch)" />
        })}
      </svg>
      {branches.map(({ atoll, left, end, gap }) => {
        const all = atoll.islands.map(([name]) => joined.get(keyOf(atoll, name))).filter(Boolean)
        const here = all.some(isHere)
        return (
          <button
            key={atoll.code}
            type="button"
            onClick={() => onAtoll(atoll)}
            style={{ top: end - gap / 2, height: gap, [left ? 'left' : 'right']: 10 }}
            className={`press absolute flex items-center gap-[7px] rounded-(--r-tab) text-sm font-semibold whitespace-nowrap text-ink ${left ? '' : 'flex-row-reverse'}`}
          >
            <span className={`flex h-7.5 min-w-8.5 items-center justify-center rounded-(--r-tab) border-[3px] px-0.5 text-[0.8125rem] font-bold ${here ? 'border-action bg-action text-on-action' : all.length ? 'border-leaf bg-card' : 'border-card bg-card'}`} aria-hidden="true">{atoll.code}</span>
            <span>
              {atoll.name}
              {all.length > 0 && <span className="sr-only">{here ? t('atolls.here') : t('atolls.joined')}</span>}
            </span>
          </button>
        )
      })}
    </>
  )
}

let pen: CanvasRenderingContext2D | null
function width(text: string, font: string) {
  pen ??= document.createElement('canvas').getContext('2d')
  if (!pen) return text.length * 8
  pen.font = font
  return pen.measureText(text).width
}

type Spot = { place: Place; x: number; y: number; joined?: Joined; label?: [number, number] }
/** Puts each name beside its island where nothing is in the way. Names that don't fit are in the list under the map. */
function lay(atoll: Atoll, joined: Map<string, Joined>, size: Size, view: View): Spot[] {
  const spots: Spot[] = atoll.islands
    .map((place) => {
      const [x, y] = unit(place[1], place[2])
      return { place, x: view.x + x * view.s, y: view.y + y * view.s, joined: joined.get(keyOf(atoll, place[0])) }
    })
    .sort((a, b) => Number(Boolean(a.joined)) - Number(Boolean(b.joined)))
  const taken = spots.map(({ x, y, joined }) => ((r) => [x - r, y - r, x + r, y + r])(joined ? 19 : 8))
  for (const spot of [...spots].reverse()) {
    const { x, y } = spot
    const w = width(spot.place[0], LABEL) + 2
    const r = spot.joined ? 24 : 11
    const near = r * 0.6
    const tries: [number, number][] = [[x + r, y - 8], [x - r - w, y - 8], [x - w / 2, y + r - 1], [x - w / 2, y - r - 15], [x + near, y - r - 12], [x - near - w, y - r - 12], [x + near, y + r - 4], [x - near - w, y + r - 4]]
    spot.label = tries.find(([a, b]) => a > 3 && b > 2 && a + w < size.w - 3 && b + 16 < size.h - 16 && !taken.some((o) => a < o[2] && a + w > o[0] && b < o[3] && b + 16 > o[1]))
    // an island that has joined is always named
    if (!spot.label && spot.joined) spot.label = x + r + w < size.w - 3 ? tries[0] : tries[1]
    if (spot.label) taken.push([spot.label[0], spot.label[1], spot.label[0] + w, spot.label[1] + 16])
  }
  return spots
}

function Islands({ atoll, joined, island, onIsland, size, view }: Props & { atoll: Atoll; size: Size; view: View }) {
  const { t } = useLanguage()
  const spots = useMemo(() => lay(atoll, joined, size, view), [atoll, joined, size, view])
  return (
    <>
      {spots.map(({ place: [name], x, y, joined }) => (
        <button
          key={name}
          type="button"
          aria-pressed={island === name}
          aria-label={`${name}, ${joined ? (isHere(joined) ? t('atolls.here') : t('atolls.joined')) : t('atolls.notJoined')}`}
          onClick={() => onIsland(name)}
          style={{ left: x - 22, top: y - 22 }}
          className="absolute flex size-11 items-center justify-center"
        >
          <span className={`flex items-center justify-center ${joined ? 'size-8.5 rounded-(--r-tab) border-2 border-card' : 'size-3 rounded-full border-3 border-(--branch) bg-card'} ${joined ? (isHere(joined) ? 'bg-action text-on-action' : 'bg-leaf text-on-leaf') : ''} ${island === name ? 'outline-4 outline-ink' : ''}`}>
            {joined && <TreeSign />}
          </span>
        </button>
      ))}
      {spots.map(({ place: [name], label }) => label && (
        <span key={name} aria-hidden="true" style={{ left: label[0], top: label[1] }} className="pointer-events-none absolute text-[0.8125rem] leading-4 font-bold whitespace-nowrap text-ink [text-shadow:0_0_3px_var(--sea),0_0_3px_var(--sea),0_0_3px_var(--sea)]">{name}</span>
      ))}
    </>
  )
}

export const TreeSign = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={SIGNS.standing.line} />
  </svg>
)
