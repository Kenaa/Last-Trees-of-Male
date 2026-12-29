import { answer, expect, test } from './helpers'

test('someone can ask for a record to be corrected, without leaving a name', async ({ page }) => {
  const sent = await answer(page, { ok: false, retry: true }, { ok: true })
  await page.goto('tree/MLE-0001')
  await page.getByRole('link', { name: 'Correct or remove this record' }).click()
  await expect(page.getByLabel('Which tree?')).toHaveValue('MLE-0001')
  const send = page.getByRole('button', { name: 'Send' })
  await send.click()
  await expect(page.getByLabel('Your message')).toBeFocused()
  await page.getByLabel('Your message').fill('It was cut down in June, not July.')
  await page.getByLabel('Phone number or email').fill('call me')
  await send.click()
  await expect(page.getByLabel('Phone number or email')).toBeFocused()
  expect(sent).toHaveLength(0)

  await page.getByLabel('Phone number or email').fill('')
  await send.click()
  await expect(page.getByRole('alert')).toContainText('was not sent')
  await send.click()
  await expect(page.getByText('We have your message')).toBeFocused()
  expect(sent[1]).toMatchObject({ kind: 'contact', tree: 'MLE-0001', message: 'It was cut down in June, not July.', contact: '' })
  expect(sent[1].id).toBe(sent[0].id)
  await page.goto('contact')
  await expect(page.getByLabel('Your message')).toHaveValue('')
})

test('the contact form can be found on the About page', async ({ page }) => {
  await page.goto('about')
  await page.getByRole('link', { name: 'Contact us' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeVisible()
})
