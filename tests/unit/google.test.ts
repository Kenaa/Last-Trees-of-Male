import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyDraft, toPayload, type Draft } from '../../src/lib/draft'
import { REASONS } from '../../src/lib/types'
import { makeGoogle } from './google-stand-in'

const jpeg = readFileSync(new URL('../photos/MLE-0001-1-s.jpg', import.meta.url))
/** The same picture with a place and camera note, as a phone writes it, and something added after the end. */
const withNotes = Buffer.concat([
  jpeg.subarray(0, 2),
  Buffer.from([0xff, 0xe1, 0, 18]), Buffer.from('Exif\0\0GPS 4.1755'),
  jpeg.subarray(2),
  Buffer.from('<script>after the picture</script>'),
])
const photo = { full: withNotes.toString('base64'), thumb: jpeg.toString('base64') }

const record = (from: Partial<Draft> = {}, photos: unknown[] = []) => ({
  ...toPayload(emptyDraft({ status: 'standing', pin: { lat: 4.1755, lng: 73.5093 }, place: 'Majeedhee Magu', ward: 'galolhu', consent: true, people: true, photos: photos as [], ...from }), 'en'),
  photos,
})

let google: ReturnType<typeof makeGoogle>
beforeEach(() => {
  google = makeGoogle()
  google.asAdmin('setup')
  google.props.set('GITHUB_TOKEN', 'key')
  google.props.set('PHOTO_KEY', 'photo-key')
  google.seen.length = 0
})
const only = () => google.asAdmin('adminOverview').fresh[0].id

describe('setup', () => {
  it('makes the tabs, removes the empty one and copies in the published trees', () => {
    expect(google.sheet('Sheet1')).toBeUndefined()
    expect(google.rows('Trees').map((t) => t.id)).toEqual(['MLE-0001'])
    expect(google.props.get('ADMINS')).toBe(google.admin)
  })
  it('can be run again without making a second copy', () => {
    google.asAdmin('setup')
    expect(google.rows('Trees')).toHaveLength(1)
  })
  it('publishes nothing when nothing has changed', () => {
    expect(google.asAdmin('adminPublish')).toEqual({ published: true, problem: '' })
    expect(google.commits).toEqual([])
  })
  it('cannot be run by a visitor', () => {
    expect(() => google.as('', 'setup')).toThrow()
    expect(() => google.as('stranger@example.com', 'importOld')).toThrow()
  })
})

describe('the reasons a tree was cut down', () => {
  it.each(REASONS)('%s is kept by the script and has a name in the dashboard', (reason) => {
    google.post(record({ status: 'lost', reason }, [photo]))
    expect(google.rows('Submissions')[0]!.reason).toBe(reason)
    const list = readFileSync(new URL('../../google/Admin.html', import.meta.url), 'utf8').match(/var REASON = \{(.*)\}/)![1]
    expect(list).toMatch(new RegExp(`(^|[ '])${reason}'?: '`))
  })
})

describe('a request from another island', () => {
  const request = { kind: 'island', id: crypto.randomUUID(), name: 'Aisha', island: 'Thinadhoo, Huvadhoo', contact: 'aisha@example.com', message: '=1+1', lang: 'en' }
  it('is kept once, in its own tab, and publishes nothing', () => {
    expect(google.post(request)).toEqual({ ok: true })
    expect(google.post(request)).toEqual({ ok: true })
    expect(google.rows('Islands')).toHaveLength(1)
    expect(google.rows('Islands')[0]).toMatchObject({ name: 'Aisha', island: 'Thinadhoo, Huvadhoo', contact: 'aisha@example.com' })
    expect(google.rows('Submissions')).toHaveLength(0)
    expect(google.seen).toEqual([])
  })
  it('sends one email in half an hour, however many ask', () => {
    for (let i = 0; i < 5; i++) google.post({ ...request, id: crypto.randomUUID() })
    expect(google.rows('Islands')).toHaveLength(5)
    expect(google.mail).toHaveLength(1)
    expect(JSON.stringify(google.mail)).not.toMatch(/Aisha|Thinadhoo/)
  })
  it('gives a program an ordinary answer and keeps nothing', () => {
    expect(google.post({ ...request, website: 'https://spam.example' })).toEqual({ ok: true })
    expect(google.rows('Islands')).toHaveLength(0)
  })
  it('needs a name, an island and a way to answer', () => {
    expect(google.post({ ...request, contact: '' })).toEqual({ ok: false, error: 'broken' })
    expect(google.rows('Islands')).toHaveLength(0)
  })
})

