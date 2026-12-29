/** A photograph as it is kept and sent: two sizes of JPEG. Bytes, because Safari can lose stored files. */
export type LocalPhoto = { id: string; full: ArrayBuffer; thumb: ArrayBuffer }

const FULL = 1600
const THUMB = 480
/** MozJPEG's scale. At 75 a photograph of bark looks the same at full size, and is about a third smaller than before. */
const QUALITY = 75

export function fit(width: number, height: number, longest: number) {
  const scale = Math.min(1, longest / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** What the browser's own encoder is set to when MozJPEG does not run. */
const PLAIN = 0.8
/** The script takes no more than 2 MB. Only a very busy picture gets near it. */
const MOST = 1_800_000

let worker: Worker | null | undefined
let asked = 0
/** Squeezes the picture with MozJPEG. Returns nothing when this browser cannot run it. */
async function squeeze(picture: ImageData, quality: number): Promise<ArrayBuffer | undefined> {
  if (worker === null) return undefined
  try {
    const squeezer = (worker ??= new Worker(new URL('./jpeg.worker.ts', import.meta.url), { type: 'module' }))
    const id = ++asked
    return await new Promise((done, failed) => {
      const stop = new AbortController()
      const timer = setTimeout(() => failed(new Error('too slow')), 30_000)
      stop.signal.addEventListener('abort', () => clearTimeout(timer))
      const end = (bytes?: ArrayBuffer) => {
        stop.abort()
        if (bytes?.byteLength) done(bytes)
        else failed(new Error('no jpeg'))
      }
      squeezer.addEventListener('message', ({ data }: MessageEvent<{ id: number; bytes?: ArrayBuffer }>) => data.id === id && end(data.bytes), { signal: stop.signal })
      squeezer.addEventListener('error', () => end(), { signal: stop.signal })
      squeezer.postMessage({ id, picture, quality })
    })
  } catch {
    worker?.terminate()
    worker = null
    return undefined
  }
}

async function jpeg(picture: ImageBitmap | HTMLCanvasElement, longest: number, quality: number) {
  const { width, height } = fit(picture.width, picture.height, longest)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')
  if (!g) throw new Error('no canvas')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, width, height)
  // without this some browsers skip pixels, which loses fine detail
  g.imageSmoothingQuality = 'high'
  g.drawImage(picture, 0, 0, width, height)
  try {
    let bytes = await squeeze(g.getImageData(0, 0, width, height), quality)
    for (let plain = PLAIN; !bytes || (bytes.byteLength > MOST && plain > 0.3); plain -= 0.15) {
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', plain))
      if (!blob) throw new Error('no jpeg')
      bytes = await blob.arrayBuffer()
    }
    return bytes
  } finally {
    // iPhones keep canvas memory until it is made small
    canvas.width = canvas.height = 0
  }
}

/** Redrawing the picture makes it small enough to send, and drops the location and camera details inside it. */
export async function preparePhoto(file: Blob): Promise<LocalPhoto> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    return { id: crypto.randomUUID(), full: await jpeg(picture, FULL, QUALITY), thumb: await jpeg(picture, THUMB, QUALITY) }
  } finally {
    picture.close()
  }
}

/** How many patches of colour the longer side of a blurred photograph is made of. */
const PATCHES = 20

function drawn(picture: ImageBitmap | HTMLCanvasElement, width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')
  if (!g) throw new Error('no canvas')
  g.imageSmoothingQuality = 'high'
  g.drawImage(picture, 0, 0, width, height)
  return canvas
}

/**
 * The whole photograph as a few soft patches of colour. An ordinary blur can be partly undone. This cannot, because
 * only 20 by 15 colours or so are left of the picture. Safari cannot be relied on for a canvas filter either.
 */
export function smear(picture: ImageBitmap) {
  const small = fit(picture.width, picture.height, PATCHES)
  // by halves, so that every pixel counts and none is picked out by chance
  let now: ImageBitmap | HTMLCanvasElement = picture
  while (now.width > small.width * 2) {
    const half: HTMLCanvasElement = drawn(now, Math.ceil(now.width / 2), Math.max(1, Math.ceil(now.height / 2)))
    if (now instanceof HTMLCanvasElement) now.width = now.height = 0
    now = half
  }
  return drawn(drawn(now, small.width, small.height), picture.width, picture.height)
}

export const openPhoto = (photo: LocalPhoto) => createImageBitmap(new Blob([photo.full], { type: 'image/jpeg' }))

/** Both sizes again, from what is on the canvas. It takes the place of the old one, so nothing under a blur is kept. */
export const remakePhoto = async (photo: LocalPhoto, canvas: HTMLCanvasElement): Promise<LocalPhoto> =>
  ({ id: photo.id, full: await jpeg(canvas, FULL, QUALITY), thumb: await jpeg(canvas, THUMB, QUALITY) })

export function toBase64(bytes: ArrayBuffer) {
  const view = new Uint8Array(bytes)
  let text = ''
  for (let i = 0; i < view.length; i += 0x8000) text += String.fromCharCode(...view.subarray(i, i + 0x8000))
  return btoa(text)
}
