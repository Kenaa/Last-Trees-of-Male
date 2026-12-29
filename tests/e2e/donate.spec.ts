import { expect, test } from './helpers'

test('someone can find the account and copy its number', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('about')
  await page.getByRole('link', { name: 'Donate' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Donate' })).toBeFocused()
  await expect(page.getByText('Test Name')).toBeVisible()
  await page.getByRole('button', { name: 'Copy the account number' }).click()
  await expect(page.getByText('Account number copied')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('0000000000000')
  await expect(page.getByText('TST.NAME')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Donate online' })).toHaveAttribute('href', 'https://donate.example/trees')
})

test('says what to do when the number cannot be copied', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }))
  await page.goto('donate')
  await page.getByRole('button', { name: 'Copy the account number' }).click()
  await expect(page.getByText('Press and hold it')).toBeVisible()
})