describe('a message from the contact form', () => {
  const message = { kind: 'contact', id: crypto.randomUUID(), tree: 'MLE-0001', message: '=IMPORTXML("https://bad.example")', name: '', contact: 'aisha@example.com', lang: 'dv' }
  it('is kept once, in its own tab, and publishes nothing', () => {
    expect(google.post(message)).toEqual({ ok: true })
    expect(google.post(message)).toEqual({ ok: true })
    expect(google.rows('Messages')).toHaveLength(1)
    expect(google.rows('Messages')[0]).toMatchObject({ tree: 'MLE-0001', contact: 'aisha@example.com', lang: 'dv' })
    expect(google.rows('Messages')[0]!.message).toMatch(/^\u200b=/)
    expect(google.rows('Submissions')).toHaveLength(0)
    expect(google.seen).toEqual([])
    expect(google.mail).toHaveLength(1)
    expect(JSON.stringify(google.mail)).not.toMatch(/aisha|IMPORTXML/)
  })
  it('needs only the message itself', () => {
    expect(google.post({ ...message, tree: '', contact: '' })).toEqual({ ok: true })
    expect(google.post({ ...message, id: crypto.randomUUID(), message: ' ' })).toEqual({ ok: false, error: 'broken' })
    expect(google.rows('Messages')).toHaveLength(1)
  })
  it('takes messages again after a flood, however many are kept', () => {
    const sheet = google.sheet('Messages')
    for (let i = 0; i < 600; i++) sheet.rows.push([crypto.randomUUID(), '2026-01-01 10:00', '', 'old'])
    expect(google.post({ ...message, id: crypto.randomUUID() })).toEqual({ ok: true })
  })
  it('stops at 20 in an hour, and an island request is counted apart', () => {
    for (let i = 0; i < 20; i++) expect(google.post({ ...message, id: crypto.randomUUID() })).toEqual({ ok: true })
    expect(google.post({ ...message, id: crypto.randomUUID() })).toEqual({ ok: false, retry: true, error: 'busy' })
    expect(google.post({ ...message, kind: 'island', id: crypto.randomUUID(), name: 'Aisha', island: 'Thinadhoo' })).toEqual({ ok: true })
  })
})

