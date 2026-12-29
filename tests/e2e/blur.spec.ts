import type { Page } from '@playwright/test'
import { answer, expect, looksRight, next, PHOTO, test } from './helpers'

const canvas = (page: Page) => page.locator('dialog canvas')
const blurButton = (page: Page) => page.getByRole('button', { name: 'Blur faces in photograph 1' })

async function openBlur(page: Page, address = 'add') {
  await page.goto(address)
  await page.locator('input[type=file][multiple]').setInputFiles(PHOTO)
  await page.locator('li button:has(img)').click()
  await expect(canvas(page)).toHaveAttribute('data-ready', 'true')
}

/** Rubs from side to side across the middle of the photograph. */
async function rub(page: Page) {
  const box = (await canvas(page).boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width * 0.2, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.8, y, { steps: 12 })
  await page.mouse.up()
}

/** How much fine detail there is in the middle of a JPEG and along its top, as the mean step between neighbours. */
const detail = (page: Page, base64: string) =>
  page.evaluate(async (base64) => {
    const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }))
    const canvas = new OffscreenCanvas(picture.width, picture.height)
    const g = canvas.getContext('2d')!
    g.drawImage(picture, 0, 0)
    const at = (top: number) => {
      const [w, h] = [Math.round(picture.width * 0.5), Math.round(picture.height * 0.04)]
      const { data } = g.getImageData(Math.round(picture.width * 0.25), Math.round(picture.height * top), w, h)
      let sum = 0
      for (let i = 4; i < data.length; i += 4) if ((i / 4) % w) sum += Math.abs(data[i + 1]! - data[i - 3]!)
      return sum / (data.length / 4)
    }
    return { middle: at(0.48), top: at(0.05) }
  }, base64)

/** The unfinished record as this device keeps it. */
const kept = (page: Page) =>
  page.evaluate(async () => {
    const [{ name }] = (await indexedDB.databases()) as [{ name: string }]
    const db = await new Promise<IDBDatabase>((done) => (indexedDB.open(name).onsuccess = (e) => done((e.target as IDBOpenDBRequest).result)))
    const all = await new Promise<any[]>((done) => (db.transaction('draft').objectStore('draft').getAll().onsuccess = (e) => done((e.target as IDBRequest).result)))
    db.close()
    const photo = all.find((d) => d.photos?.length).photos[0]
    return btoa(Array.from(new Uint8Array(photo.full), (b) => String.fromCharCode(b)).join(''))
  })

test('a blurred face is gone from what is kept and from what is sent', async ({ page }) => {
  const sent = await answer(page, { ok: true })
  await page.goto('add?lat=4.17&lng=73.5')
  await page.getByLabel('A tree that is still standing').check()
  await page.getByLabel('Choose a photo').setInputFiles(PHOTO)
  await expect(blurButton(page)).toBeVisible()
  await page.waitForTimeout(600)
  const before = await detail(page, await kept(page))
  await blurButton(page).click()
  await expect(canvas(page)).toHaveAttribute('data-ready', 'true')
  await rub(page)
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(blurButton(page)).toBeFocused()
  await page.waitForTimeout(600)
  const now = await detail(page, await kept(page))
  expect(now.middle).toBeLessThan(before.middle / 4)
  expect(now.top).toBeGreaterThan(before.top * 0.8)

  for (let i = 0; i < 3; i++) await next(page)
  await expect(page.getByText('No one can be identified in my photographs. I have blurred any faces.')).toBeVisible()
  await page.locator('#people').check()
  await page.locator('#consent').check()
  await next(page)
  await expect(page.getByRole('heading', { name: /Thank you/ })).toBeVisible()
  for (const size of ['full', 'thumb']) {
    const { middle, top } = await detail(page, sent[0].photos[0][size])
    expect(middle, size).toBeLessThan(top / 3)
  }
})

