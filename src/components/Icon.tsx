import { SIGNS, type Drawing } from '../lib/mark'

/**
 * Every icon in the app, in a 24 by 24 box, with 2 left free on each side. A thing is a thin line with its shade falling
 * to the lower right, so its line stops 2 shorter there. Arrows, crosses and ticks are only a line.
 */
const ICONS = {
  map: {
    line: 'M3 5.5l5.5-2.5 6 2.5L20 3v13.5L14.5 19l-6-2.5L3 19zM8.5 3v13.5M14.5 5.5V19',
    shade: 'M3 5.5l5.5-2.5 6 2.5L20 3v13.5L14.5 19l-6-2.5L3 19z',
  },
  trees: SIGNS.standing,
  add: {
    line: 'M11 2.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM11 7v8M7 11h8',
    shade: 'M11 2.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z',
  },
  saw: SIGNS.lost,
  info: {
    line: 'M11 2.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM11 10.5V15M11 7v.01',
    shade: 'M11 2.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z',
  },
  search: {
    line: 'M9.5 3a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM14.3 14.3L20 20',
    shade: 'M9.5 3a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z',
  },
  camera: {
    line: 'M4.5 6h13a2.5 2.5 0 0 1 2.5 2.5v7.5a2.5 2.5 0 0 1-2.5 2.5h-13a2.5 2.5 0 0 1-2.5-2.5v-7.5a2.5 2.5 0 0 1 2.5-2.5zM7 6l1.5-2.8h5L15 6M11 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z',
    shade: 'M4.5 6h13a2.5 2.5 0 0 1 2.5 2.5v7.5a2.5 2.5 0 0 1-2.5 2.5h-13a2.5 2.5 0 0 1-2.5-2.5v-7.5a2.5 2.5 0 0 1 2.5-2.5z',
  },
  image: {
    line: 'M5 3.5h12a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-12a2.5 2.5 0 0 1-2.5-2.5v-10a2.5 2.5 0 0 1 2.5-2.5zM3 15.5l4.5-4.5 3.5 3.5 2.5-2.5 5.5 5M14.5 7.5v.01',
    shade: 'M5 3.5h12a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-12a2.5 2.5 0 0 1-2.5-2.5v-10a2.5 2.5 0 0 1 2.5-2.5z',
  },
  share: {
    line: 'M11 14V2.5M7 6.3l4-3.8 4 3.8M4 11v6.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V11',
    shade: 'M4 10.5h14v9H4z',
    falls: '1.8 1.8',
  },
  layers: {
    line: 'M11 3l9 5-9 5-9-5zM2 12.5l9 5 9-5',
    shade: 'M11 3l9 5-9 5-9-5z',
    falls: '1 5.5',
  },
  locate: {
    line: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM11 2v3M11 17v3M2 11h3M17 11h3M11 11v.01',
    shade: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',
  },
  mail: {
    line: 'M4.5 4h13a2.5 2.5 0 0 1 2.5 2.5v8.5a2.5 2.5 0 0 1-2.5 2.5h-13a2.5 2.5 0 0 1-2.5-2.5v-8.5a2.5 2.5 0 0 1 2.5-2.5zM2.7 5.7L11 12l8.3-6.3',
    shade: 'M4.5 4h13a2.5 2.5 0 0 1 2.5 2.5v8.5a2.5 2.5 0 0 1-2.5 2.5h-13a2.5 2.5 0 0 1-2.5-2.5v-8.5a2.5 2.5 0 0 1 2.5-2.5z',
  },
  island: {
    line: 'M3 17c1.5-2 4.5-3 8-3s6.5 1 8 3zM11 14V8.3M7.8 10a2.7 2.7 0 0 1-.6-5.2 4 4 0 0 1 7.6 0 2.7 2.7 0 0 1-.6 5.2zM2 20.5h16',
    shade: 'M3 17c1.5-2 4.5-3 8-3s6.5 1 8 3zM7.8 10a2.7 2.7 0 0 1-.6-5.2 4 4 0 0 1 7.6 0 2.7 2.7 0 0 1-.6 5.2z',
    falls: '2 2.2',
  },
  heart: {
    line: 'M11 19C5.5 15.4 2.5 12 2.5 8.3A4.6 4.6 0 0 1 11 5.8a4.6 4.6 0 0 1 8.5 2.5C19.5 12 16.5 15.4 11 19z',
    shade: 'M11 19C5.5 15.4 2.5 12 2.5 8.3A4.6 4.6 0 0 1 11 5.8a4.6 4.6 0 0 1 8.5 2.5C19.5 12 16.5 15.4 11 19z',
  },
  vetted: {
    line: 'M11 2.5l7.5 2.7v5.3c0 4.5-2.8 7.5-7.5 9.5-4.7-2-7.5-5-7.5-9.5V5.2zM7.5 11l2.5 2.5 4.5-5',
    shade: 'M11 2.5l7.5 2.7v5.3c0 4.5-2.8 7.5-7.5 9.5-4.7-2-7.5-5-7.5-9.5V5.2z',
  },
  install: {
    line: 'M7 2h8a2.5 2.5 0 0 1 2.5 2.5v13.5a2.5 2.5 0 0 1-2.5 2.5h-8a2.5 2.5 0 0 1-2.5-2.5v-13.5a2.5 2.5 0 0 1 2.5-2.5zM11 6v6.5M8.3 10L11 12.5 13.7 10M10 17h2',
    shade: 'M7 2h8a2.5 2.5 0 0 1 2.5 2.5v13.5a2.5 2.5 0 0 1-2.5 2.5h-8a2.5 2.5 0 0 1-2.5-2.5v-13.5a2.5 2.5 0 0 1 2.5-2.5z',
  },
  people: {
    line: 'M8.5 3.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2 19.5c0-3.7 2.8-6 6.5-6s6.5 2.3 6.5 6zM15 4a3.5 3.5 0 0 1 0 6M17.5 14c2 .7 3 2.5 3 5.5',
    shade: 'M8.5 3.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2 19.5c0-3.7 2.8-6 6.5-6s6.5 2.3 6.5 6z',
  },
  back: { line: 'M15 5l-7 7 7 7' },
  close: { line: 'M6 6l12 12M18 6L6 18' },
  plus: { line: 'M12 5v14M5 12h14' },
  minus: { line: 'M5 12h14' },
  down: { line: 'M6 9l6 6 6-6' },
  sort: { line: 'M7 5v14M4 16l3 3 3-3M17 19V5M14 8l3-3 3 3' },
  check: { line: 'M5 12.5l4.5 4.5L19 7.5' },
} satisfies Record<string, Drawing>

export type IconName = keyof typeof ICONS

/** Small inside fields and lists, normal almost everywhere, and large for the add and photo buttons. */
const SIZES = { small: 20, normal: 24, large: 28 }
/** Every line is this many pixels thick, whatever the size of the icon. */
const LINE = 1.8

/** `flip` mirrors arrows that point along the line of text, for Dhivehi. */
export function Icon({ name, size = 'normal', flip }: { name: IconName; size?: keyof typeof SIZES; flip?: boolean }) {
  const { line, shade, falls = '2 2' }: Drawing = ICONS[name]
  return (
    <svg
      width={SIZES[size]}
      height={SIZES[size]}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={(LINE * 24) / SIZES[size]}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={flip ? 'shrink-0 rtl:-scale-x-100' : 'shrink-0'}
    >
      {shade && <path d={shade} transform={`translate(${falls})`} stroke="none" className="fill-(--shade)" />}
      <path d={line} />
    </svg>
  )
}
