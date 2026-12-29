import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { registerSW } from 'virtual:pwa-register'
import { DHIVEHI } from '../config'
import { LanguageProvider, STORED_LANG, useLanguage, withoutLang } from '../i18n'
import { useBack } from '../lib/hooks'
import { keepReviewFresh, useModerate } from '../lib/moderate'
import { startSending, useWaitingCount } from '../lib/outbox'
import { keepRegisterFresh } from '../lib/register'
import { Icon, type IconName } from './Icon'
import { ToastProvider } from './Toast'

export default function Shell() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <Frame />
      </ToastProvider>
    </LanguageProvider>
  )
}

/** Pages that are one task or one record have their own buttons at the bottom, so the bar stays out of the way. */
const withoutBar = (path: string) => /^\/(add|tree|sent)(\/|$)/.test(path) || /^\/review\/(record|tree)\//.test(path)

function Frame() {
  const { t, lang } = useLanguage()
  const path = withoutLang(useLocation().pathname)
  const bar = !withoutBar(path)
  useEffect(() => startSending(), [])
  useEffect(() => keepRegisterFresh(), [])
  useEffect(() => keepReviewFresh(), [])
  useEffect(() => {
    if (!DHIVEHI) return
    try {
      localStorage.setItem(STORED_LANG, lang)
    } catch {
      // private browsing
    }
  }, [lang])
  return (
    <div className={`min-h-dvh side:ps-[calc(6rem+var(--edge-start))] ${path === '/' ? '' : 'side:pe-(--edge-end)'} ${bar ? 'pb-(--bar-height) side:pb-0' : ''}`}>
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-(--r-ctl) focus:bg-action focus:px-5 focus:py-3 focus:text-on-action">
        {t('skip')}
      </a>
      <main id="content" tabIndex={-1} className="outline-none">
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </main>
      <Bar phone={bar} />
      <Notices raised={bar} />
      <ScrollRestoration />
    </div>
  )
}

export function Loading() {
  const { t } = useLanguage()
  return <p className="p-4 text-center">{t('loading')}</p>
}

export function LoadFailed({ retry }: { retry: () => void }) {
  const { t } = useLanguage()
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <p className="m-0">{t('loadFailed')}</p>
      <button type="button" className="chip bg-soft" onClick={retry}>{t('tryAgain')}</button>
    </div>
  )
}

function Bar({ phone }: { phone: boolean }) {
  const { t, to } = useLanguage()
  const { waiting } = useModerate()
  const item = (path: string, icon: IconName, label: string) => (
    <NavLink
      to={to(path)}
      end={path === '/'}
      draggable={false}
      className="tab group flex min-h-15 flex-col items-center justify-end gap-1 rounded-xl text-[min(0.8125rem,3.6vw)] leading-5 side:text-[min(0.8125rem,1.2rem)] font-medium text-ink no-underline aria-[current=page]:font-extrabold"
    >
      <span className="relative flex h-7.5 w-13 items-center justify-center rounded-(--r-tab) group-aria-[current=page]:bg-selected group-aria-[current=page]:[--shade:var(--shade-deep)]">
        <Icon name={icon} />
        {/* for moderators: how many records are waiting */}
        {icon === 'info' && waiting > 0 && (
          <span aria-hidden="true" className="absolute -end-0.5 -top-1.5 flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-action px-1 text-[0.8125rem] leading-none font-extrabold text-on-action">{waiting > 99 ? '99+' : waiting}</span>
        )}
      </span>
      {label}
      {icon === 'info' && waiting > 0 && <span className="sr-only">{t('about.waiting', { n: waiting })}</span>}
    </NavLink>
  )
  return (
    <nav
      aria-label={t('nav.label')}
      className={`fixed inset-x-0 bottom-0 z-30 h-(--bar-height) touch-none grid-cols-5 items-end border-t border-rule bg-card px-2 pb-(--bar-foot) ${phone ? 'grid' : 'hidden'} side:inset-y-0 side:start-0 side:end-auto side:grid side:h-auto side:w-[calc(6rem+var(--edge-start))] side:ps-[calc(0.5rem+var(--edge-start))] side:grid-cols-1 side:content-center side:items-center side:gap-[min(1rem,1vh)] side:border-t-0 side:border-e side:pb-2`}
    >
      {item('/', 'map', t('nav.map'))}
      {item('/register', 'trees', t('nav.register'))}
      <Link
        to={to('/add')}
        aria-label={t('nav.add')}
        draggable={false}
        className="tab flex flex-col items-center justify-end gap-1 rounded-xl text-[min(0.8125rem,3.6vw)] leading-5 side:text-[min(0.8125rem,1.2rem)] font-extrabold text-ink no-underline"
      >
        <span className="-mt-5.5 flex size-13 items-center justify-center rounded-(--r-ctl) bg-action text-on-action side:mt-0">
          <Icon name="add" size="large" />
        </span>
        {t('nav.addShort')}
      </Link>
      {item('/lost', 'saw', t('nav.lost'))}
      {item('/about', 'info', t('nav.aboutShort'))}
    </nav>
  )
}

