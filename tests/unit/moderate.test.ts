import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyDraft, toPayload, type Draft } from '../../src/lib/draft'
import { makeGoogle } from './google-stand-in'

const thumb = readFileSync(new URL('../photos/MLE-0001-1-s.jpg', import.meta.url)).toString('base64')
const record = (from: Partial<Draft> = {}, photos: unknown[] = []) => ({
  ...toPayload(emptyDraft({ status: 'standing', pin: { lat: 4.1755, lng: 73.5093 }, place: 'Majeedhee Magu', ward: 'galolhu', consent: true, people: true, name: 'Sender', email: 'sender@example.com', photos: photos as [], ...from }), 'en'),
  photos,
})

let google: ReturnType<typeof makeGoogle>
const ask = (action: string, more: object = {}) => google.post({ kind: 'moderate', action, ...more })
const ticketFor = (email: string, more: object = {}): string => {
  const answer = ask('code', { email, ...more })
  expect(answer).toEqual({ ok: true, ticket: expect.stringMatching(/^[0-9a-f-]{72}$/) })
  return answer.ticket
}
const codeFor = (email: string) => google.mail.filter((m) => m.to === email && /^\d{6} is your code/.test(m.subject)).at(-1)!.subject.slice(0, 6)
function signIn(email: string): string {
  const ticket = ticketFor(email)
  const answer = ask('enter', { email, ticket, code: codeFor(email) })
  expect(answer.ok).toBe(true)
  return answer.token
}
let owner = ''
let mod = ''
beforeEach(() => {
  google = makeGoogle()
  google.asAdmin('setup')
  google.props.set('GITHUB_TOKEN', 'key')
  google.props.set('PHOTO_KEY', 'photo-key')
  owner = signIn(google.admin)
  expect(ask('invite', { token: owner, name: 'Moderator A', email: 'A@example.com' }).ok).toBe(true)
  mod = signIn('a@example.com')
  google.mail.length = 0
})
const waiting = () => ask('list', { token: mod }).fresh[0].id as string