describe('receiving a record', () => {
  it('saves the record and its photographs, and publishes nothing', () => {
    expect(google.post(record({ name: 'Aisha', email: 'aisha@example.com' }, [photo]))).toEqual({ ok: true })
    const [row] = google.rows('Submissions')
    expect(row).toMatchObject({ state: 'new', place: 'Majeedhee Magu', ward: 'galolhu', name: 'Aisha', email: 'aisha@example.com', lat: '4.1755' })
    expect(JSON.parse(row!.photos!)).toHaveLength(1)
    expect(google.seen).toEqual([])
  })
  it('keeps one copy when the phone sends the same record twice', () => {
    const body = record({}, [photo])
    google.post(body)
    const files = google.files.size
    expect(google.post(body)).toEqual({ ok: true })
    expect(google.rows('Submissions')).toHaveLength(1)
    expect(google.files.size).toBe(files)
  })
  it('takes the place and camera notes out of photographs, and anything after the picture', () => {
    google.post(record({}, [photo]))
    const saved = google.files.get(JSON.parse(google.rows('Submissions')[0]!.photos!)[0].full)!
    const bytes = Buffer.from(saved.bytes.map((b) => b & 255))
    expect(bytes.includes('GPS')).toBe(false)
    expect(bytes.includes('script')).toBe(false)
    expect(bytes.equals(jpeg)).toBe(true)
  })
  it('never lets text run as a formula, and gives the text back as it was', () => {
    google.post(record({ place: '=IMPORTXML("http://bad")', notes: '+1 tree', name: '-x' }))
    expect(google.rows('Submissions')[0]!.place!.startsWith('\u200b=')).toBe(true)
    expect(google.asAdmin('adminSubmission', only())).toMatchObject({ place: '=IMPORTXML("http://bad")', notes: '+1 tree' })
  })
  it('drops what it does not know and shortens what is too long', () => {
    google.post({ ...record({ notes: 'x'.repeat(9000) }), ward: 'nowhere', reason: 'magic', species: '../../x', state: 'approved', result: 'MLE-0001' })
    expect(google.rows('Submissions')[0]).toMatchObject({ ward: '', reason: '', species: '', state: 'new', result: '', notes: 'x'.repeat(3000) })
  })
  it.each([
    ['consent', { consent: false }],
    ['where', { pin: null, place: ' ' }],
  ] as [string, Partial<Draft>][])('refuses a record with no %s', (error, from) => {
    expect(google.post(record(from))).toEqual({ ok: false, error })
    expect(google.rows('Submissions')).toEqual([])
  })
  it('refuses files that are not photographs', () => {
    const page = Buffer.from('<html>').toString('base64')
    expect(google.post(record({}, [{ full: page, thumb: page }]))).toEqual({ ok: false, error: 'photoType' })
    expect(google.post(record({}, Array(6).fill(photo)))).toEqual({ ok: false, error: 'photoType' })
    expect(google.post(record({}, [{ full: jpeg.subarray(0, 900).toString('base64'), thumb: photo.thumb }]))).toEqual({ ok: false, error: 'photoType' })
  })
  it('refuses a small file that opens as a huge picture', () => {
    /** The same photograph, saying that it is this large. */
    const claims = (width: number, height: number) => {
      const bytes = Buffer.from(jpeg)
      const at = bytes.findIndex((b, i) => b === 0xff && (bytes[i + 1] === 0xc0 || bytes[i + 1] === 0xc2))
      bytes.writeUInt16BE(height, at + 5)
      bytes.writeUInt16BE(width, at + 7)
      return bytes.toString('base64')
    }
    const no = { ok: false, error: 'photoType' }
    for (const [width, height] of [[8000, 100], [100, 8000], [100, 0]] as const) {
      expect(google.post(record({}, [{ ...photo, thumb: claims(width, height) }]))).toEqual(no)
      expect(google.post(record({}, [{ ...photo, full: claims(width, height) }]))).toEqual(no)
    }
    expect(google.post(record({}, [{ full: claims(1600, 1600), thumb: claims(480, 480) }]))).toEqual({ ok: true })
  })
  it('knows which words about people the sender ticked', () => {
    google.post(record({}, [photo]))
    google.post({ ...record({}, [photo]), faces: undefined })
    expect(google.rows('Submissions').map((s) => s.people)).toEqual(['blurred', 'yes'])
  })
  it('answers a program that fills the hidden field, and keeps nothing', () => {
    expect(google.post(record({ website: 'http://spam' }))).toEqual({ ok: true })
    expect(google.rows('Submissions')).toEqual([])
  })
  it('asks the phone to try again when it is busy or broken', () => {
    google.cache.set(`n${Math.floor(Date.now() / 3600_000)}`, '120')
    expect(google.post(record())).toMatchObject({ ok: false, retry: true })
    expect(google.postText('not json')).toMatchObject({ ok: false, retry: true })
  })
  it('refuses a change to a tree that is not there', () => {
    expect(google.post(record({ change: 'MLE-0999' }, [photo]))).toEqual({ ok: false, error: 'gone' })
    expect(google.rows('Submissions')).toEqual([])
  })
  it('stops taking photographs when those that wait fill too much of Drive, and takes them again later', () => {
    google.post(record({}, [photo]))
    const sheet = google.sheet('Submissions')
    const cell = sheet.getRange(2, sheet.rows[0]!.indexOf('photos') + 1)
    const [one] = JSON.parse(google.rows('Submissions')[0]!.photos!)
    expect(one.size).toBe(jpeg.length * 2)
    cell.setValue(JSON.stringify([{ ...one, size: 2 * 1024 ** 3 }]))
    expect(google.post(record({}, [photo]))).toEqual({ ok: false, retry: true, error: 'busy' })
    expect(google.post(record())).toEqual({ ok: true })
    cell.setValue(JSON.stringify([one]))
    expect(google.post(record({}, [photo]))).toEqual({ ok: true })
  })
  it('takes photographs again once the bin of Drive is emptied by hand', () => {
    const busy = { ok: false, retry: true, error: 'busy' }
    google.post(record({}, [photo]))
    google.post(record({}, [photo]))
    for (const s of google.rows('Submissions')) google.asAdmin('adminDecide', s.id, false)
    const sheet = google.sheet('Submissions')
    const column = sheet.rows[0]!.indexOf('photos') + 1
    const photos = google.rows('Submissions').map((s) => JSON.parse(s.photos!)[0])
    photos.forEach((one, i) => sheet.getRange(i + 2, column).setValue(JSON.stringify([{ ...one, size: 3 * 1024 ** 3 }])))
    expect(google.post(record({}, [photo]))).toEqual(busy)
    google.files.delete(photos[0].full)
    google.files.delete(photos[1].full)
    expect(google.post(record({}, [photo]))).toEqual({ ok: true })
    expect(google.rows('Submissions').slice(0, 2).map((s) => JSON.parse(s.photos!)[0].gone)).toEqual([true, true])
    expect(google.post(record({}, [photo]))).toEqual({ ok: true })
  })
  it('throws the photographs away when the record cannot be saved', () => {
    google.sheet('Submissions').getLastColumn = () => { throw new Error('Google is having a bad day') }
    const before = google.files.size
    expect(google.post(record({}, [photo]))).toMatchObject({ ok: false, retry: true })
    expect([...google.files.values()].slice(before).every((f) => f.trashed)).toBe(true)
    expect(google.state.locked).toBe(false)
  })
  it('sends one short email in half an hour, with nothing from the record in it', () => {
    google.post(record({ place: 'Secret place', name: 'Aisha' }))
    google.post(record())
    expect(google.mail).toHaveLength(1)
    expect(JSON.stringify(google.mail)).not.toMatch(/Secret|Aisha/)
  })
})

