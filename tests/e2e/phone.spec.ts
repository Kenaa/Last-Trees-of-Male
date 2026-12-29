import { expect, test, useRegister } from './helpers'

for (const [colorScheme, sea] of [['light', 'rgb(169, 223, 230)'], ['dark', 'rgb(5, 48, 61)']] as const)
  test(`the strip behind the clock of an iPhone is the colour of the sea in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto('')
    const strip = page.locator('[data-top-strip]')
    await expect(strip).toHaveCSS('position', 'fixed')
    await expect(strip).toHaveCSS('background-color', sea)
    // iOS takes the colour of a bar only when it is wide, more than 10 pixels deep, and touches the top
    expect(await strip.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 12 })
    await expect(page.locator('canvas')).toBeVisible()
  })

test('the bottom bar stays clear of the home line without a gap above it', async ({ page }) => {
  const phone = await page.context().newCDPSession(page)
  await phone.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } })
  await page.goto('')
  const words = (await page.locator('nav a').first().boundingBox())!
  expect(844 - words.y - words.height).toBe(22)
  const list = (await page.locator('main section').boundingBox())!
  const bar = (await page.locator('nav').boundingBox())!
  expect(list.y + list.height).toBe(bar.y)
})

test('a slow press on the bottom bar still opens the page', async ({ page }) => {
  await page.goto('')
  const trees = page.getByRole('link', { name: 'Trees', exact: true })
  expect(await trees.evaluate((a) => [(a as HTMLElement).draggable, getComputedStyle(a).userSelect, getComputedStyle(a).getPropertyValue('-webkit-user-drag')])).toEqual([false, 'none', 'none'])
  await trees.click({ delay: 1200 })
  await expect(page).toHaveURL(/register$/)
})

test('the arrow above the list is there only when it has more to show', async ({ page }) => {
  await useRegister(page, 1)
  await page.goto('')
  await expect(page.getByRole('heading', { name: '1 tree' })).toBeVisible()
  const arrow = page.getByRole('button', { name: 'Show the list of trees' })
  await expect(arrow).toHaveCount(0)
  await useRegister(page, 3)
  await page.reload()
  await expect(page.getByRole('heading', { name: '3 trees' })).toBeVisible()
  await expect(page.locator('main section li:visible')).toHaveCount(1)
  await arrow.click()
  await expect(page.locator('main section li:visible')).toHaveCount(3)
})

test('the search bar can move closer to the Dynamic Island without covering where iOS looks for the colour', async ({ page }) => {
  await page.goto('')
  const bar = page.getByRole('search')
  expect((await bar.boundingBox())!.y).toBe(12)
  // Chromium does not have the iPhone rule, so the test sets the size that the rule sets
  await page.evaluate(() => document.documentElement.style.setProperty('--search-gap', '0.3125rem'))
  expect((await bar.boundingBox())!.y).toBe(5)
})

test('a pressed button in the bottom bar lights up as a leaf, not as a square', async ({ page }) => {
  await page.goto('')
  const shape = (at: string) => page.locator(at).evaluate((el) => getComputedStyle(el).borderRadius)
  const selected = await shape('nav a[aria-current=page] > span')
  for (const name of ['Trees', 'Cut down', 'Add a tree']) {
    const tab = page.locator('nav').getByRole('link', { name, exact: true })
    const { x, y, width, height } = (await tab.boundingBox())!
    await page.mouse.move(x + width / 2, y + height / 2)
    await page.mouse.down()
    await expect(tab.locator('> span')).toHaveCSS('box-shadow', /inset/)
    await expect(tab).toHaveCSS('box-shadow', 'none')
    if (name !== 'Add a tree') expect(await tab.locator('> span').evaluate((el) => getComputedStyle(el).borderRadius)).toBe(selected)
    await page.mouse.move(195, 300)
    await page.mouse.up()
  }
})

for (const [name, width, height] of [['a small phone', 320, 568], ['an iPhone SE', 375, 667], ['an iPhone 15 Pro', 393, 659], ['a phone held sideways', 734, 343]] as const) {
  test(`Next is always in view on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    for (const step of [1, 2, 3, 4]) {
      await page.goto(`add?step=${step}`)
      const button = (await page.locator('button[type=submit]').boundingBox())!
      expect(button.y + button.height).toBeLessThanOrEqual(height)
    }
  })

  for (const lang of ['', 'dv'])
    test(`the map keeps its name whole and its filters on one line on ${name}, /${lang}`, { tag: lang ? '@dhivehi' : [] }, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto(lang)
      await expect(page.locator('main .chip')).toHaveCount(2)
      await page.evaluate(() => document.fonts.ready)
      expect(await page.locator('h1').evaluate((h1) => h1.scrollWidth - h1.clientWidth)).toBe(0)
      const tops = await page.locator('main .chip').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().top))
      expect(tops[0]).toBe(tops[1])
    })
}

