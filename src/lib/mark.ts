import type { Status } from './types'

/** A thin line in a 24 by 24 box, and a pale shape that is its shade. `falls` is how far the shade is moved. */
export type Drawing = { line: string; shade?: string; falls?: string }

const CROWN = 'M6.5 15A4.5 4.5 0 0 1 5.3 6.7a5.8 5.8 0 0 1 11.4 0A4.5 4.5 0 0 1 15.5 15z'

/** One sign for each state. The app and the map both draw them, inside a circle: green while the tree lives, red once it is gone. */
export const SIGNS = {
  standing: { line: `${CROWN}M11 20.5V10M11 13l2.5-2.5`, shade: CROWN },
  threatened: { line: `${CROWN}M11 15v5.5M11 5.7v4.1M11 12.4v.01`, shade: CROWN },
  // the shade is the crown it used to have
  cutback: { line: 'M11 20.5V7M11 17L6.3 13V10M11 14l4.7-4V7', shade: CROWN, falls: '0 0' },
  lost: {
    line: 'M10 8.5h7a2.5 2.5 0 0 1 2.5 2.5v4a2.5 2.5 0 0 1-2.5 2.5h-7zM10 15.5H3.7a1.9 1.9 0 0 1-1.7-2.8M2 11l1.5-1.6L5.2 11l1.6-1.6L8.4 11l1.6-1.4M12 8.5V6.5a3 3 0 0 1 3-3h4M14 13h2.5',
    shade: 'M10 8.5h7a2.5 2.5 0 0 1 2.5 2.5v4a2.5 2.5 0 0 1-2.5 2.5h-7zM10 11.5H2.5v4H10z',
  },
  relocated: {
    line: 'M7.7 11.3a3.4 3.4 0 0 1-.8-6.3 4.3 4.3 0 0 1 8.2 0 3.4 3.4 0 0 1-.8 6.3zM11 15.3V8.3M3 18.5h15.5M15.5 15.5l3 3-3 3',
    shade: 'M7.7 11.3a3.4 3.4 0 0 1-.8-6.3 4.3 4.3 0 0 1 8.2 0 3.4 3.4 0 0 1-.8 6.3z',
  },
} satisfies Record<Status, Drawing>

/** The circle, in a 48 by 48 box, and where the 24 by 24 drawing sits in it. */
export const DISC = 'M0 24a24 24 0 1 1 48 0a24 24 0 1 1-48 0z'
export const PLACE = { scale: 1.45, x: 7, y: 7, shade: 0.25 }
/** How thick a sign's line is in the 24 by 24 box. A small sign has a thicker one, or its line would be too thin to see. */
export const signWeight = (size: number) => (size < 30 ? 2.3 : 1.8)