describe('the dashboard', () => {
  it('opens only for the people who run the register', () => {
    expect(google.page(google.admin)).toMatchObject({ page: 'Admin' })
    expect(google.page('')).not.toHaveProperty('page')
    expect(google.page('stranger@example.com')).not.toHaveProperty('page')
  })
  it.each(['adminOverview', 'adminThumbs', 'adminSubmission', 'adminDecide', 'adminHide', 'adminPublish'])('%s refuses everyone else', (name) => {
    for (const who of ['', 'stranger@example.com']) expect(() => google.as(who, name, 'x', true)).toThrow(/Only the people/)
  })
  it('has no other function a visitor could call', () => {
    const code = readFileSync(new URL('../../google/Code.gs', import.meta.url), 'utf8')
    const open = [...code.matchAll(/^function (\w+)/gm)].map((m) => m[1]!).filter((name) => !name.endsWith('_'))
    expect(open.sort()).toEqual(['adminDecide', 'adminHide', 'adminOverview', 'adminPublish', 'adminSubmission', 'adminThumbs', 'doGet', 'doPost', 'importOld', 'setup'])
  })
  it('points out trees within 25 metres', () => {
    google.post(record({ pin: { lat: 4.17597, lng: 73.5134 } }))
    expect(google.asAdmin('adminSubmission', only()).nearby).toEqual([{ id: 'MLE-0001', place: 'Hushnuheenaa Magu, in front of Seera', metres: 7, hidden: false }])
  })
})

