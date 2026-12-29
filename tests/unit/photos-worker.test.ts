import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
// @ts-expect-error it is plain JavaScript, so that it can be pasted into Cloudflare
import worker from '../../photos-worker/worker.js'

const jpeg = readFileSync(new URL('../photos/MLE-0001-1-s.jpg', import.meta.url))
const NAME = 'photos/MLE-0001-1.jpg'

describe('the photo worker', () => {
  let kept: Map<string, Uint8Array>
  const ask = (method: string, path: string, { key, body, ...headers }: { key?: string; body?: Uint8Array } & Record<string, any> = {}, secret: string | undefined = 'secret'): Promise<Response> =>
    worker.fetch(new Request(`https://photos.example/${path}`, { method, body: body as BodyInit, headers: { ...headers, ...(key && { Authorization: `Bearer ${key}` }) } }), {
      PHOTO_KEY: secret,
      PHOTOS: {
        get: async (name: string) => (kept.has(name) ? { body: kept.get(name), httpEtag: '"1"' } : null),
        put: async (name: string, bytes: Uint8Array) => void kept.set(name, bytes),
        delete: async (name: string) => void kept.delete(name),
      },
    })
  beforeEach(() => void (kept = new Map()))

  it('takes a photograph, shows it to anyone, and deletes it', async () => {
    expect((await ask('PUT', NAME, { key: 'secret', body: jpeg })).status).toBe(200)
    const shown = await ask('GET', NAME)
    expect([shown.status, shown.headers.get('Content-Type'), shown.headers.get('Access-Control-Allow-Origin')]).toEqual([200, 'image/jpeg', '*'])
    expect(Buffer.from(await shown.arrayBuffer()).equals(jpeg)).toBe(true)
    expect((await ask('GET', NAME, { 'If-None-Match': '"1"' })).status).toBe(304)
    expect((await ask('DELETE', NAME, { key: 'secret' })).status).toBe(200)
    expect((await ask('GET', NAME)).status).toBe(404)
  })
  it('changes nothing without the right key', async () => {
    kept.set(NAME, jpeg)
    for (const key of [undefined, 'wrong', 'secret2']) for (const method of ['PUT', 'DELETE']) expect((await ask(method, NAME, { key, body: method === 'PUT' ? jpeg : undefined })).status).toBe(401)
    expect((await ask('DELETE', NAME, { key: 'undefined' }, '')).status).toBe(401)
    expect(kept.size).toBe(1)
  })
  it('takes only JPEGs of a sensible size, with the name of a photograph', async () => {
    expect((await ask('PUT', NAME, { key: 'secret', body: Buffer.from('<script>') })).status).toBe(415)
    expect((await ask('PUT', NAME, { key: 'secret', body: new Uint8Array(3 * 1024 * 1024 + 1).fill(255) })).status).toBe(413)
    for (const name of ['index.html', 'photos/../x.jpg', 'photos/MLE-0001-1.svg', '']) expect((await ask('PUT', name, { key: 'secret', body: jpeg })).status).toBe(400)
    expect((await ask('POST', NAME, { key: 'secret', body: jpeg })).status).toBe(405)
    expect(kept.size).toBe(0)
  })
})