describe('signing in', () => {
  it('lets every address in ADMINS in as the owner', () => {
    google.props.set('ADMINS', `${google.admin}, Me@Example.com`)
    const mine = signIn('me@example.com')
    expect(ask('list', { token: mine }).owner).toBe(true)
    expect(ask('invite', { token: mine, name: 'B', email: 'b@example.com' }).ok).toBe(true)
    expect(ask('list', { token: owner }).owner).toBe(true)
  })
  it('gives a stranger the same answer as a moderator, and sends them nothing', () => {
    const kept = google.cache.size
    const ticket = ticketFor('stranger@example.com')
    expect(google.cache.size).toBe(kept)
    ticketFor('a@example.com')
    expect(google.mail.map((m) => m.to)).toEqual(['a@example.com'])
    expect(ask('enter', { email: 'stranger@example.com', ticket, code: '000000' })).toEqual({ ok: false, error: 'code' })
  })
  it('takes a code once', () => {
    const ticket = ticketFor('a@example.com')
    const code = codeFor('a@example.com')
    expect(ask('enter', { email: 'a@example.com', ticket, code }).ok).toBe(true)
    expect(ask('enter', { email: 'a@example.com', ticket, code })).toEqual({ ok: false, error: 'code' })
  })
  it('stops taking the right code after five wrong ones', () => {
    const ticket = ticketFor('a@example.com')
    const code = codeFor('a@example.com')
    for (let i = 0; i < 5; i++) expect(ask('enter', { email: 'a@example.com', ticket, code: code === '111111' ? '222222' : '111111' }).ok).toBe(false)
    expect(ask('enter', { email: 'a@example.com', ticket, code })).toEqual({ ok: false, error: 'code' })
  })
  it('does not take a code meant for somebody else, or an old one', () => {
    const ticket = ticketFor('a@example.com')
    const code = codeFor('a@example.com')
    expect(ask('enter', { email: google.admin, ticket, code }).ok).toBe(false)
    const kept = [...google.cache.keys()].find((k) => k.startsWith('code-') && google.cache.get(k)!.includes(code))!
    google.cache.set(kept, JSON.stringify({ ...JSON.parse(google.cache.get(kept)!), until: Date.now() - 1 }))
    expect(ask('enter', { email: 'a@example.com', ticket, code })).toEqual({ ok: false, error: 'code' })
  })
  it('takes a code only from the device that asked, so nobody else can use it up', () => {
    const mine = ticketFor('a@example.com')
    const code = codeFor('a@example.com')
    const theirs = ticketFor('a@example.com')
    for (const ticket of [undefined, '', 'x'.repeat(72), theirs]) {
      for (let i = 0; i < 6; i++) expect(ask('enter', { email: 'a@example.com', ticket, code })).toEqual({ ok: false, error: 'code' })
    }
    expect(ask('enter', { email: 'a@example.com', ticket: mine, code }).ok).toBe(true)
  })
  it('limits how many codes are sent, says nothing about it, and still sends one to a device that was signed in before', () => {
    const ticket = ticketFor('a@example.com')
    const { device } = ask('enter', { email: 'a@example.com', ticket, code: codeFor('a@example.com') })
    google.mail.length = 0
    for (let i = 0; i < 30; i++) for (const email of ['a@example.com', 'stranger@example.com']) ticketFor(email)
    expect(google.mail.length).toBeLessThanOrEqual(8)
    const sent = google.mail.length
    const again = ticketFor('a@example.com', { device })
    expect(google.mail).toHaveLength(sent + 1)
    expect(ask('enter', { email: 'a@example.com', ticket: again, code: codeFor('a@example.com') }).ok).toBe(true)
    // the device's own limit, and only for the address that signed in on it
    expect(Array.from({ length: 9 }, () => ask('code', { email: 'a@example.com', device })).at(-1)).toEqual({ ok: false, error: 'too-many' })
    ticketFor('stranger@example.com', { device })
    expect(JSON.stringify([...google.props])).not.toContain(device)
  })
  it('keeps only a fingerprint of the key, and ends it after 30 days or on signing out', () => {
    expect(JSON.stringify([...google.props])).not.toContain(mod)
    for (const [key, value] of google.props) if (key.startsWith('SESSION_') && value.includes('a@example.com')) google.props.set(key, JSON.stringify({ email: 'a@example.com', until: Date.now() - 1 }))
    expect(ask('list', { token: mod })).toEqual({ ok: false, error: 'signin' })
    const again = signIn('a@example.com')
    expect(ask('leave', { token: again })).toEqual({ ok: true })
    expect(ask('list', { token: again })).toEqual({ ok: false, error: 'signin' })
  })
})

