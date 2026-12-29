import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { CodeField } from '../components/CodeField'
import { Check, ErrorText, TextField } from '../components/Fields'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { Loading, PageHeadBack } from '../components/Shell'
import { useToast } from '../components/Toast'
import { TreeMark } from '../components/TreeMark'
import { ISLAND_NAME, photoAt } from '../config'
import { useLanguage } from '../i18n'
import { explain, REJECTIONS } from '../i18n/review'
import { dateParts, formatDate, formatStamp, splitPlace } from '../lib/format'
import { useBack, usePage } from '../lib/hooks'
import {
  call, dealtWith, enter, isEmail, leave, loadRecord, loadThumbs, openedRecord, readEdit, refresh, rejectMany, sendCode, thumbs, useModerate, writeEdit,
  type Edit, type Fields, type People, type Published, type PublishedRow, type Result, type Sent, type WaitingRecord,
} from '../lib/moderate'
import { speciesOf, speciesOptions } from '../lib/register'
import { REASONS, STATUSES, type Reason, type Status, type Tree, type Ward } from '../lib/types'
import { WARDS, wardName } from '../lib/wards'

const MapView = lazy(() => import('../components/MapView'))

/** Everything a moderator does. The Google script checks who is asking each time, whatever these pages show. */
export default function ReviewPages() {
  const { session } = useModerate()
  return (
    <Routes>
      <Route path="in" element={session ? <Navigate replace to="/review" /> : <SignIn />} />
      {session ? (
        <>
          <Route index element={<List />} />
          <Route path="people" element={<PeoplePage owner={session.owner} />} />
          <Route path="record/:id" element={<OneRecord>{(sent) => <Record sent={sent} />}</OneRecord>} />
          <Route path="record/:id/edit" element={<OneRecord>{(sent) => <EditRecord sent={sent} />}</OneRecord>} />
          <Route path="record/:id/reject" element={<OneRecord>{(sent) => <Reject sent={sent} />}</OneRecord>} />
          <Route path="tree/:id" element={<OneTree key="see">{(tree, reload) => <PublishedTree tree={tree} reload={reload} owner={session.owner} />}</OneTree>} />
          {session.owner && <Route path="tree/:id/edit" element={<OneTree key="edit">{(tree) => <CorrectTree tree={tree} />}</OneTree>} />}
        </>
      ) : null}
      <Route path="*" element={<Navigate replace to={session ? '/review' : '/review/in'} />} />
    </Routes>
  )
}

/* ---------- signing in ---------- */

function SignIn() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const navigate = useNavigate()
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (step === 'code') field.current?.focus()
  }, [step])

  const send = async (again = false) => {
    setBusy(true)
    const answer = await sendCode(email, again)
    setBusy(false)
    setError(answer.ok ? '' : explain(answer.error))
    // the field reads its error out
    if (!answer.ok) document.getElementById(step)?.focus()
    return answer.ok
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (step === 'email') {
      if (!isEmail(email)) {
        setError('Write your full email address.')
        return document.getElementById('email')?.focus()
      }
      if (await send()) setStep('code')
      return
    }
    if (code.length !== 6) {
      setError('Write all six digits.')
      return field.current?.focus()
    }
    setBusy(true)
    const answer = await enter(email, code)
    setBusy(false)
    if (answer.ok) navigate('/review', { replace: true })
    else {
      setError(explain(answer.error))
      field.current?.focus()
    }
  }

  return (
    <Page from="/about" title={step === 'email' ? 'Moderator sign in' : 'Enter your code'}>
      <form noValidate onSubmit={submit} className="flex flex-1 flex-col gap-4 px-4 pt-1">
        {step === 'email' ? (
          <>
            <p className="m-0">For people who check new records before they are published. Use the email address you were invited with.</p>
            <TextField id="email" type="email" label="Email" value={email} onChange={setEmail} autoComplete="email" max={120} error={error || undefined} />
            <p className="m-0">Not a moderator yet? <Link to="/moderators" className="btn-text">Offer to help</Link></p>
          </>
        ) : (
          <>
            <p className="m-0" role="status">If <b className="[overflow-wrap:anywhere]">{email.trim()}</b> belongs to a moderator, a code is on its way to it. It works for 10 minutes. Look in the spam folder too. If nothing comes, try again in a few hours, or on a device where you were signed in before.</p>
            <CodeField ref={field} id="code" label="Six-digit code" value={code} onChange={(now) => (setCode(now), setError(''))} error={error || undefined} />
            <div className="flex flex-wrap gap-x-6">
              <button type="button" className="btn-text" onClick={() => !busy && void send(true).then((ok) => ok && (setCode(''), toast('Another code is on its way')))}>Send another code</button>
              <button type="button" className="btn-text" onClick={() => (setStep('email'), setCode(''), setError(''))}>Use another address</button>
            </div>
          </>
        )}
        <Foot bar>
          {step === 'code' && <p className="m-0 text-center text-base text-muted">You stay signed in on this device for 30 days.</p>}
          <button type="submit" className="btn-main btn-end" aria-disabled={busy}>{busy ? 'One moment…' : step === 'email' ? 'Send me a code' : 'Sign in'}</button>
        </Foot>
      </form>
    </Page>
  )
}

/* ---------- the list ---------- */

