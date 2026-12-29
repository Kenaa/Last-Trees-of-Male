import type { Page } from '@playwright/test'
import { expect, looksRight, test } from './helpers'

const EYDHAFUSHI = 'https://eydhafushi.github.io/trees/'
/** As it will be once another island has joined. */
async function withEydhafushi(page: Page, answers = true) {
  await page.route('**/data/islands.json', async (route) => {
    const list = await (await route.fetch()).json()
    list.islands.push({ at: 'B/Eydhafushi', codes: ['EYD'], address: EYDHAFUSHI })
    await route.fulfill({ json: list })
  })
  await page.route(`${EYDHAFUSHI}**`, (route) => (answers ? route.fulfill({ json: { trees: [{}, {}, {}] }, headers: { 'Access-Control-Allow-Origin': '*' } }) : route.abort()))
}

test('goes from the country to an atoll to an island that has joined, and back', async ({ page }) => {
  await withEydhafushi(page)
  await page.goto('about')
  await page.getByRole('link', { name: 'Map of the islands' }).click()
  await expect(page.getByText('You are here. 2 islands have a register.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Kaafu You are here' })).toBeVisible()
  await page.getByRole('button', { name: 'Baa Has a register' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Baa' })).toBeFocused()
  await expect(page.getByRole('listitem')).toHaveCount(13)
  await expect(page.getByRole('listitem').first()).toContainText('Eydhafushi')
  await page.getByRole('group').getByRole('button', { name: 'Eydhafushi, Has a register' }).click()
  await expect(page.getByRole('heading', { name: 'Last Trees of Eydhafushi' })).toBeVisible()
  await expect(page.getByText('3 trees recorded.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open Eydhafushi' })).toHaveAttribute('href', EYDHAFUSHI)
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

test('still opens an island whose register can not be read', async ({ page }) => {
  await withEydhafushi(page, false)
  await page.goto('atolls?atoll=B&island=Eydhafushi')
  await expect(page.getByRole('link', { name: 'Open Eydhafushi' })).toBeVisible()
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
      await withEydhafushi(page)
      await page.goto('atolls')
      await looksRight(page)
      const names = await page.getByRole('group').getByRole('button').allTextContents()
      expect(names).toHaveLength(20)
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
