/**
 * Keeps the published photographs in Cloudflare R2, and shows them to the app.
 *
 *   anyone             ->  GET            ->  a photograph
 *   the Google script  ->  PUT or DELETE  ->  puts one in, or takes it out. This needs the key in PHOTO_KEY.
 *
 * How to set it up is in google/README.md.
 */
const NAME = /^\/(photos\/[A-Z]{3}-\d{4,6}-\d{1,3}(?:-s)?\.jpg)$/
const MAX = 3 * 1024 * 1024
const HEADERS = { 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin', 'X-Content-Type-Options': 'nosniff' }

const answer = (status, text) => new Response(text, { status, headers: { ...HEADERS, 'Cache-Control': 'no-store', 'Content-Type': 'text/plain;charset=utf-8' } })

/** Compares two keys in a way that takes equally long wherever they differ. */
async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map(async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))))
  return x.reduce((sum, byte, i) => sum | (byte ^ y[i]), 0) === 0
}

export default {
  async fetch(request, env) {
    const name = NAME.exec(new URL(request.url).pathname)?.[1]
    const { method } = request

    if (method === 'GET' || method === 'HEAD') {
      const photo = name && (await env.PHOTOS.get(name))
      if (!photo) return answer(404, 'There is no such photograph.')
      const headers = new Headers({ ...HEADERS, 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', ETag: photo.httpEtag })
      if (request.headers.get('If-None-Match') === photo.httpEtag) return new Response(null, { status: 304, headers })
      return new Response(method === 'HEAD' ? null : photo.body, { headers })
    }

    if (method !== 'PUT' && method !== 'DELETE') return answer(405, 'Not allowed.')
    const key = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1]
    if (!env.PHOTO_KEY || !key || !(await same(key, env.PHOTO_KEY))) return answer(401, 'The key is missing or wrong.')
    if (!name) return answer(400, 'That is not the name of a photograph.')
    if (method === 'DELETE') {
      await env.PHOTOS.delete(name)
      return answer(200, 'Deleted.')
    }
    if (Number(request.headers.get('Content-Length') ?? 0) > MAX) return answer(413, 'Too large.')
    const bytes = new Uint8Array(await request.arrayBuffer())
    if (bytes.length > MAX) return answer(413, 'Too large.')
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return answer(415, 'That is not a JPEG.')
    await env.PHOTOS.put(name, bytes, { httpMetadata: { contentType: 'image/jpeg' } })
    return answer(200, 'Saved.')
  },
}