describe('what a moderator may do', () => {
  it.each(['list', 'thumbs', 'record', 'tree', 'approve', 'reject', 'correct', 'hide', 'publish', 'people', 'invite', 'remove', 'decline'])('%s needs a key', (action) => {
    for (const token of [undefined, '', 'x'.repeat(72), { length: 72 }]) expect(ask(action, { token, id: 'MLE-0001' })).toEqual({ ok: false, error: 'signin' })
  })
  it.each(['people', 'invite', 'remove', 'decline', 'constructor', 'toString', '__proto__'])('%s is not for moderators', (action) => {
    expect(ask(action, { token: mod, name: 'B', email: 'b@example.com' })).toEqual({ ok: false, error: 'not-allowed' })
    expect(google.rows('Moderators')).toHaveLength(1)
  })
  it('never shows a moderator an email address or a message, wherever they look', () => {
    google.post(record({}, [{ full: thumb, thumb }]))
    google.post({ kind: 'contact', id: crypto.randomUUID(), tree: '', message: 'A private message', name: 'Writer', contact: 'writer@example.com' })
    google.post({ kind: 'volunteer', id: crypto.randomUUID(), name: 'Helper', email: 'helper@example.com', message: 'I can help' })
    google.state.github = 'badkey'
    const id = waiting()
    const seen = [ask('list', { token: mod }), ask('record', { token: mod, id }), ask('thumbs', { token: mod, ids: [id] }), ask('approve', { token: mod, id }), ask('tree', { token: mod, id: 'MLE-0001' }), ask('list', { token: mod })]
    expect(seen.every((s) => s.ok)).toBe(true)
    expect(JSON.stringify(seen)).not.toMatch(/@example\.com|private message|Writer|Helper|GitHub|docs\.google/)
    expect(seen[1].record).toMatchObject({ name: 'Sender', place: 'Majeedhee Magu' })
    expect(seen[1].record.photos[0]).toMatch(/^data:image\/jpeg/)
  })
  it('shows the owner the address and what went wrong', () => {
    google.post(record())
    google.state.github = 'badkey'
    const id = waiting()
    expect(ask('record', { token: owner, id }).record.email).toBe('sender@example.com')
    expect(ask('approve', { token: owner, id }).problem).toMatch(/GitHub did not accept/)
  })
  it('approves with corrections, and writes down who did it', () => {
    google.post(record({ place: 'Majeedi magu' }))
    expect(ask('approve', { token: mod, id: waiting(), edit: { place: 'Majeedhee Magu', species: 'ficus-benghalensis', verified: true } })).toEqual({ ok: true, published: true, treeId: 'MLE-0002', problem: '' })
    expect(google.published().trees.at(-1)).toMatchObject({ place: { en: 'Majeedhee Magu' }, species: 'ficus-benghalensis', verified: true })
    expect(google.rows('Log').at(-1)).toMatchObject({ who: 'a@example.com' })
    expect(ask('list', { token: mod }).activity[0]).toMatchObject({ who: 'Moderator A', mine: true, what: 'Approved MLE-0002' })
    expect(ask('list', { token: owner }).activity[0]).toMatchObject({ who: 'Moderator A', mine: false })
  })
  it('says so when another moderator was first', () => {
    google.post(record())
    const id = waiting()
    ask('approve', { token: owner, id })
    for (const action of ['record', 'approve']) expect(ask(action, { token: mod, id })).toEqual({ ok: false, error: 'decided' })
    expect(ask('reject', { token: mod, id, why: 'photo' })).toEqual({ ok: false, error: 'decided' })
    expect(google.published().trees).toHaveLength(2)
  })
  it('rejects with a reason from the list, and publishes nothing', () => {
    google.post(record())
    const id = waiting()
    google.seen.length = 0
    expect(ask('reject', { token: mod, id, why: 'because' })).toEqual({ ok: false, error: 'why' })
    expect(ask('reject', { token: mod, id, why: 'photo', note: '=1+1' }).ok).toBe(true)
    expect(google.rows('Submissions')[0]!.state).toBe('rejected')
    expect(ask('list', { token: mod }).activity[0].what).toBe('Rejected a record: Photograph not clear. =1+1')
    expect(google.seen).toEqual([])
  })
  it('stops at a date it cannot read', () => {
    google.post(record())
    expect(ask('approve', { token: mod, id: waiting(), edit: { status: 'lost', date: 'last July' } })).toEqual({ ok: false, error: 'date' })
    expect(google.state.locked).toBe(false)
  })
  it('hides a tree and puts it back', () => {
    expect(ask('hide', { token: owner, id: 'MLE-0001', hidden: true }).published).toBe(true)
    expect(google.published().trees).toEqual([])
    ask('hide', { token: owner, id: 'MLE-0001', hidden: false })
    expect(google.published().trees).toHaveLength(1)
  })
})

