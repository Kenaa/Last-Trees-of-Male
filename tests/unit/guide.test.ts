import { describe, expect, it } from 'vitest'
import { guideFor } from '../../src/lib/guide'
import { AGENTS } from '../agents'

describe('the install steps', () => {
  for (const { name, ua, touch, title, step } of AGENTS)
    it(`knows ${name}`, () => {
      const guide = guideFor(ua, touch)
      expect(`${guide.device}${guide.browser && `, in ${guide.browser}`}`).toBe(title)
      expect(guide.steps.join(' ')).toContain(step)
    })

  it('does not offer Add to Dock in a Safari that is too old for it', () => {
    const old = AGENTS.find((a) => a.name === 'Safari on a Mac')!.ua.replace(/Version\/\d+/, 'Version/16')
    expect(guideFor(old, 0).steps[0]).toContain('Chrome or Edge')
  })
})
