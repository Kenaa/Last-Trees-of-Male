import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const answers = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()
const register = (updated: string) => ({ version: 1, updated, trees: [] })
const say = (updated: string) => answers.mockResolvedValueOnce(Response.json(register(updated)))

let lib: typeof import('../../src/lib/register')
beforeEach(async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', answers)
  vi.resetModules()
  lib = await import('../../src/lib/register')
})
afterEach(() => {
  answers.mockReset()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('loads the register once for a few minutes, then looks again and tells the page', async () => {
  const reader = vi.fn()
  const stop = lib.onRegister(reader)
  say('1')
  await Promise.all([lib.loadRegister(), lib.loadRegister()])
  await lib.loadRegister()
  expect(answers).toHaveBeenCalledTimes(1)
  expect(lib.latestRegister()?.updated).toBe('1')

  vi.advanceTimersByTime(6 * 60_000)
  say('2')
  expect((await lib.loadRegister()).updated).toBe('2')
  // otherwise the browser would answer with its own copy
  expect(answers.mock.calls[1]![1]).toMatchObject({ cache: 'no-cache' })
  expect(lib.latestRegister()?.updated).toBe('2')
  expect(reader).toHaveBeenCalledTimes(2)
  stop()
})

it('keeps the register it has when a newer one cannot be loaded', async () => {
  say('1')
  await lib.loadRegister()
  vi.advanceTimersByTime(6 * 60_000)
  answers.mockRejectedValueOnce(new TypeError('offline'))
  expect((await lib.loadRegister()).updated).toBe('1')
})

it('says so when there is no register at all, and can try again', async () => {
  answers.mockRejectedValueOnce(new TypeError('offline'))
  await expect(lib.loadRegister()).rejects.toThrow('offline')
  say('1')
  expect((await lib.loadRegister()).updated).toBe('1')
})