function List() {
  const { overview } = useModerate()
  const [params, set] = useSearchParams()
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const load = useCallback(() => {
    setError('')
    void refresh().then((problem) => problem && setError(problem))
  }, [])
  useEffect(load, [load])
  const tab = params.get('tab') ?? 'new'
  const people = (
    <Link to="/review/people" aria-label={overview?.owner ? 'Moderators and activity' : 'Activity'} className="round relative">
      <Icon name="people" />
      {overview && overview.volunteers > 0 && (
        <span className="absolute -end-1 -top-1 flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-action px-1 text-[0.8125rem] leading-none font-extrabold text-on-action">
          {overview.volunteers}<span className="sr-only"> offered to help</span>
        </span>
      )}
    </Link>
  )
  const publish = async () => {
    setSending(true)
    const answer = await call<Result>('publish')
    await refresh()
    setSending(false)
    if (!answer.ok) setError(answer.error)
  }
  return (
    <Page from="/about" title="To review" end={people}>
      {overview && (overview.behind || overview.problem) && (
        <div className="mx-4 mb-3 flex flex-col gap-2 rounded-(--r-panel) border-2 border-warn bg-card p-4">
          <p className="m-0 text-lg font-bold">{overview.behind ? 'Some changes are not on the site yet' : 'Something in the Sheet needs to be put right'}</p>
          <p className="m-0">{overview.problem || 'They are saved, so nothing is lost. If this stays for more than a few minutes, send them again.'}</p>
          <button type="button" className="btn btn-fit bg-soft" aria-disabled={sending} onClick={() => !sending && void publish()}>{sending ? 'Sending…' : overview.behind ? 'Send them again' : 'Check again'}</button>
        </div>
      )}
      {overview && (
        <div className="chips pt-1">
          {([['new', 'New', overview.fresh.length], ['changes', 'Changes', overview.changes.length], ['published', 'Published', overview.trees.filter((x) => !x.hidden).length]] as const).map(([id, label, n]) => (
            <button key={id} type="button" className="chip" aria-pressed={tab === id} onClick={() => set(id === 'new' ? {} : { tab: id }, { replace: true })}>{label} <span className="font-medium">{n}</span></button>
          ))}
        </div>
      )}
      <section className="mt-3 flex-1 rounded-[var(--r-sheet)] bg-card px-4 pt-3 pb-8 side:mx-4 side:mb-4 side:flex-none side:rounded-(--r-panel) side:pb-3">
        {error && (
          <div role="alert" className="flex flex-col items-start gap-3 py-3">
            <ErrorText>{explain(error)}</ErrorText>
            <button type="button" className="chip bg-soft" onClick={load}>Try again</button>
          </div>
        )}
        {!overview ? !error && <Loading /> : tab === 'published' ? <PublishedList trees={overview.trees} /> : <WaitingList key={tab} owner={overview.owner} rows={tab === 'changes' ? overview.changes : overview.fresh} />}
      </section>
    </Page>
  )
}

function WaitingList({ rows, owner }: { rows: WaitingRecord[]; owner: boolean }) {
  const [, seen] = useState(0)
  const wanted = rows.filter((s) => s.photos).map((s) => s.id).join(' ')
  useEffect(() => {
    const left = new AbortController()
    if (wanted) void loadThumbs(wanted.split(' '), () => seen((n) => n + 1), left.signal)
    return () => left.abort()
  }, [wanted])
  const [picked, setPicked] = useState<string[] | null>(null)
  if (picked && rows.length) return <RejectMany rows={rows} picked={picked} setPicked={setPicked} />
  if (!rows.length) return <p className="m-0 py-8 text-center">Nothing is waiting here.</p>
  return (
    <>
      <ul className="m-0 list-none p-0">
        {rows.map((s) => (
          <li key={s.id}>
            <Link to={`/review/record/${s.id}`} className="press -mx-2 grid grid-cols-[72px_minmax(0,1fr)_20px] items-center gap-x-3.5 rounded-(--r-field) px-2 py-2 text-ink no-underline">
              <WaitingRow of={s} />
              <Forward />
            </Link>
          </li>
        ))}
      </ul>
      {owner && rows.length > 1 && <button type="button" className="btn btn-fit mt-3 bg-soft" onClick={() => setPicked([])}>Reject several</button>}
    </>
  )
}

function WaitingRow({ of: s }: { of: WaitingRecord }) {
  const { t } = useLanguage()
  return (
    <>
      {thumbs.get(s.id) ? (
        <img src={thumbs.get(s.id)} alt="" className="size-18 rounded-(--r-field) object-cover" />
      ) : (
        <span className="flex size-18 items-center justify-center rounded-(--r-field) bg-soft"><TreeMark status={s.status} /></span>
      )}
      <span className="flex min-w-0 flex-col leading-snug [overflow-wrap:anywhere]">
        <span dir="auto" className="text-lg font-bold">{splitPlace(s.place).street || 'No street written'}</span>
        <span dir="auto" className="text-base">{[s.treeId, nameOf(s.species, s.speciesText), t(`status.${s.status}`).toLowerCase()].filter(Boolean).join(', ')}</span>
        <span className="text-base text-muted">{formatStamp(s.received)}</span>
        {s.near && <span className="text-base font-bold text-warn-text">May already be recorded</span>}
      </span>
    </>
  )
}

/** For the owner, when somebody has filled the list with records that are not trees. */
function RejectMany({ rows, picked, setPicked }: { rows: WaitingRecord[]; picked: string[]; setPicked: (now: string[] | null) => void }) {
  const [why, setWhy] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const toast = useToast()
  const chosen = rows.filter((s) => picked.includes(s.id)).map((s) => s.id)
  const all = chosen.length === rows.length
  const reject = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!chosen.length) return setError('none')
    if (!why) return setError('why')
    setBusy(true)
    const problem = await rejectMany(chosen, why)
    await refresh()
    setBusy(false)
    if (problem) return setError(problem)
    setPicked(null)
    toast(`${chosen.length} rejected. Nothing was published.`)
  }
  return (
    <form noValidate onSubmit={reject} className="flex flex-col gap-4">
      <button type="button" className="btn btn-fit bg-soft" onClick={() => setPicked(all ? [] : rows.map((s) => s.id))}>{all ? 'Choose none' : `Choose all ${rows.length}`}</button>
      <ul className="m-0 list-none p-0">
        {rows.map((s) => (
          <li key={s.id}>
            <label className="grid cursor-pointer grid-cols-[72px_minmax(0,1fr)_24px] items-center gap-x-3.5 py-2">
              <WaitingRow of={s} />
              <input type="checkbox" className="tick size-6 rounded-md" checked={picked.includes(s.id)} onChange={(e) => (setPicked(e.target.checked ? [...picked, s.id] : picked.filter((id) => id !== s.id)), setError(''))} />
            </label>
          </li>
        ))}
      </ul>
      <Picker label="Why?" value={why} placeholder="Choose a reason" onChange={(id) => (setWhy(id), setError(''))} options={REJECTIONS.map(([id, name]) => ({ id, name }))} />
      <div role="alert">{error && <ErrorText>{error === 'none' ? 'Choose at least one record.' : explain(error)}</ErrorText>}</div>
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" className="btn bg-soft" onClick={() => setPicked(null)}>Cancel</button>
        <button type="submit" className="btn btn-warn" aria-disabled={busy}>{busy ? 'Rejecting…' : `Reject ${chosen.length || ''}`.trim()}</button>
      </div>
    </form>
  )
}