it('shows hidden trees, and changes to them, only to the owner', () => {
  google.post(record({ change: 'MLE-0001' }))
  google.post(record({ pin: { lat: 4.17597, lng: 73.5134 } }))
  const [{ id }] = ask('list', { token: mod }).changes
  const fresh = waiting()
  ask('hide', { token: owner, id: 'MLE-0001', hidden: true })
  expect(ask('list', { token: mod })).toMatchObject({ trees: [], changes: [], fresh: [{ near: false }] })
  expect(ask('record', { token: mod, id: fresh }).record.nearby).toEqual([])
  for (const [action, what] of [['tree', 'MLE-0001'], ['record', id], ['approve', id], ['reject', id]]) expect(ask(action!, { token: mod, id: what, why: 'photo' })).toEqual({ ok: false, error: 'gone' })
  expect(ask('list', { token: owner })).toMatchObject({ trees: [{ id: 'MLE-0001', hidden: true }], changes: [{ id }], fresh: [{ near: true }] })
  expect(ask('tree', { token: owner, id: 'MLE-0001' }).ok).toBe(true)
})

it('lets the owner reject many records at once', () => {
  for (let i = 0; i < 3; i++) google.post(record({}, [{ full: thumb, thumb }]))
  const ids = ask('list', { token: owner }).fresh.map((s: { id: string }) => s.id)
  expect(ask('rejectMany', { token: mod, ids, why: 'not-tree' })).toEqual({ ok: false, error: 'not-allowed' })
  expect(ask('rejectMany', { token: owner, ids, why: 'x' })).toEqual({ ok: false, error: 'why' })
  expect(ask('rejectMany', { token: owner, ids: ids.slice(0, 2), why: 'not-tree' })).toEqual({ ok: true, rejected: 2 })
  expect(ask('list', { token: owner })).toMatchObject({ fresh: [{ id: ids[2] }], activity: [{ what: 'Rejected 2 records: Not a tree' }, { what: 'Invited Moderator A' }] })
  expect([...google.files.values()].filter((f) => f.trashed)).toHaveLength(4)
})

it('sends a change that was made at the very end of an update', () => {
  google.post(record())
  const props = google.props
  const remove = props.delete.bind(props)
  // somebody approves a tree while the finished update is being noted down: it must still be marked as not sent
  google.state.beforeCommit = () => {
    google.state.onLock = () => {
      if (google.published().trees.length !== 2) return
      google.state.onLock = null
      props.set('DIRTY', 'newer')
    }
  }
  props.delete = (key: string) => {
    if (key === 'DIRTY') expect(google.state.locked).toBe(true)
    return remove(key)
  }
  ask('approve', { token: owner, id: waiting() })
  expect(google.seen.filter((s) => s.path === 'git/ref/heads/main').length).toBeGreaterThan(1)
})

it('leaves published trees to the owner', () => {
  const before = JSON.stringify(ask('tree', { token: mod, id: 'MLE-0001' }))
  expect(ask('hide', { token: mod, id: 'MLE-0001', hidden: true })).toEqual({ ok: false, error: 'not-allowed' })
  expect(ask('correct', { token: mod, id: 'MLE-0001', edit: { notes: 'x' } })).toEqual({ ok: false, error: 'not-allowed' })
  expect(JSON.stringify(ask('tree', { token: mod, id: 'MLE-0001' }))).toBe(before)
  expect(google.commits).toEqual([])
})

describe('correcting a published tree', () => {
  const correct = (edit: object) => ask('correct', { token: owner, id: 'MLE-0001', edit })
  it('changes only what was corrected', () => {
    const before = google.published().trees[0]
    const { id: _, hidden: __, photo: ___, lat: ____, lng: _____, ...form } = ask('tree', { token: mod, id: 'MLE-0001' }).tree
    expect(correct({ ...form, place: 'Hushnuheenaa Magu' }).published).toBe(true)
    expect(google.published().trees[0]).toEqual({ ...before, place: { ...before.place, en: 'Hushnuheenaa Magu' } })
  })
  it('puts a wrong date right without adding a second loss', () => {
    const before = google.published().trees[0].history
    correct({ date: '2026-06', reason: 'construction' })
    expect(google.published().trees[0].history).toEqual([...before.slice(0, -1), { status: 'lost', date: '2026-06', reason: 'construction' }])
  })
  it('takes a loss away when the tree is standing after all', () => {
    const before = google.published().trees[0].history
    correct({ status: 'standing' })
    expect(google.published().trees[0]).toMatchObject({ status: 'standing', history: before.slice(0, -1) })
  })
  it('puts a tree on private land and takes it off again', () => {
    correct({ privateLand: 'yes' })
    expect(google.published().trees[0].privateLand).toBe(true)
    correct({ notes: 'Something else' })
    expect(google.published().trees[0].privateLand).toBe(true)
    correct({ privateLand: '' })
    expect(google.published().trees[0]).not.toHaveProperty('privateLand')
  })
  it('refuses a tree that is not there', () => expect(ask('correct', { token: owner, id: 'MLE-9999', edit: {} })).toEqual({ ok: false, error: 'gone' }))
})

