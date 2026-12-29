import encode from '@jsquash/jpeg/encode'

/** MozJPEG, away from the page so that nothing on it stands still. It makes files about a third smaller than the browser does. */
addEventListener('message', async ({ data: { id, picture, quality } }: MessageEvent<{ id: number; picture: ImageData; quality: number }>) => {
  try {
    const bytes = await encode(picture, { quality })
    postMessage({ id, bytes }, { transfer: [bytes] })
  } catch {
    postMessage({ id })
  }
})