test('undo takes back one rub, and closing leaves the photograph as it was', async ({ page }) => {
  await openBlur(page)
  const remember = (name: string) => canvas(page).evaluate((c: HTMLCanvasElement, name) => void ((window as any)[name] = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data), name)
  /**
   * Where the photograph differs from an earlier look at it, by more than a rounding. The soft rim of the dab in the middle
   * is counted apart, because a browser may smooth it differently when it draws the dab again.
   */
  const from = (name: string) =>
    canvas(page).evaluate((c: HTMLCanvasElement, name) => {
      const then: Uint8ClampedArray = (window as any)[name]
      const now = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      const radius = (22 * c.width) / c.clientWidth
      const found = { rim: 0, elsewhere: 0, most: 0, where: '' }
      for (let i = 0; i < now.length; i++) {
        const step = Math.abs(now[i]! - then[i]!)
        if (step <= 2) continue
        const [x, y] = [(i >> 2) % c.width, Math.floor((i >> 2) / c.width)]
        if (Math.abs(Math.hypot(x + 0.5 - c.width / 2, y + 0.5 - c.height / 2) - radius) <= 3) found.rim++
        else {
          found.elsewhere++
          found.where ||= `${x},${y}`
        }
        found.most = Math.max(found.most, step)
      }
      return found
    }, name)
  await remember('clean')
  const undo = page.getByRole('button', { name: 'Undo' })
  await expect(undo).toHaveAttribute('aria-disabled', 'true')
  // a tap leaves a mark too
  await canvas(page).tap()
  expect((await from('clean')).elsewhere).toBeGreaterThan(1000)
  await remember('once')
  await rub(page)
  expect((await from('once')).elsewhere).toBeGreaterThan(1000)
  await undo.click()
  expect(await from('once')).toMatchObject({ elsewhere: 0 })
  await undo.click()
  expect(await from('clean')).toMatchObject({ rim: 0, elsewhere: 0 })

  const src = await page.locator('li img').getAttribute('src')
  await rub(page)
  await page.getByRole('button', { name: 'Close without blurring' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('li img')).toHaveAttribute('src', src!)
})

test('stays open until the blurred photograph is saved', async ({ page }) => {
  await openBlur(page)
  const src = await page.locator('li img').getAttribute('src')
  await rub(page)
  // the last button is Done, and the first is Close. A browser may also close it by itself.
  await page.evaluate(() => {
    const dialog = document.querySelector('dialog')!
    const buttons = [...dialog.querySelectorAll('button')]
    buttons.at(-1)!.click()
    buttons[0]!.click()
    dialog.close()
  })
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('li img')).not.toHaveAttribute('src', src!)
})

test('blurs with a keyboard', async ({ page }) => {
  await openBlur(page)
  const look = () => canvas(page).evaluate((c: HTMLCanvasElement) => c.toDataURL())
  const clean = await look()
  await canvas(page).focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowUp')
  expect(await look()).toBe(clean)
  await page.keyboard.press('Space')
  expect(await look()).not.toBe(clean)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
})

test('asks again when a photograph is added after the tick, and leads back to the photographs', async ({ page }) => {
  await page.goto('add?lat=4.17&lng=73.5')
  await page.getByLabel('A tree that is still standing').check()
  await page.getByLabel('Choose a photo').setInputFiles(PHOTO)
  await expect(blurButton(page)).toBeVisible()
  for (let i = 0; i < 3; i++) await next(page)
  await page.locator('#people').check()
  await page.getByRole('button', { name: 'Check or blur my photographs' }).click()
  await expect(page.getByText('Step 1 of 4')).toBeVisible()
  await page.getByLabel('Choose a photo').setInputFiles(PHOTO)
  await expect(page.getByRole('button', { name: 'Blur faces in photograph 2' })).toBeVisible()
  for (let i = 0; i < 3; i++) await next(page)
  await expect(page.locator('#people')).not.toBeChecked()
})

for (const look of ['light', 'dark'])
  test(`the blur screen looks right in ${look}`, { tag: '@both' }, async ({ page }, info) => {
    await page.addInitScript((look) => localStorage.setItem('look', look), look)
    const address = info.project.name === 'dhivehi' ? 'dv/add' : 'add'
    for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(size)
      await openBlur(page, address)
      await rub(page)
      await looksRight(page)
      const seen = (await canvas(page).boundingBox())!
      const foot = (await page.locator('dialog .btn-main').boundingBox())!
      expect(seen.height).toBeGreaterThan(120)
      expect(seen.y + seen.height).toBeLessThanOrEqual(foot.y)
      expect(foot.y + foot.height).toBeLessThanOrEqual(size.height)
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${look}-${size.width}.png` })
      await page.locator('dialog .btn-main').click()
      await expect(page.locator('dialog')).toHaveCount(0)
      await looksRight(page)
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${look}-${size.width}-form.png`, fullPage: true })
      // so that the next size starts with an empty form
      await page.waitForTimeout(600)
      await page.locator('li button').last().click()
      await page.waitForTimeout(600)
    }
  })
