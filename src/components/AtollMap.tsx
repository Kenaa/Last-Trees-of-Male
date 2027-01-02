import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLanguage } from '../i18n'
import { halves, isHere, keyOf, landOf, unit, wholeName, type Atoll, type Joined, type Place } from '../lib/directory'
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
const LEFT = new Set(['HA', 'R', 'AA', 'F', 'Th', 'GA', 'S'])
const LABEL = '700 13px Madefor, sans-serif'

/** Fits a box of map units into the space, with room left at the top, the sides and the bottom. */
function fit([x0, y0, x1, y1]: number[], { w, h }: Size, top: number, side: number, bottom: number): View {
  const s = Math.max(0.001, Math.min((w - 2 * side) / (x1 - x0), (h - top - bottom) / (y1 - y0)))
  return { s, x: (w - s * (x1 + x0)) / 2, y: top + (h - top - bottom - s * (y1 - y0)) / 2 - s * y0 }
}

/** The centre of an atoll, or of two halves together, in map units. A reef that lies apart does not pull it away. */
function centre(parts: Atoll[]) {
  const points = parts.flatMap(({ reef }) => {
    const n = (reef.match(/-?[\d.]+/g) ?? []).map(Number)
    return n.flatMap((x, i) => (i % 2 ? [] : [[x, n[i + 1]]]))
  })
  const ys = points.map((p) => p[1])
  const [top, low] = [ys.reduce((a, b) => Math.min(a, b)), ys.reduce((a, b) => Math.max(a, b))]
  const y = (top + low) / 2
  const xs = points.filter((p) => Math.abs(p[1] - y) <= (low - top) / 4).map((p) => p[0]).sort((a, b) => a - b)
  const at = (part: number) => xs[Math.floor((xs.length - 1) * part)]
  return [(at(0.05) + at(0.95)) / 2, y]
}

/** The sea the map is drawn on. It has its full size from the start, so nothing moves when the map comes. */
export const seaClass = (atoll: boolean) => `relative overflow-hidden bg-sea ${atoll ? 'h-[52dvh] min-h-80' : 'min-h-[29rem] flex-1'}`

/** The whole country, or one atoll of it. The atolls are the trunk of a tree, and each name is a branch. */
export function AtollMap(props: Props) {
  const { t } = useLanguage()
  const { atolls, atoll, joined } = props
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size | null>(null)
  useLayoutEffect(() => {
    const look = () => setSize({ w: box.current!.clientWidth, h: box.current!.clientHeight })
    look()
    const watch = new ResizeObserver(look)
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [atoll])

  const view = useMemo(() => {
    if (!size) return null
    if (!atoll) return fit([45, 90, 1275, 7910], size, 12, 0, 12)
    const all = atoll.islands.map(([, lat, lng]) => unit(lat, lng))
    const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])]
    const view = fit([Math.min(...xs) - 45, Math.min(...ys) - 45, Math.max(...xs) + 45, Math.max(...ys) + 45], size, 24, 64, 28)
    // moves the atoll aside where that lets a joined island's tag stand in the open sea to its east
    const over = atoll.islands.map(([name], i) => (joined.has(keyOf(atoll, name)) ? view.x + xs[i] * view.s + 18 + tagWidth(name) - size.w : 0))
    return { ...view, x: view.x - Math.max(0, Math.min(Math.max(...over), view.x + Math.min(...xs) * view.s - 36)) }
  }, [size, atoll, joined])

  return (
    // the names are only in Latin letters, and west is on the left in every language
    <div ref={box} role="group" aria-label={t('atolls.map')} lang="en" dir="ltr" className={seaClass(Boolean(atoll))}>
      {size && view && (
        // shapes and names come together, already in their places
        <div key={atoll?.code ?? ''} className="appear absolute inset-0">
          <svg aria-hidden="true" className="absolute inset-0 size-full">
            <g transform={`translate(${view.x} ${view.y}) scale(${view.s})`}>
              {atolls.map((a) => (
                <g key={a.code} opacity={atoll && atoll !== a ? 0.35 : 1}>
                  <path d={a.reef} vectorEffect="non-scaling-stroke" className="fill-(--reef) stroke-(--reef)" />
                  <path d={a.land} vectorEffect="non-scaling-stroke" className="fill-(--sand) stroke-(--sand)" />
                </g>
              ))}
            </g>
          </svg>
          {atoll ? <Islands {...props} atoll={atoll} size={size} view={view} /> : <Atolls {...props} size={size} view={view} />}
        </div>
      )}
      <a href="https://www.openstreetmap.org/copyright" className="absolute end-1.5 bottom-0.5 text-[0.6875rem] text-ink no-underline">© OpenStreetMap</a>
    </div>
  )
}

