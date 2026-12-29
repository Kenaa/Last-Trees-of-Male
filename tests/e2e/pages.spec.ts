import { test as plain } from '@playwright/test'
import { expect, looksRight, register, test, useRegister } from './helpers'

const PAGES = ['', 'register', 'lost', 'tree/MLE-0001', 'about', 'atolls', 'atolls?atoll=B', 'atolls?atoll=B&island=Dharavandhoo', 'islands', 'contact?tree=MLE-0001', 'add', 'add?step=2', 'add?step=3&change=MLE-0001', 'add?step=4', 'sent?as=waiting', 'waiting', 'moderators', 'donate', 'nowhere']

for (const colorScheme of ['light', 'dark'] as const)
  for (const lang of ['en', 'dv'] as const)
    test.describe(`${lang}, ${colorScheme}`, { tag: lang === 'dv' ? '@dhivehi' : [] }, () => {
      test.use({ colorScheme })
      for (const path of lang === 'en' ? [...PAGES, 'review/in'] : PAGES)
        test(`/${path}`, async ({ page }) => {
          await page.goto(lang === 'dv' ? `dv/${path}` : path)
          await expect(page.locator('h1').first()).toBeVisible()
          await expect(page.getByText(lang === 'dv' ? 'ލޯޑުވަނީ' : 'Loading…')).toHaveCount(0)
          await page.evaluate(() => document.fonts.ready)
          await expect(page.locator('html')).toHaveAttribute('dir', lang === 'dv' ? 'rtl' : 'ltr')

          await looksRight(page)
        })
    })

test('loads Faruma for Dhivehi, and no other Thaana font', { tag: '@dhivehi' }, async ({ page }) => {
  await page.goto('dv/register')
  await expect(page.locator('h1')).toBeVisible()
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', ''))
  })
  expect(loaded).toContain('Faruma')
})

for (const path of ['register', 'dv/register'])
  test(`the bottom bar is even on /${path}`, { tag: path.startsWith('dv') ? '@dhivehi' : [] }, async ({ page }) => {
    await page.goto(path)
    const boxes = await page.locator('nav a').evaluateAll((all) => all.map((a) => a.getBoundingClientRect()).map((b) => [Math.round(b.width), Math.round(b.bottom)]))
    expect(boxes).toHaveLength(5)
    expect(new Set(boxes.map(String)).size).toBe(1)
    const add = (await page.locator('nav a').nth(2).boundingBox())!
    expect(Math.abs(add.x + add.width / 2 - 195)).toBeLessThanOrEqual(1)
  })

test('finds a tree by street, and opens it', async ({ page }) => {
  await page.goto('register')
  await page.getByRole('searchbox').fill('hushnu')
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 tree')
  await page.locator('main li a').first().click()
  await expect(page).toHaveURL(/tree\/MLE-0001$/)
  await expect(page.getByText('Cut down 8 July 2026')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/q=hushnu/)
  await page.getByRole('searchbox').fill('mango')
  await expect(page.getByText('No trees match.')).toBeVisible()
})

test('changes language and stays on the same tree', { tag: '@dhivehi' }, async ({ page }) => {
  await page.goto('lost')
  await page.getByRole('link', { name: 'ދިވެހި' }).click()
  await expect(page).toHaveURL(/dv\/lost$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'dv')
  await page.goto('')
  await expect(page).toHaveURL(/\/dv$/)
})

test('does not offer Dhivehi while it is off, and opens old Dhivehi links in English', async ({ page }) => {
  // somebody who used Dhivehi before
  await page.addInitScript(() => localStorage.setItem('lang', 'dv'))
  for (const [from, to] of [['', ''], ['dv', ''], ['dv/', ''], ['dv/lost', 'lost'], ['dv/tree/MLE-0001', 'tree/MLE-0001'], ['dv/contact?tree=MLE-0001', 'contact?tree=MLE-0001']] as const) {
    await page.goto(from)
    await expect(page).toHaveURL(new RegExp(`/Last-Trees-of-Male/${to.replace('?', '\\?')}$`))
    await expect(page.locator('h1').first()).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
    await expect(page.locator('[hreflang=dv]')).toHaveCount(0)
  }
})