function PublishedList({ trees }: { trees: PublishedRow[] }) {
  const { t } = useLanguage()
  const [q, setQ] = useState('')
  const words = q.trim().toLowerCase()
  const found = trees.filter((x) => `${x.id} ${x.place} ${nameOf(x.species, x.calledLocally)}`.toLowerCase().includes(words))
  return (
    <>
      <input type="search" aria-label="Search published trees" placeholder="Search by tree, street or number" value={q} onChange={(e) => setQ(e.target.value)} className="field mb-2 h-13" />
      <ul className="m-0 list-none p-0">
        {found.slice(0, 200).map((x) => (
          <li key={x.id}>
            <Link to={`/review/tree/${x.id}`} className="press -mx-2 grid min-h-[4.375rem] grid-cols-[40px_minmax(0,1fr)_auto_20px] items-center gap-x-3 rounded-(--r-field) px-2 py-1.5 text-ink no-underline">
              <TreeMark status={x.status} />
              <span className="flex min-w-0 flex-col leading-snug [overflow-wrap:anywhere]">
                <span dir="auto" className="text-lg font-bold">{nameOf(x.species, x.calledLocally)}</span>
                <span dir="auto" className="text-base text-muted">{[splitPlace(x.place).street, x.id].filter(Boolean).join(', ')}</span>
              </span>
              <span className="text-base font-bold">{x.hidden ? 'Hidden' : x.status === 'standing' ? '' : t(`status.${x.status}`)}</span>
              <Forward />
            </Link>
          </li>
        ))}
      </ul>
      {!found.length && <p className="m-0 py-6 text-center">No trees match.</p>}
      {found.length > 200 && <p className="m-0 py-3 text-center">The first 200 are shown. Search to find the others.</p>}
    </>
  )
}

/* ---------- one new record ---------- */

/** Loads a record, or says why it cannot be shown. */
function OneRecord({ children }: { children: (sent: Sent) => ReactNode }) {
  const { id = '' } = useParams()
  const [sent, setSent] = useState(() => openedRecord(id))
  const [error, setError] = useState('')
  const load = useCallback(() => {
    if (openedRecord(id)) return
    setError('')
    void loadRecord(id).then((answer) => (answer.ok ? setSent(answer.record) : setError(answer.error)))
  }, [id])
  useEffect(load, [load])
  if (sent) return children(sent)
  return error ? <Trouble error={error} retry={load} /> : <Page from="/review" title="New record"><Loading /></Page>
}

function Trouble({ error, retry }: { error: string; retry: () => void }) {
  const over = error === 'decided' || error === 'gone'
  return (
    <Page from="/review" title={over ? 'Already dealt with' : 'Could not be opened'}>
      <div role="alert" className="flex flex-col gap-4 px-4 pt-1">
        <p className="m-0">{explain(error)}</p>
        {over ? <Link replace to="/review" className="btn-main btn-fit no-underline">Back to the list</Link> : <button type="button" className="btn-main btn-fit" onClick={retry}>Try again</button>}
      </div>
    </Page>
  )
}