describe('approving', () => {
  it('puts a new tree on the site in one commit, without the email address', () => {
    google.post(record({ name: 'Aisha', email: 'aisha@example.com', species: 'ficus-benghalensis', notes: 'ބޮޑު ގަހެއް' }, [photo]))
    expect(google.asAdmin('adminDecide', only(), true, { verified: true })).toEqual({ published: true, problem: '', treeId: 'MLE-0002' })
    const tree = google.published().trees.at(-1)
    expect(tree).toMatchObject({
      id: 'MLE-0002', status: 'standing', verified: true, species: 'ficus-benghalensis', place: { en: 'Majeedhee Magu' }, ward: 'galolhu',
      lat: 4.1755, lng: 73.5093, notes: { dv: 'ބޮޑު ގަހެއް' }, credit: 'Aisha', history: [],
      photos: [{ src: 'photos/MLE-0002-1.jpg', thumb: 'photos/MLE-0002-1-s.jpg', credit: 'Aisha' }],
    })
    expect(google.store.get('photos/MLE-0002-1.jpg')!.equals(jpeg)).toBe(true)
    expect(google.repo.get('README.md')!.toString()).toBe('untouched')
    expect(google.commits).toEqual(['Publish MLE-0002'])
    expect([...google.repo.values()].some((file) => file.includes('aisha@example.com'))).toBe(false)
    expect(google.props.has('DIRTY')).toBe(false)
  })
  it('leaves the other trees exactly as they were', () => {
    const before = google.published().trees[0]
    google.post(record())
    google.asAdmin('adminDecide', only(), true, {})
    expect(google.published().trees[0]).toEqual(before)
  })
  it('does not send photographs again the next time', () => {
    google.post(record({}, [photo]))
    google.asAdmin('adminDecide', only(), true, {})
    google.stored.length = 0
    google.post(record({}, [photo]))
    google.asAdmin('adminDecide', only(), true, {})
    expect(google.stored).toEqual(['put photos/MLE-0003-1.jpg', 'put photos/MLE-0003-1-s.jpg'])
  })
  it('publishes the corrections made on the review page', () => {
    google.post(record({ place: 'Majeedi magu', name: 'A' }))
    google.asAdmin('adminDecide', only(), true, { place: 'Majeedhee Magu', status: 'lost', date: '2026-07', reason: 'storm', name: '' })
    const tree = google.published().trees.at(-1)
    expect(tree).toMatchObject({ place: { en: 'Majeedhee Magu' }, status: 'lost', history: [{ status: 'lost', date: '2026-07', reason: 'storm' }] })
    expect(tree).not.toHaveProperty('credit')
  })
  it('lets the review page say that a tree is on private land, or that it is not', () => {
    google.post(record())
    google.asAdmin('adminDecide', only(), true, { privateLand: 'yes' })
    expect(google.published().trees.at(-1).privateLand).toBe(true)
    google.post(record({ privateLand: true }))
    google.asAdmin('adminDecide', only(), true, { privateLand: '' })
    expect(google.published().trees.at(-1)).not.toHaveProperty('privateLand')
  })
  it('keeps private land through a change that does not mention it, and takes it from one that does', () => {
    const change = (from: Partial<Draft>, edit: object) => {
      google.post(record({ change: 'MLE-0001', ...from }))
      google.asAdmin('adminDecide', google.asAdmin('adminOverview').changes[0].id, true, edit)
      return google.published().trees[0].privateLand
    }
    expect(change({}, {})).toBeUndefined()
    expect(change({ privateLand: true }, {})).toBe(true)
    expect(change({}, {})).toBe(true)
    expect(change({}, { privateLand: '' })).toBeUndefined()
  })
  it('stops at a date it cannot read and keeps the record waiting', () => {
    google.post(record())
    expect(() => google.asAdmin('adminDecide', only(), true, { status: 'lost', date: 'last July' })).toThrow(/Write the date/)
    expect(google.asAdmin('adminOverview').fresh).toHaveLength(1)
    expect(google.state.locked).toBe(false)
  })
  it('adds a change to the tree it is about and keeps what was there', () => {
    google.post(record({ change: 'MLE-0001', status: 'lost', year: '2026', month: '08', reason: 'construction', notes: 'The stump is gone too.' }, [photo]))
    const [change] = google.asAdmin('adminOverview').changes
    google.asAdmin('adminDecide', change.id, true, {})
    const tree = google.published().trees[0]
    expect(google.published().trees).toHaveLength(1)
    expect(tree.photos.map((p: { src: string }) => p.src)).toEqual(['photos/MLE-0001-1.jpg', 'photos/MLE-0001-2.jpg'])
    expect(tree.history.at(-1)).toEqual({ status: 'lost', date: '2026-08', reason: 'construction' })
    expect(tree.notes.en).toBe('At first they cut down the full canopy, then they took down the tree.\n\nThe stump is gone too.')
  })
  it('will not decide the same record twice', () => {
    google.post(record())
    const id = only()
    google.asAdmin('adminDecide', id, true, {})
    expect(() => google.asAdmin('adminDecide', id, true, {})).toThrow(/already/)
  })
  it('shows the old values beside the new ones, and publishes the new species, place and pin', () => {
    google.post(record({ change: 'MLE-0001', species: 'ficus-benghalensis', place: 'Ameenee Magu', ward: 'henveiru', pin: { lat: 4.17, lng: 73.51 } }))
    const before = google.published().trees[0]
    const [change] = google.asAdmin('adminOverview').changes
    expect(google.asAdmin('adminSubmission', change.id)).toMatchObject({ species: 'ficus-benghalensis', tree: { species: before.species, place: before.place.en, ward: before.ward ?? '', lat: String(before.lat) } })
    google.asAdmin('adminDecide', change.id, true, {})
    expect(google.published().trees[0]).toMatchObject({ species: 'ficus-benghalensis', place: { en: 'Ameenee Magu' }, ward: 'henveiru', lat: 4.17, lng: 73.51, photos: before.photos })
  })
  it('leaves what is empty in a change alone, and the pin when asked to', () => {
    const { status: _, history: __, ...before } = google.published().trees[0]
    google.post(record({ change: 'MLE-0001', place: '', ward: '', pin: { lat: 4.17, lng: 73.51 } }))
    google.asAdmin('adminDecide', google.asAdmin('adminOverview').changes[0].id, true, { keepPin: true })
    expect(google.published().trees[0]).toMatchObject(before)
  })
  it('explains a change whose tree is no longer there', () => {
    google.post(record({ change: 'MLE-0001' }))
    google.sheet('Trees').rows.splice(1, 1)
    expect(() => google.asAdmin('adminDecide', google.asAdmin('adminOverview').changes[0].id, true, {})).toThrow(/Reject it/)
    expect(google.state.locked).toBe(false)
  })
  it('puts the photographs of a rejected record in the bin, and takes them out when the record comes back', () => {
    google.post(record({}, [photo]))
    const id = only()
    google.asAdmin('adminDecide', id, false)
    const [one] = JSON.parse(google.rows('Submissions')[0]!.photos!)
    expect(one.binned).toMatch(/^20/)
    expect([one.full, one.small].map((f) => google.files.get(f)!.trashed)).toEqual([true, true])
    const sheet = google.sheet('Submissions')
    sheet.getRange(2, sheet.rows[0]!.indexOf('state') + 1).setValue('new')
    expect(google.asAdmin('adminSubmission', id).photos[0]).toMatch(/^data:image/)
    expect([one.full, one.small].map((f) => google.files.get(f)!.trashed)).toEqual([false, false])
    expect(google.asAdmin('adminDecide', id, true, {})).toMatchObject({ published: true })
  })
  it('rejects without publishing', () => {
    google.post(record())
    google.asAdmin('adminDecide', only(), false)
    expect(google.rows('Submissions')[0]!.state).toBe('rejected')
    expect(google.seen).toEqual([])
  })
})

