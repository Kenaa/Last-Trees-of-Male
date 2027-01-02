import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { AtollMap, seaClass, TreeSign } from '../components/AtollMap'
import { Icon } from '../components/Icon'
import { LoadFailed, PageHeadBack } from '../components/Shell'
import { ADDRESS, ISLAND_NAME } from '../config'
import { useLanguage } from '../i18n'
import { countTrees, findIslands, halves, isHere, keyOf, loadAtolls, loadDirectory, loadShared, wholeName, type Atoll, type Directory, withOwn, type Joined } from '../lib/directory'
import { usePage, useRegister } from '../lib/hooks'

/** Every inhabited island, atoll by atoll, and the way to the apps of the ones that have joined. */
export default function AtollsPage() {
  const { t } = useLanguage()
  const [found, setFound] = useState<{ atolls: Atoll[]; directory: Directory } | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => {
    setFailed(false)
    let still = true
    const show = (atolls: Atoll[], directory: Directory) => still && setFound({ atolls, directory: withOwn(directory, atolls) })
    const atolls = loadAtolls()
    const own = Promise.all([atolls, loadDirectory()]).then(([all, directory]) => show(all, directory), () => still && setFailed(true))
    // the shared list can be newer, and comes in when it is there
    void Promise.all([atolls, loadShared(), own]).then(([all, directory]) => directory && show(all, directory), () => null)
    return () => void (still = false)
  }, [])
  useEffect(() => load(), [load])
  const [query] = useSearchParams()
  if (found) return <Atolls {...found} />
  // the same frame as the page itself, so nothing moves when the map comes
  const code = query.get('atoll')
  const inAtoll = Boolean(code)
  const whole = code ? wholeName({ code, name: '' }) : t('atolls.title')
  return (
    <div className={FRAME}>
      <PageHeadBack from="/about" title={whole} />
      {failed ? (
        <LoadFailed retry={load} />
      ) : (
        <>
          {inAtoll ? whole && <div className="h-14" /> : <div className="px-4 pb-3"><div className="field" /></div>}
          <div className={seaClass(inAtoll)}><p role="status" className="appear-late m-0 p-4 text-center">{t('loading')}</p></div>
        </>
      )}
    </div>
  )
}

const FRAME = 'mx-auto flex min-h-[calc(100dvh-var(--bar-height))] max-w-2xl flex-col side:min-h-dvh'

function Atolls({ atolls, directory }: { atolls: Atoll[]; directory: Directory }) {
  const { t } = useLanguage()
  // in the address, so the phone's own back button goes from an island to its atoll's map and then to all of them
  const [query, setQuery] = useSearchParams()
  const [text, setText] = useState('')
  const joined = useMemo(() => new Map(directory.islands.map((line) => [line.at, line])), [directory])
  const atoll = atolls.find(({ code }) => code === query.get('atoll'))
  const island = atoll?.islands.find(([name]) => name === query.get('island'))?.[0]
  const parts = halves(atolls).find((all) => atoll && all.includes(atoll)) ?? []
  const whole = atoll && wholeName(atoll)
  const heading = usePage(whole ?? t('atolls.title'))
  const shown = useRef(whole)
  useEffect(() => {
    if (shown.current !== whole) heading.current?.focus({ preventScroll: true })
    shown.current = whole
  }, [whole, heading])
  const open = (to: Atoll, name?: string) => {
    setText('')
    setQuery({ atoll: to.code, ...(name && { island: name }) })
    scrollTo(0, 0)
  }
  const { state: came } = useLocation()
  const navigate = useNavigate()
  const choose = (name: string) => atoll && setQuery({ atoll: atoll.code, island: name }, { replace: Boolean(island), state: island ? came : 'from the atoll', preventScrollReset: innerWidth > 1024 })
  const close = () => atoll && (came === 'from the atoll' ? navigate(-1) : setQuery({ atoll: atoll.code }, { replace: true }))
  const state = (at: Atoll, name: string) => joined.get(keyOf(at, name))
  const results = useMemo(() => findIslands(atolls, text), [atolls, text])

  return (
    <div className={FRAME}>
      <PageHeadBack key={whole ?? ''} from={atoll ? '/atolls' : '/about'} ref={heading} title={whole ?? t('atolls.title')} />
      {parts.length > 1 && (
        <div className="grid grid-cols-2 gap-2 px-4 pb-3">
          {parts.map((part, i) => (
            <button key={part.code} type="button" className="chip h-auto min-h-11 justify-center px-2 whitespace-normal" aria-pressed={part === atoll} onClick={() => setQuery({ atoll: part.code }, { replace: true })}>
              {t(i ? 'atolls.south' : 'atolls.north', { name: part.name })}
            </button>
          ))}
        </div>
      )}
      {!atoll && (
        <div className="relative px-4 pb-3">
          <input type="search" className="field" placeholder={t('atolls.find')} aria-label={t('atolls.find')} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
          {text.trim() && (
            <div role="status" className="absolute inset-x-4 top-full z-10 -mt-2 max-h-[50dvh] overflow-auto rounded-(--r-panel) border border-rule bg-card">
              {results.length ? (
                <List>
                  {results.map(({ atoll, place: [name] }) => <Row key={keyOf(atoll, name)} name={name} joined={state(atoll, name)} end={atoll.name === name ? undefined : atoll.name} onPress={() => open(atoll, name)} />)}
                </List>
              ) : (
                <p className="m-0 p-4">{t('atolls.none')}</p>
              )}
            </div>
          )}
        </div>
      )}
      <AtollMap atolls={atolls} joined={joined} atoll={atoll} island={island} onAtoll={open} onIsland={choose} />
      {atoll && island ? (
        <Card key={island} atoll={atoll} name={island} joined={state(atoll, island)} join={directory.join} close={close} />
      ) : atoll ? (
        <div className="bg-card pb-6 side:pb-0">
          <List>
            {[...atoll.islands]
              .sort((a, b) => Number(Boolean(state(atoll, b[0]))) - Number(Boolean(state(atoll, a[0]))) || a[0].localeCompare(b[0]))
              .map(([name]) => <Row key={name} name={name} joined={state(atoll, name)} onPress={() => choose(name)} />)}
          </List>
        </div>
      ) : (
        <div className="bg-card px-4 pt-3 pb-7">
          <h2 className="m-0 text-xl font-bold">{ISLAND_NAME}</h2>
          <p className="m-0">{!directory.islands.some(isHere) ? `${t('atolls.here')}.` : joined.size > 1 ? t('atolls.count', { n: joined.size }) : t('atolls.first')}</p>
        </div>
      )}
    </div>
  )
}