function Record({ sent }: { sent: Sent }) {
  const { t } = useLanguage()
  const [edit, setEdit] = useState<Edit>(() => readEdit(sent.id))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const toast = useToast()
  const s = { ...sent, privateLand: isPrivate(sent), ...edit }
  const place = s.place || sent.tree?.place || ''
  const { street, detail } = splitPlace(place)
  const species = s.species || (sent.tree?.species ?? '')
  const heading = usePage(`${nameOf(species, s.speciesText)}, ${street}`)
  const changed = Object.keys(edit).some((key) => key !== 'verified' && key !== 'keepPin')

  const mark = (part: Edit) => {
    const next = { ...edit, ...part }
    setEdit(next)
    writeEdit(sent.id, next)
  }
  const tree = sent.tree
  const wardOf = (x: { ward?: Ward | ''; island?: string }) => x.island || (x.ward ? wardName(x.ward, 'en') : '')
  // an older script leaves the species, the place and the pin of a published tree as they are
  const newer = tree?.lat !== undefined ? tree : null
  const moved = newer?.lat && sent.lat ? metres(newer as { lat: string; lng: string }, sent) : 0
  const pairs: [string, string, string][] = newer
    ? ([
        ['Species', nameOf(newer.species, newer.speciesText), s.species || (!newer.species && s.speciesText) ? nameOf(s.species, s.speciesText) : ''],
        ['Street', newer.place, s.place],
        ['Ward or island', wardOf(newer), wardOf(s)],
      ] as [string, string, string][]).filter(([, was, now]) => now && now !== was)
    : []

  const approve = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    const answer = await call<Result>('approve', { id: sent.id, edit })
    setBusy(false)
    if (!answer.ok) return setError(answer.error)
    dealtWith(sent.id)
    navigate('/review', { replace: true })
    toast(answer.published ? `${answer.treeId} approved. It is on the site in a few minutes.` : `${answer.treeId} approved. It is not on the site yet.`)
  }
  return (
    <article data-card-page className="mx-auto flex min-h-dvh max-w-2xl flex-col bg-card">
      <Top label={sent.kind === 'change' ? `A change to ${sent.treeId}` : 'A new tree'}>
        {sent.photos.length ? <Photographs photos={sent.photos} /> : <Where status={s.status} lat={sent.lat} lng={sent.lng} className="h-full" />}
      </Top>
      <Sheet>
        <Names ref={heading} status={s.status} species={species} other={s.speciesText} />
        <Place street={street} rest={[detail, s.ward ? wardName(s.ward, 'en') : s.island]} />
        {tree && (
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-(--r-panel) bg-soft p-4 [overflow-wrap:anywhere]">
            <Pair name="On the site now">{t(`status.${tree.status}`)}</Pair>
            <Forward />
            <Pair name="After approval">{t(`status.${s.status}`)}</Pair>
            {pairs.map(([name, was, now]) => (
              <Fragment key={name}>
                <Pair name={name}>{was || 'Not given'}</Pair>
                <Forward />
                <Pair name={`New ${name.toLowerCase()}`}>{now}</Pair>
              </Fragment>
            ))}
          </div>
        )}
        {newer?.species && !s.species && s.speciesText && <p className="m-0">The sender calls this tree <b dir="auto">{s.speciesText}</b>. The species stays as it is, unless you choose another under Edit.</p>}
        {moved > 0 && (
          <Check id="keep-pin" checked={edit.keepPin === true} onChange={(keepPin) => mark({ keepPin })}>The sender moved the pin {moved} m. Keep it where it is now.</Check>
        )}
        {sent.kind === 'new' && sent.nearby.length > 0 && (
          <div className="flex flex-col items-start gap-2 rounded-(--r-panel) border-2 border-warn p-4">
            <p className="m-0 text-lg font-bold">This tree may already be recorded</p>
            {sent.nearby.map((near, i) =>
              near.id === 'Waiting' ? (
                <p key={i} className="m-0">Another record that is waiting{near.place && `, ${near.place},`} is {near.metres} m away.</p>
              ) : (
                <Link key={i} to={`/review/tree/${near.id}`} className="inline-flex min-h-11 items-center text-ink">{[near.id, splitPlace(near.place).street].filter(Boolean).join(', ')}, {near.metres} m away</Link>
              ),
            )}
          </div>
        )}
        {s.notes && <p dir="auto" className="m-0 text-lg whitespace-pre-line [overflow-wrap:anywhere]">{s.notes}</p>}
        <Facts>
          <Fact name="Status">{t(`status.${s.status}`)}</Fact>
          {s.status !== 'standing' && <Fact name="When">{formatDate(s.date, 'en') || 'Not known'}</Fact>}
          {s.status !== 'standing' && <Fact name="Why">{t(`reason.${s.reason || 'unknown'}`)}</Fact>}
          <Fact name="Received">{formatStamp(sent.received)}</Fact>
          <Fact name="Credit">{s.name || 'No name given'}</Fact>
          {sent.photos.length > 0 && <Fact name="People in the photos">{sent.people === 'blurred' ? 'None, says the sender' : sent.people ? 'None, or they agreed' : 'Not confirmed'}</Fact>}
          {s.privateLand && <Fact name="Private land">Yes</Fact>}
          {sent.email && <Fact wide name="Email. Only you see this.">{sent.email}</Fact>}
        </Facts>
        {changed && <p className="m-0 font-bold">You corrected this record. The corrections are published when you approve it.</p>}
        {sent.photos.length > 0 && (
          <section>
            <h2 className="m-0 mb-2 text-xl font-extrabold">Where it is</h2>
            <Where status={s.status} lat={sent.lat} lng={sent.lng} className="h-44 overflow-hidden rounded-(--r-panel)" />
          </section>
        )}
        <Verified
          checked={edit.verified === true}
          onChange={(verified) => mark({ verified })}
        />
        <Foot card>
          <div role="alert">{error && <ErrorText>{explain(error)}</ErrorText>}</div>
          <div className="grid grid-cols-[1fr_1fr_1.5fr] gap-2.5">
            <Link to={`/review/record/${sent.id}/reject`} className="btn bg-soft px-2 text-ink no-underline">Reject</Link>
            <Link to={`/review/record/${sent.id}/edit`} className="btn flip bg-soft px-2 text-ink no-underline">Edit</Link>
            <button type="button" className="btn-main px-2" aria-disabled={busy} onClick={() => void approve()}>{busy ? 'Approving…' : 'Approve'}</button>
          </div>
        </Foot>
      </Sheet>
    </article>
  )
}

