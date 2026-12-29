import { DISC, PLACE, SIGNS, signWeight, type Drawing } from '../lib/mark'
import type { Status } from '../lib/types'

/** The sign for a tree's state. It is always shown beside the word, so it is hidden from screen readers. */
export function TreeMark({ status, size = 40 }: { status: Status; size?: number }) {
  const { line, shade, falls = '2 2' }: Drawing = SIGNS[status]
  const gone = status === 'lost'
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={`shrink-0 ${gone ? 'text-on-lost' : 'text-on-leaf'}`}>
      <path d={DISC} className={gone ? 'fill-lost' : 'fill-leaf'} />
      <g transform={`translate(${PLACE.x} ${PLACE.y}) scale(${PLACE.scale})`}>
        <path d={shade} transform={`translate(${falls})`} fill="currentColor" opacity={PLACE.shade} />
        <path d={line} fill="none" stroke="currentColor" strokeWidth={signWeight(size)} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}
