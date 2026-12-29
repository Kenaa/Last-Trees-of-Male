/**
 * Writes one HTML file for each address, after the build. GitHub Pages then answers every link with a real
 * page, and link previews and search engines see the right title and language. The app takes over from there.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const island = JSON.parse(await readFile(new URL('../island.json', import.meta.url), 'utf8'))
const root = fileURLToPath(new URL('..', import.meta.url))
const dist = path.join(root, process.env.OUT_DIR ?? 'dist')
const site = (process.env.SITE_URL ?? new URL(island.address).origin).replace(/\/$/, '')

const vite = await createServer({ root, mode: 'production', server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const { en } = await vite.ssrLoadModule('/src/i18n/en.ts')
const { dv } = await vite.ssrLoadModule('/src/i18n/dv.ts')
const { namesOf } = await vite.ssrLoadModule('/src/lib/register.ts')
const { DHIVEHI, DONATE, photoAt } = await vite.ssrLoadModule('/src/config.ts')
const base = vite.config.base
await vite.close()

const words = { en, dv }
const template = await readFile(path.join(dist, 'index.html'), 'utf8')
const { trees } = JSON.parse(await readFile(path.join(dist, 'data/trees.json'), 'utf8'))

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const url = (lang, page) => site + base + [lang === 'dv' && 'dv', page].filter(Boolean).join('/')

function fill(lang, page, title, description, image, listed = true) {
  const t = words[lang]
  const full = title ? `${title} | ${t.app}` : t.app
  const picture = image ? photoAt(image) : `${site}${base}icons/icon-512.png`
  const head = [
    listed && `<link rel="canonical" href="${url(lang, page)}" />`,
    listed && DHIVEHI && `<link rel="alternate" hreflang="en" href="${url('en', page)}" />`,
    listed && DHIVEHI && `<link rel="alternate" hreflang="dv" href="${url('dv', page)}" />`,
    listed && DHIVEHI && `<link rel="alternate" hreflang="x-default" href="${url('en', page)}" />`,
    image && `<link rel="preload" as="image" href="${escape(photoAt(image))}" fetchpriority="high" />`,
    !listed && `<meta name="robots" content="noindex" />`,
    `<meta property="og:title" content="${escape(full)}" />`,
    `<meta property="og:description" content="${escape(description)}" />`,
    `<meta property="og:image" content="${escape(picture)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
  ].filter(Boolean)
  return template
    .replace('<html lang="en" dir="ltr">', `<html lang="${lang}" dir="${lang === 'dv' ? 'rtl' : 'ltr'}">`)
    .replace(/<title>.*?<\/title>/, () => `<title>${escape(full)}</title>`)
    .replace(/<meta name="description" content=".*?" \/>/, () => `<meta name="description" content="${escape(description)}" />\n    ${head.join('\n    ')}`)
}

async function write(file, html) {
  const target = path.join(dist, file)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, html)
}

const listed = []
for (const lang of DHIVEHI ? ['en', 'dv'] : ['en']) {
  const t = words[lang]
  const folder = lang === 'dv' ? 'dv/' : ''
  const pages = [
    ['register', t['nav.register'], t.tagline],
    ['lost', t['lost.title'], t.tagline],
    ['add', t['nav.add'], t['add.offline']],
    ['about', t['about.title'], t['about.lede']],
    ['atolls', t['atolls.title'], t['atolls.lede']],
    ['islands', t['island.title'], t['island.lede']],
    ['contact', t['contact.title'], t['contact.lede']],
    ...(DONATE ? [['donate', t['donate.title'], t['donate.lede']]] : []),
    ['moderators', t['volunteer.title'], t['volunteer.lede']],
    ...trees.map((tree) => [
      `tree/${tree.id}`,
      `${namesOf(tree, lang)[0]?.text ?? t['tree.unidentified']}, ${tree.id}`,
      [tree.place[lang] || tree.place.en || tree.place.dv, t[`status.${tree.status}`]].filter(Boolean).join(lang === 'dv' ? '، ' : '. '),
      tree.photos[0]?.src,
    ]),
  ]
  for (const [page, title, description, image] of pages) {
    const html = fill(lang, page, title, description, image)
    await write(`${folder}${page}.html`, html)
    // links to the Dhivehi pages still open, and the app shows them in English
    if (!DHIVEHI) await write(`dv/${page}.html`, html)
    listed.push(url(lang, page))
  }
  listed.push(url(lang, ''))
  for (const page of ['sent', 'waiting', 'review', 'review/in']) await write(`${folder}${page}.html`, fill(lang, page, '', t.tagline, null, false))
}
await write('index.html', fill('en', '', '', en.tagline))
// with and without the last slash
for (const file of ['dv.html', 'dv/index.html']) await write(file, DHIVEHI ? fill('dv', '', '', dv.tagline) : fill('en', '', '', en.tagline))
await write('404.html', fill('en', '', en['page.missing'], en.tagline, null, false))

// the old site's two other addresses
const moved = (to) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><title>${en.app}</title><meta http-equiv="refresh" content="0; url=${base}${to}"><a href="${base}${to}">${en.app}</a></html>\n`
await write('submit.html', moved('add'))

await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((u) => `<url><loc>${escape(u)}</loc></url>`).join('\n')}\n</urlset>\n`)
await write('.nojekyll', '')
console.log(`${listed.length} addresses written`)
