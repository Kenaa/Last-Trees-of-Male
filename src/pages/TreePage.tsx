import { lazy, Suspense, useRef, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { Icon } from '../components/Icon'
import { LoadFailed, Loading } from '../components/Shell'
import { useToast } from '../components/Toast'
import { TreeMark } from '../components/TreeMark'
import { photoAt } from '../config'
import { pick, useLanguage } from '../i18n'
import { formatDate, splitPlace } from '../lib/format'
import { useBack, usePage, useRegister } from '../lib/hooks'
import { lossOf, namesOf, speciesOf } from '../lib/register'
import { REASONS, type Reason, type Tree } from '../lib/types'
import { wardName } from '../lib/wards'

const MapView = lazy(() => import('../components/MapView'))

export default function TreePage() {
  const { id } = useParams()
  const { t, to } = useLanguage()
  const { register, failed, retry } = useRegister()
  const tree = register?.trees.find((one) => one.id.toLowerCase() === id?.toLowerCase())
  if (tree) return <Record tree={tree} />
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      {failed ? (
        <LoadFailed retry={retry} />
      ) : register ? (
        <>
          <h1 className="title">{t('tree.missing')}</h1>
          <Link to={to('/register')} className="btn-main btn-fit no-underline">{t('nav.register')}</Link>
        </>
      ) : (
        <Loading />
      )}
    </div>
  )
}

