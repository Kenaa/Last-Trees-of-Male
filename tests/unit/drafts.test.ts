import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { dropDraft, emptyDraft, openDraft, writeDraft, type About, type Draft } from '../../src/lib/draft'
import { store } from '../../src/lib/store'

const about = (from: Partial<About> = {}): About => ({ change: '', osm: '', pin: null, ...from })
const photo = { id: 'p', full: new ArrayBuffer(1), thumb: new ArrayBuffer(1) }
const banyan = emptyDraft({ photos: [photo], notes: 'by the school', name: 'Aisha', email: 'a@b.mv' })

describe('unfinished records', () => {
  afterEach(async () => (await store()).clear('draft'))

  it('keeps one for each tree', async () => {
    await writeDraft(banyan)
    const change = await openDraft(about({ change: 'MLE-0001' }))
    expect(change).toMatchObject({ resumed: false, draft: { change: 'MLE-0001', photos: [], notes: '' } })
    await writeDraft({ ...change.draft, notes: 'gone' })
    const mapped = await openDraft(about({ osm: 'n1', pin: { lat: 4, lng: 73 } }))
    expect(mapped).toMatchObject({ resumed: false, draft: { osm: 'n1', pin: { lat: 4, lng: 73 }, photos: [] } })
    await writeDraft(mapped.draft)

    expect(await openDraft(about())).toMatchObject({ resumed: true, draft: { id: banyan.id, notes: 'by the school', photos: [{ id: 'p' }] } })
    expect(await openDraft(about({ change: 'MLE-0001' }))).toMatchObject({ resumed: true, draft: { id: change.draft.id, notes: 'gone' } })
  })

  it('starts each one with the name and email that were written last', async () => {
    await writeDraft(banyan)
    expect((await openDraft(about({ change: 'MLE-0001' }))).draft).toMatchObject({ name: 'Aisha', email: 'a@b.mv' })
    await dropDraft(banyan)
    const next = await openDraft(about())
    expect(next).toMatchObject({ resumed: false, draft: { name: 'Aisha', email: 'a@b.mv', photos: [], notes: '', consent: false } })
    expect(next.draft.id).not.toBe(banyan.id)
  })

  it('finds a record that was started from the map, but not one that was only looked at', async () => {
    const pin = { lat: 4, lng: 73 }
    await writeDraft(emptyDraft({ osm: 'n1', pin }))
    expect(await openDraft(about())).toMatchObject({ resumed: false, draft: { osm: '', pin: null } })
    await writeDraft(emptyDraft({ osm: 'n2', pin, notes: 'old and tall' }))
    expect(await openDraft(about())).toMatchObject({ resumed: true, draft: { osm: 'n2', notes: 'old and tall' } })
  })

  it('asks for permission again when the words have changed since', async () => {
    await writeDraft({ ...banyan, consent: true })
    expect((await openDraft(about())).draft.consent).toBe(true)
    await writeDraft({ ...banyan, consent: true, terms: undefined })
    expect((await openDraft(about())).draft).toMatchObject({ consent: false, terms: 2 })
  })
  it('forgets the "standing" that an earlier version chose by itself', async () => {
    await writeDraft(emptyDraft({ status: 'standing' }))
    expect((await openDraft(about())).draft.status).toBe('')
    await writeDraft({ ...banyan, status: 'standing' })
    expect((await openDraft(about())).draft.status).toBe('standing')
  })

  it.each<[string, Partial<Draft>, Partial<About>]>([
    ['a new tree', {}, {}],
    ['a change', { change: 'MLE-0001' }, { change: 'MLE-0001' }],
  ])('still opens %s that an earlier version kept', async (_, from, link) => {
    const old = { ...banyan, ...from }
    await (await store()).put('draft', old, 'current')
    expect(await openDraft(about({ osm: 'n1' }))).toMatchObject({ resumed: false, draft: { name: 'Aisha', photos: [] } })
    expect(await openDraft(about(link))).toMatchObject({ resumed: true, draft: { id: old.id, notes: 'by the school' } })
    expect(await (await store()).get('draft', 'current')).toBeUndefined()
  })
})