const List = ({ children }: { children: React.ReactNode }) => <ul className="m-0 list-none divide-y divide-rule p-0">{children}</ul>

function Row({ name, joined, end, onPress }: { name: string; joined?: Joined; end?: string; onPress: () => void }) {
  const { t } = useLanguage()
  const words = joined ? (isHere(joined) ? t('atolls.here') : t('atolls.joined')) : t('atolls.notJoined')
  return (
    <li>
      <button type="button" onClick={onPress} className="press flex min-h-14 w-full items-center gap-3 px-4 py-1.5 text-start text-ink">
        <span className={`flex size-8 shrink-0 items-center justify-center rounded-(--r-tab) border-2 ${joined ? (isHere(joined) ? 'border-action bg-action text-on-action' : 'border-leaf bg-leaf text-on-leaf') : 'border-rule'}`}>{joined && <TreeSign />}</span>
        <span className="min-w-0 flex-1 text-lg font-bold">{name}</span>
        <span className="text-base text-muted">{end ?? words}</span>
        {end && <span className="sr-only">, {words}</span>}
      </button>
    </li>
  )
}

function Card({ atoll, name, joined, join, close }: { atoll: Atoll; name: string; joined?: Joined; join: string; close: () => void }) {
  const { t, to } = useLanguage()
  const here = isHere(joined)
  const { register } = useRegister()
  const [theirs, setTheirs] = useState<number | null>(null)
  useEffect(() => {
    if (!joined || here) return
    let still = true
    void countTrees(joined.address).then((n) => still && setTheirs(n))
    return () => void (still = false)
  }, [joined, here])
  const count = here ? register?.trees.length : theirs
  const start = `${join}?island=${encodeURIComponent(atoll.name === name ? name : `${name}, ${atoll.name}`)}`
  const look = 'btn-main btn-fit no-underline'
  return (
    <section aria-labelledby="chosen" className="flex flex-1 flex-col gap-3 bg-card px-4 pt-4 pb-7">
      <div className="flex items-start gap-3">
        <h2 id="chosen" className="m-0 flex-1 py-2 text-xl leading-tight font-bold">{joined ? t('atolls.of', { name }) : name}</h2>
        <button type="button" className="round bg-soft" aria-label={t('close')} onClick={close}><Icon name="close" /></button>
      </div>
      <p className="m-0" role="status">
        {here ? t('atolls.hereBody') : joined ? t('atolls.joinedBody') : t('atolls.notJoinedBody', { name })}
        {joined && typeof count === 'number' && count > 0 && ` ${count === 1 ? t('atolls.oneTree') : t('atolls.trees', { n: count })}`}
      </p>
      {here ? (
        <Link to={to('/')} className={look}>{t('atolls.see')}</Link>
      ) : joined ? (
        <a href={joined.address} className={look}>{t('atolls.go', { name })}</a>
      ) : start.startsWith(ADDRESS) ? (
        <Link to={to(`/${start.slice(ADDRESS.length)}`)} className={look}>{t('atolls.start')}</Link>
      ) : (
        <a href={start} className={look}>{t('atolls.start')}</a>
      )}
    </section>
  )
}
