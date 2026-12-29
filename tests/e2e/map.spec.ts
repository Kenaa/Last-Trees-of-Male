import { expect, PHOTO, test, useRegister } from './helpers'
import type { Page } from '@playwright/test'

/** Presses the middle of the map as it opens, which is where these tests put a tree. */
async function pressTree(page: Page) {
  const map = page.locator('canvas.maplibregl-canvas')
  await expect(map).toBeVisible()
  const { x, y, width, height } = (await map.boundingBox())!
  // the middle of what is left between the search box and the list
  const at = [x + width / 2, y + 84 + (height - 84 - 96) / 2] as const
  await expect(async () => {
    await page.mouse.click(...at)
    await expect(page.getByRole('heading', { name: 'MLE-0001' })).toBeVisible({ timeout: 1000 })
  }).toPass()
}

test.beforeEach(({ page }) => useRegister(page, 1, { lat: 4.1745, lng: 73.509 }))

test('the back button closes the card of a tree, and stays on the map', async ({ page }) => {
  await page.goto('register')
  await page.getByRole('link', { name: 'Map', exact: true }).click()
  await pressTree(page)
  await expect(page).toHaveURL(/\?tree=MLE-0001$/)
  await page.goBack()
  await expect(page.getByRole('heading', { name: '1 tree' })).toBeVisible()
  await expect(page).toHaveURL(/Male\/$/)
  await page.goForward()
  await expect(page.getByRole('heading', { name: 'MLE-0001' })).toBeVisible()

  // closing it with the button leaves nothing behind for the back button either
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page).toHaveURL(/Male\/$/)
  await page.goBack()
  await expect(page).toHaveURL(/register$/)
})

test('the card is still open after looking at the tree', async ({ page }) => {
  await page.goto('')
  await pressTree(page)
  await page.locator('section a').click()
  await expect(page).toHaveURL(/tree\/MLE-0001$/)
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'MLE-0001' })).toBeVisible()
})

test('a card that a link opened stays closed after the page is loaded again', async ({ page }) => {
  await page.goto('?tree=MLE-0001')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page).not.toHaveURL(/tree=/)
  await page.reload()
  await expect(page.getByRole('heading', { name: '1 tree' })).toBeVisible()
})

test('the map has recorded trees only, and an old link to an OpenStreetMap tree opens the plain map', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await page.goto('?tree=n10651655697')
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible()
  await expect(page.getByRole('heading', { name: '1 tree' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close' })).toHaveCount(0)
  await expect(page.locator('main section')).not.toContainText(/OpenStreetMap|not recorded/i)
  expect(asked.filter((url) => url.includes('mapped-trees'))).toEqual([])
})

test('the map credits OpenStreetMap in one short link, on the satellite pictures too', async ({ page }) => {
  await page.route('https://server.arcgisonline.com/**', (route) => route.fulfill({ path: PHOTO, headers: { 'Access-Control-Allow-Origin': '*' } }))
  await page.goto('')
  const credit = page.getByRole('link', { name: '© OpenStreetMap', exact: true })
  await expect(credit).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright')
  await page.getByRole('button', { name: 'Show satellite pictures' }).click()
  await expect(credit).toBeVisible()
  await expect(page.getByText('Earthstar Geographics')).toBeVisible()
})