describe('publishing when something goes wrong', () => {
  it.each(['down', 'badkey'] as const)('keeps the approval when GitHub is %s, and sends it later', (trouble) => {
    google.post(record({}, [photo]))
    google.state.github = trouble
    expect(google.asAdmin('adminDecide', only(), true, {})).toMatchObject({ published: false, treeId: 'MLE-0002' })
    expect(google.asAdmin('adminOverview')).toMatchObject({ behind: true, fresh: [] })
    google.state.github = 'up'
    expect(google.asAdmin('adminPublish')).toEqual({ published: true, problem: '' })
    expect(google.asAdmin('adminOverview')).toMatchObject({ behind: false, problem: '' })
    expect(google.store.has('photos/MLE-0002-1-s.jpg')).toBe(true)
  })
  it('starts again when the repository changed in the same second', () => {
    google.post(record())
    google.state.moveOnce = 2
    expect(google.asAdmin('adminDecide', only(), true, {})).toMatchObject({ published: true })
    expect(google.commits).toHaveLength(1)
  })
  const spoil = (row: number, column: string, value: string) => {
    const sheet = google.sheet('Trees')
    sheet.getRange(row, sheet.rows[0]!.indexOf(column) + 1).setValue(value)
  }
  it.each([['status', 'gone'], ['lat', 'north'], ['photos', '[null]'], ['photos', 'x'], ['history', '[null]'], ['id', 'MLE-18']])('leaves a tree with a mistake in its %s as it was, names it, and publishes the others', (column, value) => {
    const before = google.published().trees[0]
    spoil(2, column, value)
    google.post(record())
    expect(google.asAdmin('adminDecide', only(), true, {})).toMatchObject({ published: true, problem: expect.stringContaining('MLE-') })
    const trees = google.published().trees
    expect(trees).toHaveLength(2)
    expect(trees).toContainEqual(before)
    expect(google.asAdmin('adminOverview')).toMatchObject({ behind: false, problem: expect.stringContaining('MLE-') })
  })
  it('says that a new tree is not on the site when its photograph cannot be read, and can still hide another', () => {
    google.post(record({}, [photo]))
    google.files.delete(JSON.parse(google.rows('Submissions')[0]!.photos!)[0].full)
    expect(google.asAdmin('adminDecide', only(), true, {})).toMatchObject({ published: false, treeId: 'MLE-0002', problem: expect.stringContaining('MLE-0002') })
    expect(google.published().trees.map((t) => t.id)).toEqual(['MLE-0001'])
    expect(google.asAdmin('adminHide', 'MLE-0001', true)).toMatchObject({ published: true })
    expect(google.published().trees).toEqual([])
  })
  it('keeps a tree whose row was deleted, and never gives its number to another', () => {
    google.asAdmin('adminPublish')
    google.sheet('Trees').rows.splice(1, 1)
    google.post(record())
    expect(google.asAdmin('adminDecide', only(), true, {})).toMatchObject({ published: true, treeId: 'MLE-0002', problem: expect.stringContaining('MLE-0001') })
    expect(google.published().trees.map((t) => t.id).sort()).toEqual(['MLE-0001', 'MLE-0002'])
  })
})

describe('hiding a tree', () => {
  it('takes the tree and its photographs off the site, and puts both back', () => {
    expect(google.asAdmin('adminHide', 'MLE-0001', true)).toEqual({ published: true, problem: '' })
    expect(google.published().trees).toEqual([])
    expect(google.store.has('photos/MLE-0001-1.jpg')).toBe(false)
    expect(google.asAdmin('adminHide', 'MLE-0001', false)).toEqual({ published: true, problem: '' })
    expect(google.published().trees[0].id).toBe('MLE-0001')
    expect(google.store.has('photos/MLE-0001-1.jpg')).toBe(true)
  })
  it('never uses the number of a hidden tree again', () => {
    google.post(record())
    google.asAdmin('adminDecide', only(), true, {})
    google.asAdmin('adminHide', 'MLE-0002', true)
    google.post(record())
    expect(google.asAdmin('adminDecide', only(), true, {})).toMatchObject({ treeId: 'MLE-0003' })
  })
})