function Atolls({ atolls, joined, onAtoll, size, view }: Props & { size: Size; view: View }) {
  const { t } = useLanguage()
  const branches = useMemo(() => {
    // the half with your island, or with one that has joined, is the one to see first
    const some = (test: (line?: Joined) => unknown) => (atoll: Atoll) => atoll.islands.some(([name]) => test(joined.get(keyOf(atoll, name))))
    const all = halves(atolls).map((parts) => {
      const mine = parts.find(some(isHere))
      const has = parts.filter(some(Boolean))
      return { parts, mine, has, first: mine ?? has[0] ?? parts[0], at: centre(parts) }
    }).sort((a, b) => a.at[1] - b.at[1])
    return [true, false].flatMap((left) => {
      const side = all.filter(({ parts }) => LEFT.has(parts[0].code) === left)
      // the same free space under each name, whether it has two halves below it or stands alone
      const tall = side.map(({ parts }) => (parts.length > 1 ? 58 : 24))
      const free = Math.min(32, (size.h - 44 - tall.reduce((sum, h) => sum + h, 0)) / (side.length - 1))
      const ys: number[] = []
      side.forEach(({ at }, i) => ys.push(Math.max(view.y + at[1] * view.s, i ? ys[i - 1] + tall[i - 1] + free : 26)))
      for (let i = ys.length - 1, next = size.h - 18 + free; i >= 0; i--) next = ys[i] = Math.min(ys[i], next - tall[i] - free + (i === ys.length - 1 ? 12 : 0))
      return side.map(({ at, parts, ...rest }, i) => ({ ...rest, parts, name: wholeName(parts[0]), left, end: ys[i], room: tall[i] + free,
x: view.x + at[0] * view.s, y: view.y + at[1] * view.s,
      }))
    })
  }, [atolls, joined, size, view])
  const sign = (atoll: Atoll, mine?: Atoll) => <span className={`flex size-5 items-center justify-center rounded-(--r-tab) ${atoll === mine ? 'bg-action text-on-action' : 'bg-leaf text-on-leaf'}`}><TreeSign size={14} /></span>
  return (
    <>
      <svg aria-hidden="true" className="absolute inset-0 size-full">
        {branches.map(({ parts, has, name, left, x, y, end }) => {
          const some = has.length > 0
          const words = 12 + width(name, '700 14px Madefor, sans-serif') + (some && parts.length === 1 ? 26 : 0) + 6
          const from = left ? words : size.w - words
          // level at the name, then one turn to the centre of the atoll
          const bend = x - (left ? 1 : -1) * Math.max(0, Math.min(Math.abs(y - end), Math.abs(x - from) - 10))
          return (
            <g key={name}>
              <path d={`M${from} ${end}H${bend}L${x} ${y}`} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={some ? 2.6 : 1.4} opacity={some ? 1 : 0.75} className="stroke-(--branch)" />
              <circle cx={x} cy={y} r={some ? 4 : 3} className="fill-(--branch)" />
            </g>
          )
        })}
      </svg>
      {branches.map(({ parts, has, mine, first, name, left, end, room }) => (
        <button
          key={name}
          type="button"
          onClick={() => onAtoll(first)}
          // the name is level with the end of its branch, and the two halves are under it
          style={{ top: end - 12, minHeight: Math.min(room, 48), [left ? 'left' : 'right']: 12 }}
          className={`press absolute flex flex-col text-sm leading-6 font-bold whitespace-nowrap text-ink ${left ? 'items-start' : 'items-end'}`}
        >
          <span className={`flex items-center gap-1.5 ${left ? '' : 'flex-row-reverse'}`}>
            {name}
            {parts.length === 1 && has.length > 0 && sign(first, mine)}
          </span>
          {parts.length > 1 && parts.map((atoll) => (
            <span key={atoll.code} className={`flex items-center gap-1.5 text-[0.8125rem] leading-4 font-medium ${left ? '' : 'flex-row-reverse'}`}> {atoll.name}{has.includes(atoll) && sign(atoll, mine)}</span>
          ))}
          {has.length > 0 && <span className="sr-only"> {mine ? t('atolls.here') : t('atolls.joined')}</span>}
        </button>
      ))}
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

const tagWidth = (name: string) => width(name, LABEL) + 34

type Spot = { place: Place; x: number; y: number; joined?: Joined; land: string | null; label?: { x: number; y: number; w: number; h: number } }
/** Puts each name beside its island where nothing is in the way. Names that don't fit are in the list under the map. */
function lay(atoll: Atoll, joined: Map<string, Joined>, size: Size, view: View): Spot[] {
  const land = landOf(atoll)
  const n = (atoll.land.match(/-?[\d.]+/g) ?? []).map(Number)
  const shore = n.flatMap((x, i) => (i % 2 ? [] : [[view.x + x * view.s, view.y + n[i + 1] * view.s]]))
  const spots: Spot[] = atoll.islands
    .map((place, i) => {
      const [x, y] = unit(place[1], place[2])
      return { place, x: view.x + x * view.s, y: view.y + y * view.s, land: land[i], joined: joined.get(keyOf(atoll, place[0])) }
    })
    .sort((a, b) => Number(Boolean(a.joined)) - Number(Boolean(b.joined)))
  const taken = spots.map(({ x, y }) => [x - 7, y - 7, x + 7, y + 7])
  for (const spot of [...spots].reverse()) {
    const { x, y, joined } = spot
    const w = joined ? tagWidth(spot.place[0]) : width(spot.place[0], LABEL) + 2
    const h = joined ? 26 : 16
    // a joined island's tag can stand further off, at the end of a short branch. The place that hides the least land wins.
    // Another island's name stands close to it, or a little further off when that is the only room there is.
    const tries = (joined ? [14, 26, 40, 60] : [10, 16]).flatMap((r) => {
      const near = r * 0.6
      return [[x + r, y - h / 2], [x - r - w, y - h / 2], [x - w / 2, y + r], [x - w / 2, y - r - h], [x + near, y - near - h], [x - near - w, y - near - h], [x + near, y + near], [x - near - w, y + near]].map(([a, b]) => [a, b, r])
    })
    const free = tries
      .filter(([a, b]) => a > 3 && b > 2 && a + w < size.w - 3 && b + h < size.h - 16 && !taken.some((o) => a < o[2] && a + w > o[0] && b < o[3] && b + h > o[1]))
      .map(([a, b, r]) => ({ x: a, y: b, w, h, r, hides: shore.filter(([p, q]) => p > a && p < a + w && q > b && q < b + h).length }))
      .sort((one, other) => (joined ? 0 : one.r - other.r) || one.hides - other.hides)
    // an island that is an atoll of its own fills the map, so its name stands outside its eastern shore
    const east = spots.length === 1 && shore.length ? shore.reduce((a, b) => (b[0] > a[0] ? b : a)) : null
    spot.label = east && east[0] + 10 + w < size.w - 3 ? { x: east[0] + 10, y: east[1] - h / 2, w, h } : free[0]
    if (spot.label) taken.push([spot.label.x, spot.label.y, spot.label.x + w, spot.label.y + h])
  }
  return spots
}

/** The islands themselves are the marks: people live on the dark ones, and the ones that have joined are green. */
function Islands({ atoll, joined, island, onIsland, size, view }: Props & { atoll: Atoll; size: Size; view: View }) {
  const { t } = useLanguage()
  const spots = useMemo(() => lay(atoll, joined, size, view), [atoll, joined, size, view])
  return (
    <>
      <svg aria-hidden="true" className="absolute inset-0 size-full">
        {spots.map(({ place: [name], x, y, joined, land, label }) => {
          const look = joined && !isHere(joined) ? 'fill-leaf stroke-leaf' : 'fill-(--branch) stroke-(--branch)'
          return (
            <g key={name}>
              {joined && label && <path d={`M${x} ${y}L${Math.max(label.x + 6, Math.min(x, label.x + label.w - 6))} ${Math.max(label.y + 6, Math.min(y, label.y + label.h - 6))}`} strokeWidth="2" className={look} />}
              {land ? <path d={land} transform={`translate(${view.x} ${view.y}) scale(${view.s})`} vectorEffect="non-scaling-stroke" strokeWidth="2.5" strokeLinejoin="round" className={look} /> : <circle cx={x} cy={y} r="4" className={look} />}
              {island === name && <circle cx={x} cy={y} r="15" fill="none" strokeWidth="3" className="stroke-ink" />}
            </g>
          )
        })}
      </svg>
      {spots.map(({ place: [name], x, y, joined, label }) => (
        <button
          key={name}
          type="button"
          aria-pressed={island === name}
          aria-label={`${name}, ${joined ? (isHere(joined) ? t('atolls.here') : t('atolls.joined')) : t('atolls.notJoined')}`}
          onClick={() => onIsland(name)}
          style={{ left: x - 22, top: y - 22 }}
          className="absolute size-11 rounded-full"
        >
          {label && (
            <span
              style={{ left: label.x - x + 22, top: label.y - y + 22, height: label.h }}
              className={`absolute flex items-center gap-1 text-[0.8125rem] leading-4 font-bold whitespace-nowrap ${joined ? `rounded-(--r-tab) px-1.5 ${isHere(joined) ? 'bg-action text-on-action' : 'bg-leaf text-on-leaf'}` : 'text-ink [text-shadow:0_0_3px_var(--sea),0_0_3px_var(--sea),0_0_3px_var(--sea)]'}`}
            >
              {joined && <TreeSign size={16} />}
              {name}
            </span>
          )}
        </button>
      ))}
    </>
  )
}

export const TreeSign = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={SIGNS.standing.line} />
  </svg>
)