function Reject({ sent }: { sent: Sent }) {
  const [why, setWhy] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const toast = useToast()
  const reject = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!why) return setError('why')
    setBusy(true)
    const answer = await call('reject', { id: sent.id, why, note })
    setBusy(false)
    if (!answer.ok) return setError(answer.error)
    dealtWith(sent.id)
    navigate('/review', { replace: true })
    toast('Rejected. It was not published.')
  }
  return (
    <Page from={`/review/record/${sent.id}`} title="Reject this record?" noBar>
      <form noValidate onSubmit={reject} className="flex flex-1 flex-col gap-4 px-4 pt-1">
        <p className="m-0"><b dir="auto">{splitPlace(sent.place).street || sent.tree?.place || 'No street written'}</b>, {nameOf(sent.species, sent.speciesText)}. It will not be published. The photographs are deleted for good after 30 days. Until then the owner can put a mistake right.</p>
        <fieldset aria-describedby="why-error" className="m-0 border-0 p-0">
          <legend className="mb-1.5 p-0 text-lg font-bold">Why?</legend>
          <div className="panel flex flex-col py-1.5">
            {REJECTIONS.map(([id, label]) => (
              <label key={id} className="grid min-h-12 cursor-pointer grid-cols-[24px_minmax(0,1fr)] items-center gap-x-3.5 text-lg">
                <input type="radio" name="why" className="dot size-6" checked={why === id} onChange={() => (setWhy(id), setError(''))} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <TextField id="note" label="Note" hint="Optional. Only moderators see it." value={note} onChange={setNote} max={300} />
        <Foot>
          <div role="alert" id="why-error">{error && <ErrorText>{explain(error)}</ErrorText>}</div>
          <button type="submit" className="btn btn-warn btn-end" aria-disabled={busy}>{busy ? 'Rejecting…' : 'Reject'}</button>
        </Foot>
      </form>
    </Page>
  )
}

const fieldsOf = (from: Fields): Fields => {
  const { status, date, reason, place, ward, island, species, speciesText, notes, name, privateLand } = from
  return { status, date, reason, place, ward, island, species, speciesText, notes, name, privateLand }
}
/** A change to a tree that is on private land leaves it there, unless somebody takes the tick away. */
const isPrivate = (sent: Sent): Fields['privateLand'] => sent.privateLand || sent.tree?.privateLand || ''
/** Only what is different, so that the rest stays as it is in the Sheet. */
function differences(was: Fields, now: Fields): Partial<Fields> {
  return Object.fromEntries(Object.entries(now).filter(([key, value]) => value !== was[key as keyof Fields]))
}

function EditRecord({ sent }: { sent: Sent }) {
  const was = { ...fieldsOf(sent), privateLand: isPrivate(sent) }
  const [{ verified, keepPin, ...kept }] = useState(() => readEdit(sent.id))
  const navigate = useNavigate()
  const toast = useToast()
  return (
    <Page from={`/review/record/${sent.id}`} title="Edit before publishing" noBar>
      <FieldsForm
        first={{ ...was, ...kept }}
        change={sent.kind === 'change' && (sent.tree?.lat === undefined ? 'old' : 'new')}
        button="Save"
        onSave={(now) => {
          writeEdit(sent.id, { ...differences(was, now), ...(verified ? { verified } : {}), ...(keepPin ? { keepPin } : {}) })
          navigate(`/review/record/${sent.id}`, { replace: true })
          toast('Saved. Not published yet.')
        }}
      />
    </Page>
  )
}

type FormProps = {
  first: Fields
  /** A change is added to a tree that is already there. An old script cannot change where that tree is. */
  change?: false | 'old' | 'new'
  button: string
  children?: ReactNode
  /** Returns the error, if there is one. */
  onSave: (now: Fields) => void | Promise<string | undefined>
}
function FieldsForm({ first, change, button, children, onSave }: FormProps) {
  const { t } = useLanguage()
  const [v, setV] = useState(first)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (part: Partial<Fields>) => setV((now) => ({ ...now, ...part }))
  const badDate = Boolean(v.date.trim()) && !dateParts(v.date.trim())
  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (v.status !== 'standing' && badDate) {
      setError('date')
      return document.getElementById('date')?.focus()
    }
    setBusy(true)
    const problem = await onSave({ ...v, date: v.status === 'standing' ? '' : v.date.trim(), reason: v.status === 'standing' ? '' : v.reason, ward: v.island.trim() ? '' : v.ward })
    setBusy(false)
    setError(problem ?? '')
  }
  return (
    <form noValidate onSubmit={save} className="flex flex-1 flex-col gap-4 px-4 pt-1">
      {change === 'new' && <p className="m-0">What you leave empty stays as it is on the site.</p>}
      <Picker label="Status" value={v.status} onChange={(id) => set({ status: id as Status })} options={STATUSES.map((id) => ({ id, name: t(`status.${id}`) }))} />
      {v.status !== 'standing' && (
        <>
          <TextField id="date" label="When it happened" hint="2026, 2026-07 or 2026-07-08. Leave empty if nobody knows." value={v.date} onChange={(date) => set({ date })} max={10} exact error={error === 'date' ? explain(error) : undefined} />
          <Picker label="Why" value={v.reason || 'unknown'} onChange={(id) => set({ reason: id as Reason })} options={REASONS.map((id) => ({ id, name: t(`reason.${id}`) }))} />
        </>
      )}
      {change !== 'old' && (
        <>
          <TextField id="place" label="Street or landmark" value={v.place} onChange={(place) => set({ place })} />
          {WARDS.length > 0 && <Picker label="Ward" value={v.ward || 'none'} onChange={(id) => set({ ward: id === 'none' ? '' : id })} options={[{ id: 'none', name: 'Not given' }, ...WARDS.map(({ id, en }) => ({ id, name: en }))]} />}
          <TextField id="island" label={`Island, if it is not in ${ISLAND_NAME}`} value={v.island} onChange={(island) => set({ island })} max={80} />
        </>
      )}
      <Picker label="Species" value={v.species || 'none'} onChange={(id) => set({ species: id === 'none' ? '' : id })} options={[{ id: 'none', name: 'Not in the list, or not known' }, ...speciesOptions('en')]} />
      {!v.species && <TextField id="speciesText" label="Name given by the sender" value={v.speciesText} onChange={(speciesText) => set({ speciesText })} />}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="notes" className="text-lg font-bold">Notes</label>
        <textarea id="notes" name="notes" dir="auto" rows={4} maxLength={3000} value={v.notes} onChange={(e) => set({ notes: e.target.value })} className="field py-3" />
      </div>
      <TextField id="credit" label="Credit" hint="Shown on the site. Leave empty for no name." value={v.name} onChange={(name) => set({ name })} max={80} />
      <Check id="private" checked={v.privateLand === 'yes'} onChange={(on) => set({ privateLand: on ? 'yes' : '' })}>{t('add.private')}</Check>
      {children}
      <Foot>
        <div role="alert">{error && error !== 'date' && <ErrorText>{explain(error)}</ErrorText>}</div>
        <button type="submit" className="btn-main btn-end" aria-disabled={busy}>{busy ? 'Saving…' : button}</button>
      </Foot>
    </form>
  )
}

/* ---------- a tree that is already on the site ---------- */

function OneTree({ children }: { children: (tree: Published, reload: () => void) => ReactNode }) {
  const { id = '' } = useParams()
  const [tree, setTree] = useState<Published | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    setError('')
    void call<{ tree: Published }>('tree', { id }).then((answer) => (answer.ok ? setTree(answer.tree) : setError(answer.error)))
  }, [id])
  useEffect(() => {
    setTree(null)
    load()
  }, [load])
  if (tree) return children(tree, load)
  return error ? <Trouble error={error} retry={load} /> : <Page from="/review?tab=published" title={id}><Loading /></Page>
}