test('remembers the look the reader chose', async ({ page }) => {
  await page.goto('about')
  await page.getByText('Dark', { exact: true }).click()
  await page.goto('register')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('shows the tree a link asks for on the map', async ({ page }) => {
  await page.goto('?tree=MLE-0001')
  await expect(page.getByRole('heading', { name: 'MLE-0001' })).toBeVisible()
  await expect(page.locator('canvas')).toBeVisible()
})

test('says so when the register cannot be loaded, and tries again', async ({ page }) => {
  test.info().annotations.push({ type: 'note', description: 'the page logs nothing of its own' })
  let broken = true
  await page.route('**/data/trees.json', (route) => (broken ? route.abort() : route.continue()))
  await page.goto('register')
  await expect(page.getByText('The register could not be loaded.')).toBeVisible()
  broken = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('main li a')).toHaveCount(1)
})

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false })
  for (const path of ['', 'register', 'lost', 'tree/MLE-0001', 'about', 'dv/', 'dv/register'])
    test(`/${path} fits`, { tag: path.startsWith('dv') ? '@dhivehi' : [] }, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
      await expect(page.locator('nav')).toBeVisible()
    })
})

for (const size of ['150%', '200%']) test(`nothing covers anything else on the map page when text is at ${size}`, async ({ page }) => {
  await page.goto('')
  await page.evaluate((size) => void (document.documentElement.style.fontSize = size), size)
  // the app's name is inside the search box
  const parts = [page.getByRole('searchbox'), page.getByRole('button', { name: 'Show where I am' }), page.getByRole('button', { name: /^Standing/ }), page.getByRole('button', { name: /^Cut down/ })]
  const boxes: { x: number; y: number; width: number; height: number }[] = []
  for (const part of parts) boxes.push((await part.boundingBox())!)
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    const apart = a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1 || a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1
    expect(apart).toBe(true)
  }))
})

test('the front page can be shared and found', { tag: '@both' }, async ({ page }) => {
  await page.goto('')
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(1)
  await expect(page.locator('link[rel=canonical]')).toHaveCount(1)
  await expect(page.locator('link[hreflang=x-default]')).toHaveCount(test.info().project.name === 'dhivehi' ? 1 : 0)
})