describe('bringing across the old Sheet', () => {
  it('leaves out a place on the map that is not one', () => {
    google.old.rows = [['Ref', 'Received', 'Recording', 'Where', 'Lat', 'Lng'], ['T1', '2026-09-01', 'Standing', 'Ameenee Magu', '4.17 N', '73.51']]
    google.asAdmin('importOld')
    expect(google.rows('Submissions')[0]).toMatchObject({ place: 'Ameenee Magu', lat: '', lng: '' })
    expect(google.asAdmin('adminDecide', 'old-T1', true, {})).toMatchObject({ published: true, problem: '' })
  })
  it('puts each old record in the queue once', () => {
    google.old.rows = [
      ['Ref', 'Received', 'Recording', 'Species', 'Where', 'Ward', 'Lat', 'Lng', 'Happened when', 'Photos', 'Submitter'],
      ['T1', '2026-09-01 10:00', 'Cut down', '', 'Ameenee Magu', 'henveiru', '4.17', '73.51', '2026-08', 'https://drive.google.com/open?id=1Esf-Lz2qIvaVZ0-Jj_kdABoFMVU0Fj5Z', 'Ali'],
    ]
    google.asAdmin('importOld')
    google.asAdmin('importOld')
    const rows = google.rows('Submissions')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 'old-T1', state: 'new', status: 'lost', place: 'Ameenee Magu', date: '2026-08' })
    expect(JSON.parse(rows[0]!.photos!)).toEqual([{ full: '1Esf-Lz2qIvaVZ0-Jj_kdABoFMVU0Fj5Z', small: '' }])
  })
})

describe('the number of a tree', () => {
  it.each([
    ['its ward', { ward: 'hulhumale' }, 'HML-0001'],
    ['its ward', { ward: 'villimale' }, 'VIL-0001'],
    ['its ward', { ward: 'maafannu' }, 'MLE-0002'],
    ['the pin, when no ward is chosen', { ward: '', pin: { lat: 4.2115, lng: 73.54 } }, 'HML-0001'],
    ['the pin, when no ward is chosen', { ward: '', pin: { lat: 4.173, lng: 73.485 } }, 'VIL-0001'],
    ['the pin, when no ward is chosen', { ward: '', pin: { lat: 4.1755, lng: 73.5093 } }, 'MLE-0002'],
    ['the airport, which counts with Male’', { ward: '', pin: { lat: 4.205, lng: 73.53 } }, 'MLE-0002'],
    ['neither', { ward: '', pin: null }, 'MLE-0002'],
    ['its ward and not the pin', { ward: 'galolhu', pin: { lat: 4.2115, lng: 73.54 } }, 'MLE-0002'],
  ])('comes from %s', (_, from, id) => {
    google.post(record(from))
    expect(google.asAdmin('adminDecide', only(), true, {})).toMatchObject({ published: true, treeId: id })
    expect(google.published().trees.map((t) => t.id)).toContain(id)
  })
  it('counts up from 1 in each place', () => {
    const ids = ['hulhumale', 'galolhu', 'hulhumale', 'villimale', 'galolhu'].map((ward) => {
      google.post(record({ ward }))
      return google.asAdmin('adminDecide', only(), true, {}).treeId
    })
    expect(ids).toEqual(['HML-0001', 'MLE-0002', 'HML-0002', 'VIL-0001', 'MLE-0003'])
  })
})

