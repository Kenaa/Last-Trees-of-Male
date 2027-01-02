import type { Page } from '@playwright/test'
import { expect, looksRight, test } from './helpers'

const DHARAVANDHOO = 'https://dharavandhoo.github.io/trees/'
/** As it will be once another island has joined. */
async function withDharavandhoo(page: Page, answers = true) {
  await page.route('**/data/islands.json', async (route) => {
    const list = await (await route.fetch()).json()
    list.islands.push({ at: 'B/Dharavandhoo', codes: ['DHV'], address: DHARAVANDHOO })
    await route.fulfill({ json: list })
  })
  await page.route(`${DHARAVANDHOO}**`, (route) => (answers ? route.fulfill({ json: { trees: [{}, {}, {}] }, headers: { 'Access-Control-Allow-Origin': '*' } }) : route.abort()))
}

test('goes from the country to an atoll to an island that has joined, and back', async ({ page }) => {
  await withDharavandhoo(page)
  await page.goto('about')
  await page.getByRole('link', { name: 'Map of the islands' }).click()
  await expect(page.getByText('You are here. 2 islands have a register.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Kaafu You are here' })).toBeVisible()
  await page.getByRole('button', { name: 'Maalhos’madulu Raa Baa Has a register' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Maalhos’madulu' })).toBeFocused()
  await expect(page.getByRole('button', { name: 'Baa, south' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('listitem')).toHaveCount(13)
  await expect(page.getByRole('listitem').first()).toContainText('Dharavandhoo')
  await page.getByRole('group').getByRole('button', { name: 'Dharavandhoo, Has a register' }).click()
  await expect(page.getByRole('heading', { name: 'Last Trees of Dharavandhoo' })).toBeVisible()
  await expect(page.getByText('3 trees recorded.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open Dharavandhoo' })).toHaveAttribute('href', DHARAVANDHOO)
  await page.goBack()
  await expect(page.getByRole('listitem')).toHaveCount(13)
  await page.getByRole('listitem').first().getByRole('button').click()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(13)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByText('You are here. 2 islands')).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/about$/)
})

test('goes between the north and the south half of an atoll', async ({ page }) => {
  await page.goto('atolls')
  await page.getByRole('button', { name: 'Huvadhu Gaafu Alifu Gaafu Dhaalu' }).click()
  await expect(page.getByRole('button', { name: 'Gaafu Alifu, north' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Gaafu Dhaalu, south' }).click()
  await expect(page).toHaveURL(/atoll=GDh/)
  await expect(page.getByRole('listitem').filter({ hasText: 'Thinadhoo' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('searchbox')).toBeVisible()
})

test('keeps everything in its place while the map loads', async ({ page }) => {
  let go = () => {}
  const wait = new Promise<void>((done) => (go = done))
  await page.route('**/map/atolls.json', async (route) => (await wait, route.continue()))
  for (const path of ['atolls', 'atolls?atoll=B']) {
    await page.goto(path)
    const sea = page.locator('.bg-sea')
    await expect(sea.getByRole('status')).toBeVisible()
    const before = await sea.boundingBox()
    go()
    await expect(page.getByRole('group').getByRole('button').first()).toBeVisible()
    const after = (await sea.boundingBox())!
    expect([after.x, after.y, after.width]).toEqual([before!.x, before!.y, before!.width])
    await page.unroute('**/map/atolls.json')
    await page.route('**/map/atolls.json', async (route) => (await new Promise((done) => setTimeout(done, 900)), route.continue()))
  }
})

test('still opens an island whose register can not be read', async ({ page }) => {
  await withDharavandhoo(page, false)
  await page.goto('atolls?atoll=B&island=Dharavandhoo')
  await expect(page.getByRole('link', { name: 'Open Dharavandhoo' })).toBeVisible()
  await expect(page.getByText('recorded')).toHaveCount(0)
})

test('finds an island that has no register, and starts one for it', async ({ page }) => {
  await page.goto('atolls')
  await expect(page.getByText('It is the first island with a register.')).toBeVisible()
  await page.getByRole('searchbox').fill('thina')
  await expect(page.getByRole('listitem')).toHaveCount(2)
  await page.getByRole('listitem').filter({ hasText: 'Gaafu Dhaalu' }).getByRole('button').click()
  await page.getByRole('link', { name: 'Start a register' }).click()
  await expect(page).toHaveURL(/islands\?island=/)
  await expect(page.getByLabel('Your island and atoll')).toHaveValue('Thinadhoo, Gaafu Dhaalu')
})

test('the island you are in leads to its own trees', async ({ page }) => {
  await page.goto('atolls?atoll=K&island=Male’ City')
  await page.getByRole('link', { name: 'See the trees' }).click()
  await expect(page).toHaveURL(/Last-Trees-of-Male\/$/)
})

for (const colorScheme of ['light', 'dark'] as const)
  test.describe(colorScheme, () => {
    test.use({ colorScheme })
    test('every atoll shows all its islands inside the map', async ({ page }) => {
      test.setTimeout(60_000)
      await withDharavandhoo(page)
      await page.goto('atolls')
      await looksRight(page)
      const names = await page.getByRole('group').getByRole('button').allTextContents()
      expect(names).toHaveLength(14)
      const atolls: { code: string; islands: unknown[] }[] = await page.evaluate(async () => (await fetch('map/atolls.json')).json())
      for (const { code, islands } of atolls) {
        await page.goto(`atolls?atoll=${code}`)
        const pins = page.getByRole('group').getByRole('button')
        await expect(pins).toHaveCount(islands.length)
        const map = (await page.getByRole('group').boundingBox())!
        for (const pin of await pins.evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map((r) => [r.x + 22, r.y + 22]))) {
          expect(pin[0]).toBeGreaterThan(map.x)
          expect(pin[0]).toBeLessThan(map.x + map.width)
          expect(pin[1]).toBeGreaterThan(map.y)
          expect(pin[1]).toBeLessThan(map.y + map.height)
        }
      }
      await looksRight(page)
    })
  })

test('a register with no trees yet says so', async ({ page }) => {
  await page.route('**/data/trees.json', (route) => route.fulfill({ json: { version: 1, updated: '', trees: [] } }))
  for (const path of ['', 'register']) {
    await page.goto(path)
    await expect(page.getByText('No trees recorded yet.')).toBeVisible()
  }
})
