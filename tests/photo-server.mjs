/** Runs the real photo worker for the browser tests, with the photographs in tests/photos instead of R2. */
import { readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import worker from '../photos-worker/worker.js'

const folder = new URL('./photos/', import.meta.url)
const kept = new Map(readdirSync(folder).map((name) => [`photos/${name}`, readFileSync(new URL(name, folder))]))
const PHOTOS = { get: async (name) => (kept.has(name) ? { body: kept.get(name), httpEtag: `"${name}"` } : null) }

createServer(async (request, response) => {
  const answer = await worker.fetch(new Request(`http://localhost${request.url}`, { method: request.method }), { PHOTOS })
  response.writeHead(answer.status, Object.fromEntries(answer.headers))
  response.end(Buffer.from(await answer.arrayBuffer()))
}).listen(Number(process.argv[2]))