for (const path of ['contact', 'islands', 'waiting'])
  test(`/${path} has a way back, wherever the person came from`, async ({ page }) => {
    await page.goto(path)
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page).toHaveURL(path === 'waiting' ? /Male\/$/ : /about$/)
  })

for (const path of ['contact?tree=MLE-0001', 'islands', 'dv/contact', 'dv/islands'])
  test(`/${path} scrolls only when the message is long, and always shows the way back and Send`, { tag: path.startsWith('dv') ? '@dhivehi' : [] }, async ({ page }) => {
    // the room an installed iPhone app has between the clock and the home line
    await page.setViewportSize({ width: 393, height: 781 })
    await page.goto(path)
    const [back, send, add] = [page.locator('header button'), page.locator('button[type=submit]'), page.locator('nav a').nth(2).locator('> span')]
    await expect(send).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const extra = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    const inView = async () => {
      expect((await back.boundingBox())!.y).toBeGreaterThanOrEqual(0)
      const box = (await send.boundingBox())!
      expect(box.y + box.height).toBeLessThanOrEqual((await add.boundingBox())!.y)
    }
    expect(await extra()).toBe(0)
    await inView()
    await page.locator('#message').fill('A long story about this tree.\n'.repeat(20))
    await expect.poll(extra).toBeGreaterThan(200)
    expect(await page.locator('#message').evaluate((box) => box.scrollHeight - box.clientHeight)).toBeLessThanOrEqual(1)
    for (const y of [0, 200, 9999]) {
      await page.evaluate((y) => scrollTo(0, y), y)
      await inView()
    }
    // a small phone may scroll, but shows both too
    await page.setViewportSize({ width: 320, height: 568 })
    await inView()
  })

// an iPhone shows the colour of the root above and below a page that is pulled past its end
for (const colorScheme of ['light', 'dark'] as const)
  test(`a record pulled past its end shows its own colour in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    const colour = (at: string) => page.locator(at).evaluate((el) => getComputedStyle(el).backgroundColor)
    await page.goto('register')
    await expect(page.locator('main li a').first()).toBeVisible()
    const ordinary = await colour('html')
    await page.goto('tree/MLE-0001')
    await expect(page.locator('main article')).toBeVisible()
    const card = await colour('main article')
    // in the dark a record and an ordinary page are the same colour
    if (colorScheme === 'dark') expect([card, ordinary]).toEqual(['rgb(14, 42, 52)', 'rgb(14, 42, 52)'])
    else expect(card).not.toBe(ordinary)
    expect(await colour('html')).toBe(card)
    await page.setViewportSize({ width: 852, height: 393 })
    expect(await colour('html')).toBe(card)
    // a wide screen has room beside the card, which keeps the ordinary colour
    await page.setViewportSize({ width: 1280, height: 800 })
    expect(await colour('html')).toBe(ordinary)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page).toHaveURL(/register$/)
    await expect(page.locator('html')).toHaveCSS('background-color', ordinary)
  })