/** Everybody who reviews can look, to see whether a new record is already there. Only the owner can change it. */
function PublishedTree({ tree: x, reload, owner }: { tree: Published; reload: () => void; owner: boolean }) {
  const { t } = useLanguage()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [noPhoto, setNoPhoto] = useState(!x.photo || x.hidden)
  const toast = useToast()
  const { street, detail } = splitPlace(x.place)
  const heading = usePage(`${nameOf(x.species, x.speciesText)}, ${x.id}`)
  const hide = async (hidden: boolean) => {
    if (busy) return
    setBusy(true)
    setError('')
    const answer = await call<Result>('hide', { id: x.id, hidden })
    setBusy(false)
    if (!answer.ok) return setError(answer.error)
    setAsking(false)
    void refresh()
    reload()
    toast(!answer.published ? 'Saved. The site has not changed yet.' : hidden ? `${x.id} comes off the site in a few minutes.` : `${x.id} is back on the site in a few minutes.`)
  }
  return (
    <article data-card-page className="mx-auto flex min-h-dvh max-w-2xl flex-col bg-card">
      <Top label={x.hidden ? 'Hidden' : 'Published'}>
        {/* a photograph that was approved a moment ago is not on the site yet */}
        {noPhoto ? <Where status={x.status} lat={x.lat} lng={x.lng} className="h-full" /> : <img src={photoAt(x.photo)} alt={`${nameOf(x.species, x.speciesText)}, ${street}`} onError={() => setNoPhoto(true)} className="h-full w-full object-cover object-[50%_30%]" />}
      </Top>
      <Sheet>
        <Names ref={heading} status={x.status} species={x.species} other={x.speciesText} />
        <Place street={street} rest={[detail, x.ward ? wardName(x.ward, 'en') : x.island]} />
        {x.notes && <p dir="auto" className="m-0 text-lg whitespace-pre-line [overflow-wrap:anywhere]">{x.notes}</p>}
        <Facts>
          <Fact name="Record">{x.id}</Fact>
          <Fact name="Status">{t(`status.${x.status}`)}</Fact>
          {x.status !== 'standing' && <Fact name="When">{formatDate(x.date, 'en') || 'Not known'}</Fact>}
          {x.status !== 'standing' && <Fact name="Why">{t(`reason.${x.reason || 'unknown'}`)}</Fact>}
          <Fact name="Checked">{x.verified ? 'Verified' : 'Unverified'}</Fact>
          <Fact name="On the site">{x.hidden ? 'No, hidden' : 'Yes'}</Fact>
          {x.privateLand && <Fact name="Private land">Yes</Fact>}
          {x.name && <Fact name="Credit">{x.name}</Fact>}
        </Facts>
        {owner ? (
          <Foot card>
            <div role="alert">{error && <ErrorText>{explain(error)}</ErrorText>}</div>
            {asking ? (
              <div role="group" aria-label={`Hide ${x.id}`} className="flex flex-col gap-3">
                <p className="m-0"><b>Hide {x.id} from the site?</b> Nobody will see it on the map or in the list. You can put it back at any time.</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" autoFocus className="btn bg-soft" onClick={() => setAsking(false)}>Keep it</button>
                  <button type="button" className="btn btn-warn" aria-disabled={busy} onClick={() => void hide(true)}>{busy ? 'Hiding…' : 'Hide'}</button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" className="btn bg-soft" aria-disabled={busy} onClick={() => (x.hidden ? void hide(false) : setAsking(true))}>{x.hidden ? (busy ? 'One moment…' : 'Put back') : 'Hide'}</button>
                <Link to={`/review/tree/${x.id}/edit`} className="btn-main no-underline">Edit</Link>
              </div>
            )}
          </Foot>
        ) : (
          <p className="m-0 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">Only the owner can hide or change a published tree.</p>
        )}
      </Sheet>
    </article>
  )
}

function CorrectTree({ tree }: { tree: Published }) {
  const was = fieldsOf(tree)
  const [verified, setVerified] = useState(tree.verified)
  const navigate = useNavigate()
  const toast = useToast()
  return (
    <Page from={`/review/tree/${tree.id}`} title={`Correct ${tree.id}`} noBar>
      <FieldsForm
        first={was}
        button="Save and publish"
        onSave={async (now) => {
          const answer = await call<Result>('correct', { id: tree.id, edit: { ...differences(was, now), verified } })
          if (!answer.ok) return answer.error
          void refresh()
          navigate(`/review/tree/${tree.id}`, { replace: true })
          toast(answer.published ? `${tree.id} is corrected on the site in a few minutes.` : 'Saved. The site has not changed yet.')
          return undefined
        }}
      >
        <Verified checked={verified} onChange={setVerified} />
      </FieldsForm>
    </Page>
  )
}

/* ---------- who, and what they did ---------- */

