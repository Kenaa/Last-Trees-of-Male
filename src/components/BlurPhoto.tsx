import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useLanguage } from '../i18n'
import { openPhoto, remakePhoto, smear, type LocalPhoto } from '../lib/photos'
import { ErrorText } from './Fields'
import { Icon } from './Icon'

type Point = { x: number; y: number }
/** One rub of the finger, in the pixels of the photograph. */
type Rub = { width: number; points: Point[] }

/** How wide a rub is on the screen: about a fingertip. */
const TIP = 44

function draw(g: CanvasRenderingContext2D, paint: CanvasPattern, { width, points }: Rub, from = 0) {
  const [first, ...rest] = points.slice(from)
  if (!first) return
  g.strokeStyle = paint
  g.lineWidth = width
  g.lineCap = g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(first.x, first.y)
  // a line of no length is not drawn, and a tap has to leave a mark
  g.lineTo(first.x + 0.1, first.y)
  for (const { x, y } of rest) g.lineTo(x, y)
  g.stroke()
}

/** Covers the screen with one photograph, to rub faces out of. What is under a rub is gone from the photograph that is kept. */
export function BlurPhoto({ photo, n, onDone, onClose }: { photo: LocalPhoto; n: number; onDone: (photo: LocalPhoto) => void; onClose: () => void }) {
  const { t } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const source = useRef<{ picture: ImageBitmap; paint: CanvasPattern } | null>(null)
  const rubs = useRef<Rub[]>([])
  const rubbing = useRef(false)
  /** True while the blurred photograph is made. The tool stays open until then, or the face would stay without a word. */
  const saving = useRef(false)
  const [count, setCount] = useState(0)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  /** Where the ring for the keyboard is, from 0 to 1. It shows once an arrow key is used. */
  const [ring, setRing] = useState<Point | null>(null)

  useLayoutEffect(() => dialog.current?.showModal(), [])

  useEffect(() => {
    let current = true
    const shown = canvas.current!
    openPhoto(photo).then((picture) => {
      if (!current) return picture.close()
      shown.width = picture.width
      shown.height = picture.height
      const g = shown.getContext('2d')!
      source.current = { picture, paint: g.createPattern(smear(picture), 'no-repeat')! }
      g.drawImage(picture, 0, 0)
      setReady(true)
    }).catch(() => current && setFailed(true))
    return () => {
      current = false
      source.current?.picture.close()
      source.current = null
      // iPhones keep canvas memory until it is made small. When it is still being saved, done() does this.
      if (!saving.current) shown.width = shown.height = 0
    }
  }, [photo])

  const at = (event: { clientX: number; clientY: number }): Point => {
    const { left, top, width, height } = canvas.current!.getBoundingClientRect()
    return { x: ((event.clientX - left) / width) * canvas.current!.width, y: ((event.clientY - top) / height) * canvas.current!.height }
  }
  const start = (point: Point) => {
    const g = canvas.current!.getContext('2d')!
    const rub = { width: (TIP * canvas.current!.width) / canvas.current!.clientWidth, points: [point] }
    rubs.current.push(rub)
    draw(g, source.current!.paint, rub)
    setCount(rubs.current.length)
  }
  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!source.current || busy || !event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    rubbing.current = true
    setRing(null)
    start(at(event))
  }
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const rub = rubs.current.at(-1)
    if (!rubbing.current || !event.isPrimary || !rub || !source.current) return
    const from = rub.points.length - 1
    // a quick finger passes several points between two pictures on the screen
    const passed = event.nativeEvent.getCoalescedEvents?.() ?? []
    rub.points.push(...(passed.length ? passed : [event]).map(at))
    draw(canvas.current!.getContext('2d')!, source.current.paint, rub, from)
  }
  const up = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.isPrimary) rubbing.current = false
  }

  const keys = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (!source.current || busy || (!step && event.key !== ' ')) return
    event.preventDefault()
    const { clientWidth, clientHeight, width, height } = canvas.current!
    const now = ring ?? { x: 0.5, y: 0.5 }
    const kept = (value: number) => Math.min(1, Math.max(0, value))
    if (step) setRing({ x: kept(now.x + (step[0]! * TIP) / 3 / clientWidth), y: kept(now.y + (step[1]! * TIP) / 3 / clientHeight) })
    else {
      setRing(now)
      start({ x: now.x * width, y: now.y * height })
    }
  }

  const undo = () => {
    if (!source.current || busy || !rubs.current.length) return
    rubs.current.pop()
    const g = canvas.current!.getContext('2d')!
    g.drawImage(source.current.picture, 0, 0)
    for (const rub of rubs.current) draw(g, source.current.paint, rub)
    setCount(rubs.current.length)
  }
  const done = async () => {
    if (busy) return
    if (!rubs.current.length) return dialog.current?.close()
    setBusy(true)
    setFailed(false)
    saving.current = true
    const shown = canvas.current!
    try {
      // this counts even when the page was left in the meantime
      onDone(await remakePhoto(photo, shown))
      saving.current = false
      dialog.current?.close()
    } catch {
      saving.current = false
      // stays open, so that nobody thinks a face is gone when it is not
      setFailed(true)
      setBusy(false)
    } finally {
      if (!canvas.current) shown.width = shown.height = 0
    }
  }

  const shown = canvas.current
  return (
    <dialog
      ref={dialog}
      aria-labelledby="blur-title"
      onCancel={(event) => saving.current && event.preventDefault()}
      // a browser may close it at the second Escape, whatever the page says
      onClose={() => (saving.current ? dialog.current?.showModal() : onClose())}
      className="m-0 h-dvh max-h-none w-full max-w-none flex-col gap-3 border-0 bg-page px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] text-ink open:flex"
    >
      <div className="grid grid-cols-[48px_1fr_48px] items-center">
        <button type="button" className="round" aria-label={t('blur.close')} aria-disabled={busy} onClick={() => !busy && dialog.current?.close()}>
          <Icon name="close" />
        </button>
        <h2 id="blur-title" className="m-0 text-center text-xl font-extrabold">{t('blur.title')}</h2>
      </div>
      <p id="blur-hint" className="m-0 text-center text-base text-balance">{t('blur.hint')}</p>
      <div className="relative min-h-0 flex-1">
        <canvas
          ref={canvas}
          tabIndex={0}
          role="application"
          aria-label={t('blur.photo', { n })}
          aria-describedby="blur-hint"
          data-ready={ready}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={keys}
          onBlur={() => setRing(null)}
          className="absolute inset-0 m-auto max-h-full max-w-full cursor-crosshair touch-none select-none [-webkit-touch-callout:none]"
        />
        {ring && shown && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -translate-1/2 rounded-full border-3 border-[#fff] outline-2 outline-[#000]"
            style={{ width: TIP, height: TIP, left: shown.offsetLeft + ring.x * shown.clientWidth, top: shown.offsetTop + ring.y * shown.clientHeight }}
          />
        )}
      </div>
      <div role="status" className="text-center empty:hidden">
        {busy && <p className="m-0">{t('add.photoBusy')}</p>}
        {failed && <ErrorText>{t('blur.failed')}</ErrorText>}
      </div>
      <div className="mx-auto grid w-full max-w-xl grid-cols-2 gap-2.5">
        <button type="button" className="btn-plain aria-disabled:opacity-60" aria-disabled={!count || busy} onClick={undo}>{t('add.undo')}</button>
        <div className="flip contents"><button type="button" className="btn-main" aria-disabled={busy} onClick={() => void done()}>{t('blur.done')}</button></div>
      </div>
    </dialog>
  )
}