describe('two people at once', () => {
  it('publishes a tree that was approved while another was on its way', () => {
    google.post(record({ place: 'First' }))
    google.post(record({ place: 'Second' }))
    const [first, second] = ask('list', { token: mod }).fresh.map((s: { id: string }) => s.id)
    let inBetween: any
    google.state.beforeCommit = () => (inBetween = ask('approve', { token: owner, id: second }))
    expect(ask('approve', { token: mod, id: first }).published).toBe(true)
    expect(inBetween).toMatchObject({ ok: true, treeId: 'MLE-0003', published: false })
    expect(google.published().trees.map((t) => t.id)).toEqual(['MLE-0001', 'MLE-0002', 'MLE-0003'])
    expect(ask('list', { token: mod }).behind).toBe(false)
  })
})

describe('moderators', () => {
  it('someone can offer to help, which lets nobody in', () => {
    const offer = { kind: 'volunteer', id: crypto.randomUUID(), name: 'Helper', email: 'helper@example.com', message: 'I live in Galolhu', lang: 'en' }
    expect(google.post({ ...offer, email: 'not an address' })).toEqual({ ok: false, error: 'broken' })
    expect(google.post(offer)).toEqual({ ok: true })
    expect(google.post(offer)).toEqual({ ok: true })
    expect(google.mail).toHaveLength(1)
    expect(google.mail[0]!.to).toBe(google.admin)
    expect(JSON.stringify(google.mail)).not.toMatch(/Helper|helper@/)
    ask('code', { email: 'helper@example.com' })
    expect(google.mail).toHaveLength(1)
    const { volunteers, people } = ask('people', { token: owner })
    expect(volunteers).toMatchObject([{ name: 'Helper', email: 'helper@example.com', message: 'I live in Galolhu' }])
    expect(people).toHaveLength(1)
    const after = ask('invite', { token: owner, name: 'Helper', email: 'helper@example.com' })
    expect(after).toMatchObject({ told: true, volunteers: [], people: [{ name: 'Moderator A' }, { name: 'Helper', seen: '' }] })
    expect(google.mail.at(-1)).toMatchObject({ to: 'helper@example.com', body: expect.stringContaining('https://kenaa.github.io/Last-Trees-of-Male/review/in') })
    signIn('helper@example.com')
  })
  it('an offer can be declined', () => {
    google.post({ kind: 'volunteer', id: crypto.randomUUID(), name: 'Helper', email: 'helper@example.com' })
    const [one] = ask('people', { token: owner }).volunteers
    expect(ask('decline', { token: owner, id: one.id }).volunteers).toEqual([])
    expect(google.mail).toHaveLength(1)
  })
  it('removing someone signs them out at once, and an old key stays dead if they come back', () => {
    const [one] = ask('people', { token: owner }).people
    expect(ask('remove', { token: owner, id: one.id }).people).toEqual([])
    expect(ask('list', { token: mod })).toEqual({ ok: false, error: 'signin' })
    ask('invite', { token: owner, name: 'Moderator A', email: 'a@example.com' })
    expect(ask('list', { token: mod })).toEqual({ ok: false, error: 'signin' })
    signIn('a@example.com')
  })
  it('nobody is invited twice, and the owner cannot be', () => {
    for (const email of ['a@example.com', google.admin]) expect(ask('invite', { token: owner, name: 'X', email })).toEqual({ ok: false, error: 'already' })
  })
})