function PeoplePage({ owner }: { owner: boolean }) {
  const { overview, session } = useModerate()
  const [error, setError] = useState('')
  const load = useCallback(() => {
    setError('')
    void refresh().then((problem) => problem && setError(problem))
  }, [])
  useEffect(load, [load])
  return (
    <Page from="/review" title={owner ? 'Moderators' : 'Activity'}>
      <div className="flex flex-col gap-6 px-4 pt-1 pb-8">
        {owner && <Moderators />}
        <section>
          {owner && <h2 className="m-0 mb-2 text-xl font-extrabold">Activity</h2>}
          {error && (
            <div role="alert" className="flex flex-col items-start gap-3 pb-3">
              <ErrorText>{explain(error)}</ErrorText>
              <button type="button" className="chip" onClick={load}>Try again</button>
            </div>
          )}
          {!overview ? !error && <Loading /> : !overview.activity.length ? <p className="m-0">Nobody has done anything yet.</p> : (
            <ol className="panel m-0 list-none py-1">
              {overview.activity.map((did, i) => (
                <li key={i} className="flex flex-col border-t border-rule py-2.5 leading-snug [overflow-wrap:anywhere] first:border-t-0">
                  <span className="text-lg"><b>{did.mine ? 'You' : did.who}</b> {did.what.charAt(0).toLowerCase() + did.what.slice(1)}</span>
                  <span className="text-base text-muted">{formatStamp(did.when)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
        <div className="flex flex-col gap-3">
          <p className="m-0">You are signed in as {session?.owner ? 'the owner' : session?.name}.</p>
          <button type="button" className="btn-plain btn-fit float" onClick={leave}>Sign out</button>
        </div>
      </div>
    </Page>
  )
}

/** Only the owner sees this, and the script gives its answers to nobody else. */
function Moderators() {
  const [all, setAll] = useState<People | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState('')
  const [inviting, setInviting] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const toast = useToast()
  /** Returns whether it worked. */
  const run = async (action: string, more: object, done?: (answer: People & { told?: boolean }) => string) => {
    if (busy) return
    setBusy(true)
    setError('')
    const answer = await call<People & { told?: boolean }>(action, more)
    setBusy(false)
    if (!answer.ok) return setError(answer.error)
    setAll({ people: answer.people, volunteers: answer.volunteers })
    setAsking('')
    if (!done) return
    void refresh()
    toast(done(answer))
  }
  useEffect(() => void run('people', {}), [])
  const invite = (who: { name: string; email: string }) =>
    run('invite', who, (answer) => {
      setInviting(false)
      setName('')
      setEmail('')
      return answer.told ? `${who.name} is invited, and has an email about it.` : `${who.name} can sign in, but the email was not sent. Tell them yourself.`
    })

  return (
    <>
      <section className="flex flex-col gap-3">
        <p className="m-0">Moderators approve, edit and reject new records. Only you can hide or change trees that are already published. Moderators do not see email addresses or messages, and cannot open your Google account.</p>
        <div role="alert">{error && <ErrorText>{explain(error)}</ErrorText>}</div>
        {!all && (error ? <button type="button" className="chip self-start" onClick={() => void run('people', {})}>Try again</button> : <Loading />)}
        {all && !all.people.length && <p className="m-0 font-bold">You have no moderators yet.</p>}
        {all && all.people.length > 0 && (
          <ul className="panel m-0 flex list-none flex-col py-1">
            {all.people.map((p) => (
              <li key={p.id} className="border-t border-rule py-3 first:border-t-0">
                <div className="flex items-center justify-between gap-3">
                  <Person name={p.name} lines={[p.email, p.seen ? `Last here ${formatStamp(p.seen).toLowerCase()}` : 'Invited, not signed in yet']} />
                  {asking !== p.id && <button type="button" aria-label={`Remove ${p.name}`} className="chip bg-soft" onClick={() => setAsking(p.id)}>Remove</button>}
                </div>
                {asking === p.id && (
                  <div role="group" aria-label={`Remove ${p.name}`} className="mt-3 flex flex-col gap-3">
                    <p className="m-0">{p.name} is signed out everywhere at once. What they approved stays on the site.</p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button type="button" autoFocus className="btn min-h-12 bg-soft" onClick={() => setAsking('')}>Keep</button>
                      <button type="button" className="btn min-h-12 btn-warn" aria-disabled={busy} onClick={() => void run('remove', { id: p.id }, () => `${p.name} is no longer a moderator.`)}>Remove</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {all && (inviting ? (
          <form
            noValidate
            className="panel flex flex-col gap-3.5"
            onSubmit={(event) => {
              event.preventDefault()
              if (!name.trim() || !isEmail(email)) return setError('email')
              void invite({ name: name.trim(), email: email.trim() })
            }}
          >
            <TextField id="name" label="Name" hint="Other moderators see it." value={name} onChange={setName} max={80} />
            <TextField id="email" type="email" label="Email" hint="They get an invitation now, and a code each time they sign in." value={email} onChange={setEmail} max={120} />
            <button type="submit" className="btn-main btn-end" aria-disabled={busy}>{busy ? 'Inviting…' : 'Invite'}</button>
          </form>
        ) : (
          <button type="button" className="btn-main btn-fit" onClick={() => setInviting(true)}><Icon name="plus" size="small" />Invite a moderator</button>
        ))}
      </section>
      {all && all.volunteers.length > 0 && (
        <section>
          <h2 className="m-0 mb-2 text-xl font-extrabold">People who offered to help</h2>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {all.volunteers.map((v) => (
              <li key={v.id} className="panel flex flex-col gap-3">
                <Person name={v.name} lines={[v.email, formatStamp(v.received)]} />
                {v.message && <p dir="auto" className="m-0 whitespace-pre-line [overflow-wrap:anywhere]">{v.message}</p>}
                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" aria-label={`Decline ${v.name}`} className="btn min-h-12 bg-soft" aria-disabled={busy} onClick={() => void run('decline', { id: v.id }, () => `${v.name} is off the list. They were not told.`)}>Decline</button>
                  <button type="button" aria-label={`Invite ${v.name}`} className="btn-main min-h-12" aria-disabled={busy} onClick={() => void invite(v)}>Invite</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

/* ---------- parts ---------- */

/** How far the sender moved the pin. */
function metres(a: { lat: string; lng: string }, b: { lat: string; lng: string }) {
  const y = (Number(a.lat) - Number(b.lat)) * 110574
  const x = (Number(a.lng) - Number(b.lng)) * 111320 * Math.cos((Number(a.lat) * Math.PI) / 180)
  return Math.round(Math.hypot(x, y))
}

const nameOf = (species: string, other = '') => speciesOf({ species: species || null })?.en || other || 'Species not known'

function Person({ name, lines }: { name: string; lines: string[] }) {
  return (
    <span className="flex min-w-0 flex-col leading-snug [overflow-wrap:anywhere]">
      <b dir="auto" className="text-lg">{name}</b>
      {lines.map((line) => <span key={line} className="text-base text-muted">{line}</span>)}
    </span>
  )
}

function Page({ title, from, end = null, noBar, children }: { title: string; from: string; end?: ReactNode; noBar?: boolean; children: ReactNode }) {
  const heading = usePage(title)
  // a record and its forms have their own buttons at the bottom, in place of the bar
  const { pathname } = useLocation()
  const alone = noBar || /^\/review\/(record|tree)\//.test(pathname)
  return (
    <div data-form-page className={`mx-auto flex max-w-2xl flex-col side:min-h-dvh ${alone ? 'min-h-dvh' : 'min-h-[calc(100dvh-var(--bar-height))]'}`}>
      <PageHeadBack from={from} ref={heading} title={title} end={end} />
      {children}
    </div>
  )
}

/** The buttons that stay in view at the bottom. `bar` when the app's own bar is under them. */
function Foot({ children, card, bar }: { children: ReactNode; card?: boolean; bar?: boolean }) {
  return (
    <div className={`sticky z-10 -mx-4 mt-auto flex flex-col gap-2 px-4 pt-2 [@media(height<20rem)]:static ${card ? 'bg-card' : 'bg-page'} ${bar ? 'bottom-(--bar-height) pb-6.5 side:bottom-0 side:pb-4' : 'bottom-0 pb-[calc(1rem+env(safe-area-inset-bottom))]'}`}>
      {children}
    </div>
  )
}

function Top({ label, children }: { label: string; children: ReactNode }) {
  const back = useBack('/review')
  return (
    <div className="relative h-[min(21rem,42dvh)] shrink-0">
      {children}
      <div className="pointer-events-none absolute inset-x-4 top-[calc(0.75rem+env(safe-area-inset-top))] flex items-center justify-between *:pointer-events-auto">
        <button type="button" className="round float" aria-label="Back" onClick={back}><Icon name="back" /></button>
        <span className="flex h-12 items-center rounded-(--r-icon) border-[1.5px] border-field bg-card px-4 text-base font-bold">{label}</span>
      </div>
    </div>
  )
}
const Sheet = ({ children }: { children: ReactNode }) => <div className="relative -mt-7 flex flex-1 flex-col gap-5 rounded-[var(--r-sheet)] bg-card px-4 pt-6">{children}</div>

function Photographs({ photos }: { photos: string[] }) {
  const row = useRef<HTMLUListElement>(null)
  const total = photos.length
  const turn = (by: number) => {
    const { scrollLeft, clientWidth } = row.current!
    row.current!.scrollTo({ left: ((Math.round(scrollLeft / clientWidth) + by + total) % total) * clientWidth })
  }
  return (
    <>
      <ul ref={row} tabIndex={total > 1 ? 0 : undefined} aria-label="Photographs" className="m-0 flex h-full snap-x snap-mandatory list-none overflow-x-auto p-0 [scrollbar-width:none] focus-visible:-outline-offset-3">
        {photos.map((photo, i) => (
          <li key={i} className="relative h-full w-full shrink-0 snap-center bg-page">
            {/* the whole picture, because a moderator has to see what is at its edges */}
            {photo ? <img src={photo} alt={`Photograph ${i + 1} of ${total}`} className="h-full w-full object-contain pb-7" /> : <p className="m-0 flex h-full items-center justify-center px-4 text-center">This photograph is missing.</p>}
            {total > 1 && <p className="absolute end-4 bottom-9 m-0 rounded-md bg-ground px-1.5 text-[0.8125rem] text-ink">{i + 1} of {total}</p>}
          </li>
        ))}
      </ul>
      {total > 1 && (
        <div className="pointer-events-none absolute inset-x-4 top-1/2 flex -translate-y-1/2 justify-between *:pointer-events-auto">
          <button type="button" className="round float" aria-label="Previous photograph" onClick={() => turn(-1)}><Icon name="back" /></button>
          <button type="button" className="round float" aria-label="Next photograph" onClick={() => turn(1)}><Forward size="normal" /></button>
        </div>
      )}
    </>
  )
}

function Where({ status, lat, lng, className }: { status: Status; lat: string; lng: string; className: string }) {
  if (!lat || !lng) return <div className={`flex flex-col items-center justify-center gap-2 bg-page ${className}`}><TreeMark status={status} size={64} /><span>No place on the map</span></div>
  const spot = { lat: Number(lat), lng: Number(lng) }
  const pin: Tree = { id: 'here', status, verified: false, species: null, place: {}, ...spot, photos: [], history: [], recorded: '' }
  return (
    <Suspense fallback={<div className={`bg-ground ${className}`} />}>
      <MapView still label="Map" trees={[pin]} start={{ ...spot, zoom: 17.5 }} className={className} />
    </Suspense>
  )
}

function Names({ status, species, other, ref }: { status: Status; species: string; other: string; ref: React.Ref<HTMLHeadingElement> }) {
  const local = speciesOf({ species: species || null })?.dvLatin
  return (
    <div className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-x-4">
      <TreeMark status={status} size={64} />
      <div className="flex flex-col">
        <h1 ref={ref} tabIndex={-1} dir="auto" className="m-0 text-[2rem] leading-[1.15] font-extrabold tracking-[-0.01em] text-balance [overflow-wrap:anywhere]">{nameOf(species, other)}</h1>
        {local && <span className="text-lg text-muted">{local}</span>}
      </div>
    </div>
  )
}
function Place({ street, rest }: { street: string; rest: string[] }) {
  return (
    <div className="flex flex-col [overflow-wrap:anywhere]">
      <span dir="auto" className="text-xl font-bold">{street || 'No street written'}</span>
      <span dir="auto" className="text-base text-muted">{rest.filter(Boolean).join(', ')}</span>
    </div>
  )
}

const Facts = ({ children }: { children: ReactNode }) => <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3.5 rounded-(--r-panel) bg-soft p-4">{children}</dl>
function Fact({ name, wide, children }: { name: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col ${wide ? 'col-span-2' : ''}`}>
      <dt className="text-base text-muted">{name}</dt>
      <dd className="m-0 text-lg leading-snug font-bold [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}
const Pair = ({ name, children }: { name: string; children: ReactNode }) => <span className="flex min-w-0 flex-col"><span className="text-base text-muted">{name}</span><span className="text-lg leading-snug font-bold">{children}</span></span>
const Forward = ({ size = 'small' }: { size?: 'small' | 'normal' }) => <span className="-scale-x-100"><Icon name="back" size={size} /></span>
function Verified({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <Check id="verified" checked={checked} onChange={onChange}>
      <b className="block text-lg leading-6">Mark as verified</b>
      <span className="text-muted">You have seen it yourself, or there is a dated photo or a named source.</span>
    </Check>
  )
}