function Record({ tree }: { tree: Tree }) {
  const { t, to, lang } = useLanguage()
  const [main, other] = namesOf(tree, lang)
  const name = main?.text ?? t('tree.unidentified')
  const heading = usePage(`${name}, ${tree.id}`)
  const back = useBack('/register')
  const toast = useToast()

  const place = pick(tree.place, lang)
  const { street, detail } = splitPlace(place?.text ?? '')
  const ward = tree.ward ? wardName(tree.ward, lang) : tree.island
  const loss = lossOf(tree)
  const gone = tree.status === 'lost' || tree.status === 'relocated'
  const status = tree.status === 'lost' && loss?.date ? t('tree.lostOn', { date: formatDate(loss.date, lang) }) : t(`status.${tree.status}`)
  const notes = pick(tree.notes, lang)
  const species = speciesOf(tree)
  const reason = REASONS.includes(loss?.reason as Reason) && loss?.reason !== 'unknown' ? t(`reason.${loss!.reason as Reason}`) : t('tree.notKnown')
  const spot = tree.lat !== null && tree.lng !== null ? { lat: tree.lat, lng: tree.lng } : null

  const share = async () => {
    const url = window.location.href.split(/[?#]/)[0]!
    try {
      if (navigator.share) await navigator.share({ title: `${name}, ${street}`, url })
      else {
        await navigator.clipboard.writeText(url)
        toast(t('copied'))
      }
    } catch {
      // the person closed the share sheet
    }
  }

  return (
    <article data-card-page className="mx-auto flex min-h-dvh max-w-2xl flex-col bg-card">
      <div className={`relative shrink-0 ${tree.photos.length ? 'h-[min(25rem,48dvh)]' : 'h-[min(19.375rem,38dvh)]'}`}>
        <Pictures tree={tree} spot={spot} place={street} />
        <div className="absolute inset-x-4 top-[calc(0.75rem+env(safe-area-inset-top))] flex justify-between">
          <button type="button" className="round float" aria-label={t('back')} onClick={back}><Icon name="back" flip /></button>
          <button type="button" className="round float" aria-label={t('share')} onClick={share}><Icon name="share" /></button>
        </div>
      </div>

      <div className="relative -mt-7 flex flex-1 flex-col gap-5 rounded-[var(--r-sheet)] bg-card px-4 pt-6 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-x-4">
          <TreeMark status={tree.status} size={64} />
          <div className="flex flex-col">
            <h1 ref={heading} tabIndex={-1} lang={main?.lang ?? lang} className="m-0 text-[2rem] leading-[1.15] font-extrabold tracking-[-0.01em] text-balance lang-dv:leading-snug">{name}</h1>
            {other && <span lang={other.lang} className="text-lg text-muted">{other.text}</span>}
          </div>
        </div>
        <div className="flex flex-col">
          <span className="text-xl font-bold" lang={place?.lang}>{street || ward || t('tree.notRecorded')}</span>
          {(detail || (street && ward)) && <span className="text-base text-muted">{[detail, street && ward].filter(Boolean).join(lang === 'dv' ? '، ' : ', ')}</span>}
        </div>
        <p className="m-0 flex flex-col text-lg">
          <span className="font-bold">{status}</span>
          <span className="text-base text-muted">{tree.verified ? t('tree.verified') : t('tree.unverified')}</span>
        </p>
        {tree.privateLand && <p className="m-0 font-bold">{t('tree.private')}</p>}
        {notes && <p lang={notes.lang} dir="auto" className="m-0 text-lg whitespace-pre-line">{notes.text}</p>}

        <section>
          <h2 className="m-0 mb-1 text-xl font-extrabold">{t('tree.history')}</h2>
          <ol className="m-0 list-none p-0">
            {tree.history.map((event, i) => (
              <Step key={i} mark={<TreeMark status={event.status} />} title={t(`status.${event.status}`)}>
                {formatDate(event.date, lang) || t('lost.undated')}
              </Step>
            ))}
            <Step mark={<span className="flex size-10 items-center justify-center rounded-(--r-icon) bg-soft"><Icon name="plus" size="small" /></span>} title={t('tree.added')}>
              {[formatDate(tree.recorded, lang), tree.credit && t('tree.by', { name: tree.credit })].filter(Boolean).join(lang === 'dv' ? '، ' : ', ')}
            </Step>
          </ol>
        </section>

        <dl className="m-0 grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-x-4 gap-y-3.5 rounded-(--r-panel) bg-soft p-4">
          <Fact name={t('tree.species')}>{species ? <i lang="la">{species.sci}</i> : tree.calledLocally || t('tree.unidentified')}</Fact>
          {gone || tree.status === 'cutback' ? <Fact name={t('tree.reason')}>{reason}</Fact> : <Fact name={tree.island ? t('tree.island') : t('tree.ward')}>{ward ?? t('tree.notRecorded')}</Fact>}
          {tree.girthCm ? <Fact name={t('tree.girth')}>{t('tree.cm', { n: tree.girthCm })}</Fact> : null}
          {tree.heightM ? <Fact name={t('tree.height')}>{t('tree.m', { n: tree.heightM })}</Fact> : null}
          {tree.ageYears ? <Fact name={t('tree.age')}>{t('tree.years', { n: tree.ageYears })}</Fact> : null}
          <Fact name={t('tree.record')}>{tree.id}</Fact>
        </dl>
        <p className="m-0 text-base text-muted">{tree.verified ? t('tree.verifiedLong') : t('tree.unverifiedLong')}</p>
        {tree.sources?.length ? (
          <section>
            <h2 className="m-0 mb-1 text-xl font-extrabold">{t('tree.sources')}</h2>
            <ul className="m-0 ps-5">
              {tree.sources.map((source) => (
                <li key={source} className="break-words">{/^https:\/\//.test(source) ? <a className="text-ink" href={source} rel="noreferrer nofollow">{source}</a> : source}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="mt-auto flex flex-wrap gap-2.5">
          <Link to={to(`/add?change=${tree.id}`)} className="btn-main btn-fit no-underline">{t('tree.report')}</Link>
          {spot && <Link to={to(`/?tree=${tree.id}`)} className="btn btn-fit bg-soft text-ink no-underline">{t('tree.onMap')}</Link>}
          <Link to={to(`/contact?tree=${tree.id}`)} className="btn-text min-h-12">{t('tree.correct')}</Link>
        </div>
      </div>
    </article>
  )
}

function Pictures({ tree, spot, place }: { tree: Tree; spot: { lat: number; lng: number } | null; place: string }) {
  const { t, lang, dir } = useLanguage()
  const row = useRef<HTMLUListElement>(null)
  const total = tree.photos.length
  /** To the next photograph or the one before, and round again from the last to the first. */
  const turn = (by: number) => {
    const { scrollLeft, clientWidth } = row.current!
    const to = (Math.round(Math.abs(scrollLeft) / clientWidth) + by + total) % total
    row.current!.scrollTo({ left: (dir === 'rtl' ? -1 : 1) * to * clientWidth })
  }
  if (total)
    return (
      <>
        <ul ref={row} tabIndex={total > 1 ? 0 : undefined} aria-label={t('add.photos')} className="m-0 flex h-full snap-x snap-mandatory list-none overflow-x-auto p-0 [scrollbar-width:none] focus-visible:-outline-offset-3">
          {tree.photos.map((photo, i) => (
            <li key={photo.src} className="relative h-full w-full shrink-0 snap-center">
              <img src={photoAt(photo.src)} alt={pick(photo.alt, lang)?.text ?? t('tree.photoAlt', { place })} decoding="async" loading={i ? 'lazy' : 'eager'} fetchPriority={i ? 'auto' : 'high'} style={{ backgroundImage: `url("${photoAt(photo.thumb)}")` }} className="h-full w-full bg-cover bg-[50%_30%] object-cover object-[50%_30%]" />
              <p className="absolute end-4 bottom-9 m-0 rounded-md bg-ground px-1.5 text-[0.8125rem] text-ink">
                {[photo.credit && t('tree.photoBy', { name: photo.credit }), total > 1 && t('tree.photoCount', { n: i + 1, total })].filter(Boolean).join(lang === 'dv' ? '، ' : '. ')}
              </p>
            </li>
          ))}
        </ul>
        {total > 1 && (
          <div className="pointer-events-none absolute inset-x-4 top-1/2 flex -translate-y-1/2 justify-between *:pointer-events-auto">
            <button type="button" className="round float" aria-label={t('tree.photoBefore')} onClick={() => turn(-1)}><Icon name="back" flip /></button>
            <button type="button" className="round float" aria-label={t('tree.photoNext')} onClick={() => turn(1)}><span className="-scale-x-100"><Icon name="back" flip /></span></button>
          </div>
        )}
      </>
    )
  return (
    <>
      {spot ? (
        <Suspense fallback={<div className="h-full bg-ground" />}>
          <MapView still label={t('map.label')} trees={[tree]} start={{ ...spot, zoom: 17.5 }} className="h-full" />
        </Suspense>
      ) : (
        <div className="flex h-full items-center justify-center bg-page"><TreeMark status={tree.status} size={120} /></div>
      )}
      <Link to={`/${lang === 'dv' ? 'dv/' : ''}add?change=${tree.id}`} aria-label={t('tree.addPhoto')} className="round absolute end-4 bottom-11 bg-action text-on-action">
        <Icon name="camera" />
      </Link>
    </>
  )
}

function Step({ mark, title, children }: { mark: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="grid min-h-15 grid-cols-[40px_minmax(0,1fr)] items-center gap-x-3.5">
      {mark}
      <span className="flex flex-col">
        <span className="text-lg font-bold">{title}</span>
        <span className="text-base text-muted">{children}</span>
      </span>
    </li>
  )
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-base text-muted">{name}</dt>
      <dd className="m-0 text-lg font-bold [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}