/** One line above the bar: a new version, or records that have not left the phone yet. */
function Notices({ raised }: { raised: boolean }) {
  const { t, to } = useLanguage()
  const waiting = useWaitingCount()
  const path = withoutLang(useLocation().pathname)
  const [update, setUpdate] = useState<(() => void) | null>(null)
  useEffect(() => {
    const apply = registerSW({ onNeedRefresh: () => setUpdate(() => () => void apply(true)) })
  }, [])
  const line = (children: ReactNode) => (
    <div className={`fixed inset-x-4 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-(--r-ctl) border border-rule bg-card ps-5 pe-1.5 text-base font-bold ${raised ? 'bottom-[calc(1.5rem+var(--bar-height))] side:bottom-4' : 'hidden'}`}>
      {children}
    </div>
  )
  if (update)
    return line(
      <>
        <span>{t('update.ready')}</span>
        <button type="button" onClick={update} className="press my-1.5 h-11 rounded-(--r-chip) bg-action px-5 font-bold text-on-action">{t('update.now')}</button>
      </>,
    )
  if (waiting && path !== '/waiting')
    return line(
      <Link to={to('/waiting')} className="press flex h-12 w-full items-center justify-between pe-3 text-ink no-underline">
        {waiting === 1 ? t('waiting.one') : t('waiting.many', { n: waiting })}
        <span className="-scale-x-100 rtl:scale-x-100"><Icon name="back" size="small" /></span>
      </Link>,
    )
  return null
}

/** The heading every ordinary page starts with, and the switch to the other language. */
export function PageHead({ title, ref }: { title: string; ref?: React.Ref<HTMLHeadingElement> }) {
  return (
    <header className="flex items-start justify-between gap-3 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))]">
      <h1 ref={ref} tabIndex={-1} className="title">{title}</h1>
      <OtherLanguage />
    </header>
  )
}

/** The same for a page that no button in the bar leads to. One row, which stays in view with the way back. */
export function PageHeadBack({ title, from, end, ref }: { title: string; from: string; end?: ReactNode; ref?: React.Ref<HTMLHeadingElement> }) {
  const { t } = useLanguage()
  const back = useBack(from)
  return (
    <header className="sticky top-0 z-10 grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 bg-page px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2 [@media(height<20rem)]:static">
      <button type="button" className="round" aria-label={t('back')} onClick={back}><Icon name="back" flip /></button>
      <h1 ref={ref} tabIndex={-1} className="m-0 text-[1.375rem] leading-tight font-extrabold tracking-[-0.01em] text-balance lang-dv:leading-snug">{title}</h1>
      {end === undefined ? <OtherLanguage /> : end}
    </header>
  )
}

export function OtherLanguage({ className }: { className?: string }) {
  const { t, lang, other } = useLanguage()
  if (!DHIVEHI) return null
  const [code, dir] = lang === 'en' ? (['dv', 'rtl'] as const) : (['en', 'ltr'] as const)
  return (
    <Link to={other} lang={code} hrefLang={code} dir={dir} className={`flex h-12 min-w-12 shrink-0 items-center justify-start text-base font-bold text-ink no-underline ${className ?? ''}`}>
      {t('otherLanguage')}
    </Link>
  )
}