describe('the photo store', () => {
  const approve = () => {
    google.post(record({}, [photo]))
    return google.asAdmin('adminDecide', only(), true, {})
  }
  it('gets the photographs, and GitHub does not', () => {
    expect(approve()).toMatchObject({ published: true, problem: '' })
    expect([...google.store.keys()].filter((k) => k.includes('0002'))).toEqual(['photos/MLE-0002-1.jpg', 'photos/MLE-0002-1-s.jpg'])
    expect([...google.repo.keys()].filter((k) => k.includes('photos'))).toEqual([])
  })
  it.each(['down', 'nokey', 'badkey'])('publishes nothing when it cannot take them (%s), and does so later', (why) => {
    if (why === 'down') google.state.store = 'down'
    else if (why === 'nokey') google.props.delete('PHOTO_KEY')
    else google.props.set('PHOTO_KEY', 'wrong')
    expect(approve()).toMatchObject({ published: false, treeId: 'MLE-0002' })
    expect(google.commits).toEqual([])
    google.state.store = 'up'
    google.props.set('PHOTO_KEY', 'photo-key')
    expect(google.asAdmin('adminPublish')).toEqual({ published: true, problem: '' })
    expect(google.store.has('photos/MLE-0002-1.jpg')).toBe(true)
  })
  it('deletes the photographs of a hidden tree, also when that fails the first time', () => {
    google.state.store = 'down'
    expect(google.asAdmin('adminHide', 'MLE-0001', true)).toMatchObject({ published: true, problem: expect.stringContaining('could not be deleted') })
    expect(google.published().trees).toEqual([])
    expect(google.store.size).toBe(2)
    google.state.store = 'up'
    expect(google.asAdmin('adminPublish')).toEqual({ published: true, problem: '' })
    expect(google.store.size).toBe(0)
  })
  it('keeps the photographs of a tree that is shown again before they were deleted', () => {
    google.state.store = 'down'
    google.asAdmin('adminHide', 'MLE-0001', true)
    google.state.store = 'up'
    expect(google.asAdmin('adminHide', 'MLE-0001', false)).toEqual({ published: true, problem: '' })
    expect(google.store.size).toBe(2)
    expect(google.props.has('PHOTO_DROPS')).toBe(false)
  })
})

describe('another island', () => {
  const island = {
    name: { en: 'Test Island' }, repository: 'someone/Test-Island', address: 'https://someone.github.io/Test-Island/', photos: 'https://photos.example',
    code: 'TST', otherCodes: [], wards: [],
  }
  const other = () => {
    const google = makeGoogle({ repository: island.repository, island: island as never, register: '{"version":1,"updated":"","trees":[]}' })
    google.asAdmin('setup')
    google.props.set('GITHUB_TOKEN', 'key')
    google.props.set('PHOTO_KEY', 'photo-key')
    return google
  }
  it('uses its own name, numbers, repository and photographs', () => {
    const google = other()
    // the pin is in Male’, and so is the ward
    google.post(record({ ward: 'hulhumale' }, [photo]))
    const [sent] = google.rows('Submissions')
    expect(sent.ward).toBe('')
    expect(google.asAdmin('adminDecide', sent.id, true, {})).toEqual({ published: true, problem: '', treeId: 'TST-0001' })
    expect(google.published().trees.map((t) => t.id)).toEqual(['TST-0001'])
    expect(google.stored).toEqual(['put photos/TST-0001-1.jpg', 'put photos/TST-0001-1-s.jpg'])
    expect(google.asAdmin('adminOverview')).toMatchObject({ island: 'Test Island', wards: [] })
    google.asAdmin('invite_', { email: google.admin, owner: true }, 'Aisha', 'aisha@example.com')
    expect(google.mail.at(-1)!.body).toContain('Last Trees of Test Island')
    expect(google.mail.at(-1)!.body).toContain('https://someone.github.io/Test-Island/review/in')
  })
  it('is not set up before it says which repository is its own', () => {
    const google = makeGoogle()
    google.props.delete('REPO')
    expect(() => google.asAdmin('setup')).toThrow('REPO')
    expect(google.props.has('SHEET_ID')).toBe(false)
  })
})

describe('the settings in island.json', () => {
  /** Each request to a script starts afresh. */
  const forget = (google: ReturnType<typeof makeGoogle>) => {
    google.asAdmin('eval', 'SETTINGS = null')
    google.cache.delete('island')
  }
  it('still finds the first register, which was set up before REPO was a setting', () => {
    const google = makeGoogle()
    google.asAdmin('setup')
    google.props.delete('REPO')
    forget(google)
    google.post(record({}))
    expect(google.rows('Submissions')[0]).toMatchObject({ ward: 'galolhu' })
  })
  it('knows a ward that was added since it last looked, and looks at most once a minute', () => {
    const google = makeGoogle()
    google.asAdmin('setup')
    const island = JSON.parse(google.repo.get('island.json')!.toString())
    google.post(record({ ward: 'nowhere' }))
    island.wards.push({ id: 'north', en: 'North' })
    google.repo.set('island.json', Buffer.from(JSON.stringify(island)))
    google.post(record({ ward: 'north' }))
    google.cache.delete('ward')
    google.post(record({ ward: 'north' }))
    expect(google.rows('Submissions').map((row) => row.ward)).toEqual(['', '', 'north'])
  })
  it('still takes records while GitHub does not answer', () => {
    const google = makeGoogle()
    google.asAdmin('setup')
    forget(google)
    google.state.github = 'down'
    expect(google.post(record({}))).toEqual({ ok: true })
    expect(google.rows('Submissions')[0]).toMatchObject({ ward: 'galolhu' })
  })
})
