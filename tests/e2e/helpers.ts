import AxeBuilder from '@axe-core/playwright'
import { test as base, expect, type Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'

export const SCRIPT = 'https://script.google.com/macros/s/test/exec'
export const PHOTO = fileURLToPath(new URL('../../public/photos/MLE-0001-1.jpg', import.meta.url))

/** Every test fails if the page logs an error, whatever else it checks. */
export const test = base.extend<{ quiet: void }>({
  quiet: [
    async ({ context }, use) => {
      const errors: string[] = []
      context.on('weberror', (e) => errors.push(e.error().message))
      context.on('console', (m) => {
        if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|ERR_FAILED/.test(m.text())) errors.push(m.text())
      })
      await use()
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

/** Stands in for the Google script and remembers what it was sent. */
export async function answer(page: Page, ...answers: object[]) {
  const sent: any[] = []
  await page.context().route(SCRIPT, async (route) => {
    sent.push(JSON.parse(route.request().postData()!))
    await route.fulfill({ json: answers[Math.min(sent.length, answers.length) - 1], headers: { 'Access-Control-Allow-Origin': '*' } })
  })
  return sent
}

export const next = (page: Page) => page.locator('button[type=submit]').click()

/** Picks from an open list. On a phone the list waits half a second for the keyboard before it shows itself. */
export async function choose(page: Page, name: string | RegExp) {
  await expect(page.locator('[data-trigger]').last()).toHaveCSS('opacity', '1')
  await page.getByRole('option', { name }).first().click()
}

const SPECIES = ['pterocarpus-indicus', 'ficus-benghalensis', 'terminalia-catappa', null]
const STATUSES = ['standing', 'standing', 'lost', 'cutback']

/** A register with this many made-up trees. */
export const register = (count: number, from: object = {}) => ({
  version: 1,
  updated: '2026-12-01',
  trees: Array.from({ length: count }, (_, i) => ({
    id: `MLE-${String(i + 1).padStart(4, '0')}`, status: STATUSES[i % 4], verified: false, species: SPECIES[i % 4], place: { en: `Test Magu ${i + 1}` }, ward: 'henveiru',
    lat: 4.17 + ((i * 37) % 100) / 10000, lng: 73.5 + ((i * 53) % 170) / 10000, photos: [], history: [{ status: 'standing', date: '2020' }], recorded: `2026-01-${String(1 + (i % 28)).padStart(2, '0')}`, ...from,
  })),
})
export const useRegister = (page: Page, count: number, from?: object) => page.route('**/data/trees.json', (route) => route.fulfill({ json: register(count, from) }))

/** Nothing wider than the screen, no small or grey words, only Faruma for Thaana, and nothing that axe finds. */
export async function looksRight(page: Page) {
  const found = await page.evaluate(() => {
    const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth
    const fonts = new Set<string>()
    const faint = new Set<string>()
    const small = new Set<string>()
    const dark = document.documentElement.dataset.theme === 'dark'
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent!.trim()
      const parent = walker.currentNode.parentElement!
      if (!text || !parent.checkVisibility() || parent.closest('.sr-only, noscript, script')) continue
      const style = getComputedStyle(parent)
      if (/[\u0780-\u07bf]/.test(text) && !/Faruma/.test(style.fontFamily)) fonts.add(text)
      if (parseFloat(style.fontSize) < 13 && !/OpenStreetMap|Earthstar/.test(text)) small.add(text)
      if (!dark) continue
      // in the dark everything is white, except the words on a white button
      let box: Element | null = parent
      while (box && getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)') box = box.parentElement
      const onWhite = box && getComputedStyle(box).backgroundColor === 'rgb(255, 255, 255)'
      if (!onWhite && style.color !== 'rgb(255, 255, 255)') faint.add(`${style.color} ${text}`)
    }
    for (const field of document.querySelectorAll('input[placeholder]')) {
      const { color, opacity } = getComputedStyle(field, '::placeholder')
      // on the map the app's name stands in the box until somebody searches
      if (field.closest('[role=search]')?.querySelector('h1') && color === 'rgba(0, 0, 0, 0)') continue
      if (dark && (color !== 'rgb(255, 255, 255)' || opacity !== '1')) faint.add(`${color} placeholder`)
    }
    return { wide, fonts: [...fonts], faint: [...faint], small: [...small] }
  })
  expect(found).toEqual({ wide: 0, fonts: [], faint: [], small: [] })

  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
}
