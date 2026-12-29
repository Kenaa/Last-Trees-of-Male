import { AGENTS } from '../agents'
import { expect, looksRight, test } from './helpers'

for (const { name, ua, touch, title, step } of AGENTS)
  test(`shows how to install it in ${name}`, async ({ browser, baseURL }) => {
    const phone = /iPhone|Mobile/.test(ua)
    const context = await browser.newContext({ baseURL, userAgent: ua, serviceWorkers: 'block', viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: false, hasTouch: touch > 0 })
    await context.addInitScript((points) => {
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => points })
      // the browser under test may make its own offer, which would take the place of the steps
      addEventListener('beforeinstallprompt', (event) => event.stopImmediatePropagation(), true)
    }, touch)
    const page = await context.newPage()
    await page.goto('about')
    await expect(page.getByRole('heading', { level: 3 })).toHaveText(`On this ${title}`)
    await expect(page.locator('main ol')).toContainText(step)
    await expect(page.getByRole('button', { name: 'Install the app' })).toHaveCount(0)
    await context.close()
  })

for (const colorScheme of ['light', 'dark'] as const)
  test(`swaps the steps for a button when the browser offers one, in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto('about')
    await page.evaluate(() => dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => {} })))
    const button = page.getByRole('button', { name: 'Install the app' })
    await expect(button).toBeVisible()
    await expect(page.locator('main ol')).toHaveCount(0)
    await looksRight(page)
    // somebody who says no can still do it by hand
    await button.click()
    await expect(page.locator('main ol')).toBeVisible()
    await page.evaluate(() => dispatchEvent(new Event('appinstalled')))
    await expect(page.getByText('The app is installed.')).toBeVisible()
    await expect(page.locator('main ol')).toHaveCount(0)
  })