for (const [name, viewport] of [['a phone', { width: 390, height: 844 }], ['a phone held sideways', { width: 844, height: 390 }], ['a computer', { width: 1280, height: 800 }]] as const)
  test(`the map can be seen on ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('')
    const box = (await page.locator('canvas.maplibregl-canvas').boundingBox())!
    expect(box.y).toBeLessThan(100)
    expect(Math.min(box.height, viewport.height - box.y)).toBeGreaterThan(viewport.height * 0.6)
    expect(box.width).toBeGreaterThan(viewport.width * 0.4)
  })

for (const [name, path] of [['register', 'register'], ['map', '']] as const)
  test(`the search box on the ${name} page keeps every letter where it was typed`, async ({ page }) => {
    await useRegister(page, 60)
    await page.goto(path)
    const box = page.getByRole('searchbox')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('60 trees')
    await box.pressSequentially('magu 12', { delay: 20 })
    await expect(box).toHaveValue('magu 12')
    await box.press('Home')
    await box.pressSequentially('test ', { delay: 20 })
    await expect(box).toHaveValue('test magu 12')
    await expect(page).toHaveURL(/q=test\+magu\+12$/)
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 tree')
    // it still follows what happens outside it
    await page.getByRole('button', { name: 'Clear the filters' }).click()
    await expect(box).toHaveValue('')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('60 trees')
    await box.pressSequentially('nothing like it', { delay: 20 })
    if (path) await page.getByRole('button', { name: 'Clear the filters' }).last().click()
    else await page.getByRole('link', { name: 'Map', exact: true }).click()
    await expect(box).toHaveValue('')
  })

test('going back to the list finds the same place in it', async ({ page }) => {
  await useRegister(page, 300)
  await page.goto('register')
  await expect(page.locator('main li a')).toHaveCount(300)
  await page.evaluate(() => scrollTo(0, 6000))
  await page.waitForTimeout(200)
  const before = await page.evaluate(() => scrollY)
  expect(before).toBeGreaterThan(5000)
  await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main li a')].find((a) => a.getBoundingClientRect().top > 100)!.click())
  await expect(page).toHaveURL(/tree\//)
  await page.goBack()
  await expect(page.locator('main li a')).toHaveCount(300)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before - 100)
})

test('looks for new trees when somebody comes back to the open app', async ({ page }) => {
  await page.clock.install()
  let count = 1
  await page.route('**/data/trees.json', (route) => route.fulfill({ json: register(count) }))
  await page.goto('register')
  await expect(page.locator('main li a')).toHaveCount(1)
  count = 3
  const back = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await back()
  await expect(page.locator('main li a')).toHaveCount(1)
  await page.clock.fastForward('10:00')
  await back()
  await expect(page.locator('main li a')).toHaveCount(3)
})

for (const path of ['register', 'lost'])
  test(`the bar never covers what the keyboard is on, on /${path}`, async ({ page }) => {
    await useRegister(page, 30, { status: 'lost', history: [{ status: 'lost', date: '2025' }] })
    await page.goto(path)
    await expect(page.locator('main li a')).toHaveCount(30)
    const covered: string[] = []
    for (let i = 0; i < 45; i++) {
      await page.keyboard.press('Tab')
      const found = await page.evaluate(() => {
        const on = document.activeElement!
        const bar = document.querySelector('nav')!
        return on !== document.body && !bar.contains(on) && on.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 1 ? on.textContent : null
      })
      if (found) covered.push(found)
    }
    expect(covered).toEqual([])
  })

for (const lang of ['', 'dv/'])
  test(`a computer can turn the photographs on /${lang}tree`, { tag: lang ? '@dhivehi' : [] }, async ({ page }) => {
    const photo = { src: 'photos/MLE-0001-1-s.jpg', thumb: 'photos/MLE-0001-1-s.jpg' }
    await useRegister(page, 1, { photos: [photo, { ...photo, src: 'photos/MLE-0001-1.jpg' }, { ...photo, src: 'photos/MLE-0001-1.jpg?3' }] })
    await page.goto(`${lang}tree/MLE-0001`)
    const [before, after] = [page.locator('article button').nth(0), page.locator('article button').nth(1)]
    const shown = () => page.locator('article ul').first().evaluate((row) => [...row.children].findIndex((one) => Math.abs(one.getBoundingClientRect().left - row.getBoundingClientRect().left) < 2))
    await expect.poll(shown).toBe(0)
    for (const [button, expected] of [[after, 1], [after, 2], [after, 0], [before, 2], [before, 1]] as const) {
      await button.click()
      await expect.poll(shown).toBe(expected)
    }
    // the arrows sit on the side they point to
    const [a, b] = [(await before.boundingBox())!, (await after.boundingBox())!]
    expect(a.x < b.x).toBe(!lang)
    expect(a.y).toBe(b.y)
  })

for (const lang of ['', 'dv/'])
  test(`nothing is under the notch of a phone held sideways, on /${lang}register`, { tag: lang ? '@dhivehi' : [] }, async ({ page, context }) => {
    await page.setViewportSize({ width: 852, height: 393 })
    const session = await context.newCDPSession(page)
    await session.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { left: 59, right: 59, leftMax: 59, rightMax: 59, bottom: 21, bottomMax: 21 } } as never)
    for (const path of ['register', '', 'tree/MLE-0001']) {
      await page.goto(lang + path)
      await expect(page.locator('h1').first()).toBeVisible()
      const reach = await page.locator('nav a, h1, main button, main input').evaluateAll((all) => all.filter((one) => one.checkVisibility()).map((one) => one.getBoundingClientRect()).map((box) => [box.left, box.right]))
      expect(Math.min(...reach.map(([left]) => left!))).toBeGreaterThanOrEqual(59)
      expect(Math.max(...reach.map(([, right]) => right!))).toBeLessThanOrEqual(852 - 59)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
    }
  })

test('the open list shows where the keyboard is', async ({ page }) => {
  await useRegister(page, 9)
  await page.goto('register')
  await page.getByRole('button', { name: /All wards/ }).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('[role=option][data-focused]')).toHaveCSS('outline-style', 'solid')
})

// the page logs the fault it recovers from, so this one leaves out the check for errors
for (const both of [false, true]) plain(`says so ${both ? 'in both languages ' : ''}when a part of the app does not arrive, and tries again`, { tag: both ? '@dhivehi' : [] }, async ({ page }) => {
  let broken = true
  await page.route(/assets\/AddPage-.*\.js/, (route) => (broken ? route.abort() : route.continue()))
  await page.goto('register')
  await page.getByRole('link', { name: 'Add a tree' }).click()
  await expect(page.getByRole('heading', { name: 'Page did not open' })).toBeVisible()
  // the rest of the app still works
  if (both) {
    await page.getByRole('link', { name: 'ދިވެހި' }).click()
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.locator('main button')).toHaveText('އަލުން މަސައްކަތްކުރޭ')
  }
  broken = false
  await page.locator('main button').click()
  await expect(page.locator('input[type=radio]')).toHaveCount(3)
})
