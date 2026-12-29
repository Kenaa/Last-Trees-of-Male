import { expect, test } from 'vitest'
import { readDonate } from '../../src/lib/donate'

const bank = { VITE_DONATE_BANK: 'Test Bank', VITE_DONATE_NAME: 'Test Name', VITE_DONATE_ACCOUNT: '0000000000000' }

test('says nothing about donating until there is somewhere to send it', () => {
  expect(readDonate({})).toBeNull()
  expect(readDonate({ ...bank, VITE_DONATE_NAME: ' ' })).toBeNull()
  expect(readDonate({ VITE_DONATE_LINK: 'http://donate.example' })).toBeNull()
  expect(readDonate({ VITE_DONATE_LINK: 'javascript:alert(1)' })).toBeNull()
})

test('takes a bank account, a page that takes donations, or both', () => {
  expect(readDonate(bank)).toEqual({ bank: { bank: 'Test Bank', name: 'Test Name', account: '0000000000000', shown: '' }, link: null })
  expect(readDonate({ VITE_DONATE_LINK: 'https://www.donate.example/trees' })).toEqual({ bank: null, link: { href: 'https://www.donate.example/trees', site: 'donate.example' } })
  expect(readDonate({ ...bank, VITE_DONATE_LINK: 'https://donate.example' })).toMatchObject({ bank: {}, link: {} })
})
