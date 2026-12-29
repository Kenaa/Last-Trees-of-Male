import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { PageHead } from '../components/Shell'
import { TreeMark } from '../components/TreeMark'
import { APP_URL, DONATE, REPO_URL } from '../config'
import { useLanguage } from '../i18n'
import { loadAtolls } from '../lib/directory'
import { usePage } from '../lib/hooks'
import { guideFor, type Guide } from '../lib/guide'
import { install, useInstall } from '../lib/install'
import { setLook, storedLook, type Look } from '../lib/look'
import { useModerate } from '../lib/moderate'
import type { Status } from '../lib/types'

const WORDS: Status[] = ['standing', 'threatened', 'cutback', 'lost', 'relocated']
const LOOKS: [Look, 'about.lookSystem' | 'about.lookLight' | 'about.lookDark'][] = [
  ['system', 'about.lookSystem'],
  ['light', 'about.lookLight'],
  ['dark', 'about.lookDark'],
]
const LICENCES = [
  ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  ['MIT', `${APP_URL}/blob/main/LICENSE`],
  ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
] as const

export default function AboutPage() {
  const { t, to } = useLanguage()
  const heading = usePage(t('about.title'))
  const [look, choose] = useState(storedLook)
  const installing = useInstall()
  const guide = guideFor(navigator.userAgent, navigator.maxTouchPoints)
  const { session, waiting } = useModerate()
  return (
    <div className="mx-auto max-w-2xl pb-8">
      <PageHead ref={heading} title={t('nav.aboutShort')} />
      <div className="flex flex-col gap-6 px-4 pt-2">
        {session && (
          <Link to="/review" className="panel press grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 text-ink no-underline">
            <span className="flex flex-col">
              <span className="text-lg font-bold">{t('about.review')}</span>
              <span className="text-base text-muted">{t('about.waiting', { n: waiting })}</span>
            </span>
            <span className="-scale-x-100 rtl:scale-x-100"><Icon name="back" size="small" /></span>
          </Link>
        )}
        <p className="m-0 text-xl leading-normal font-bold">{t('about.lede')}</p>

        <Part title={t('about.whyTitle')}><p className="m-0">{t('about.why')}</p></Part>

        <Part title={t('about.islandTitle')}>
          <p className="m-0 mb-3">{t('about.island')}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <Link to={to('/atolls')} onPointerDown={() => void loadAtolls().catch(() => null)} className="btn-plain btn-fit float no-underline"><Icon name="map" />{t('atolls.open')}</Link>
            <Link to={to('/islands')} className="btn-text min-h-12">{t('island.title')}</Link>
          </div>
        </Part>

        <Part title={t('about.contactTitle')}>
          <p className="m-0 mb-3">{t('about.contact')}</p>
          <Link to={to('/contact')} className="btn-plain btn-fit float no-underline"><Icon name="mail" />{t('contact.title')}</Link>
        </Part>

        {!session && (
          <Part title={t('about.helpTitle')}>
            <p className="m-0 mb-3">{t('about.help')}</p>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <Link to={to('/moderators')} className="btn-plain btn-fit float no-underline"><Icon name="vetted" />{t('volunteer.title')}</Link>
              <Link to="/review/in" className="btn-text min-h-12">{t('about.signIn')}</Link>
            </div>
          </Part>
        )}

        {DONATE && (
          <Part title={t('about.donateTitle')}>
            <p className="m-0 mb-3">{t('about.donate')}</p>
            <Link to={to('/donate')} className="btn-plain btn-fit float no-underline"><Icon name="heart" />{t('donate.title')}</Link>
          </Part>
        )}

        <Part title={t('about.look')}>
          <div role="radiogroup" aria-label={t('about.look')} className="flex flex-wrap gap-2">
            {LOOKS.map(([id, label]) => (
              <label key={id} className="chip press relative cursor-pointer has-checked:border-action has-checked:bg-action has-checked:text-on-action has-focus-visible:outline-3 has-focus-visible:outline-ink has-focus-visible:outline-offset-2">
                <input
                  type="radio"
                  name="look"
                  className="absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0"
                  checked={look === id}
                  onChange={() => {
                    setLook(id)
                    choose(id)
                  }}
                />
                {t(label)}
              </label>
            ))}
          </div>
        </Part>

        <Part title={t('about.install')}>
          <p className="m-0 mb-3">{t(installing === 'installed' ? 'about.installed' : guide.computer ? 'about.installHintComputer' : 'about.installHint')}</p>
          {installing === 'offer' && <button type="button" className="btn-main btn-fit" onClick={() => void install()}><Icon name="install" />{t('about.install')}</button>}
          {installing === 'steps' && <Steps guide={guide} />}
        </Part>

        <Part title={t('about.statusTitle')}>
          <dl className="panel m-0 flex flex-col gap-4">
            {WORDS.map((status) => (
              <div key={status} className="relative ps-15">
                <dt className="text-lg font-bold">
                  <span className="absolute inset-y-0 start-0 flex items-center"><TreeMark status={status} /></span>
                  {t(`status.${status}`)}
                </dt>
                <dd className="m-0 text-muted">{t(`about.${status}`)}</dd>
              </div>
            ))}
          </dl>
        </Part>
        <Part title={t('about.verifyTitle')}><p className="m-0">{t('about.verify')}</p></Part>
        <Part title={t('about.privacyTitle')}><p className="m-0">{t('about.privacy')}</p></Part>
        <Part title={t('about.accessTitle')}><p className="m-0">{t('about.access')}</p></Part>
        <Part title={t('about.licenceTitle')}>
          <p className="m-0">{t('about.licence')}</p>
          <ul className="m-0 mt-2 flex list-none flex-wrap gap-x-5 p-0">
            {LICENCES.map(([name, href]) => <li key={name}><a href={href} className="inline-flex min-h-11 items-center text-ink underline">{name}</a></li>)}
          </ul>
        </Part>
        <a href={APP_URL} className="btn-plain btn-fit float no-underline">{t(REPO_URL === APP_URL ? 'about.code' : 'about.codeOnly')}</a>
        {REPO_URL !== APP_URL && <a href={REPO_URL} className="btn-text min-h-12">{t('about.data')}</a>}
      </div>
    </div>
  )
}

function Steps({ guide: { device, browser, intro, steps, note } }: { guide: Guide }) {
  return (
    <div className="panel flex flex-col gap-3" lang="en" dir="ltr">
      <h3 className="m-0 text-lg font-bold">On this {device}{browser && `, in ${browser}`}</h3>
      {intro && <p className="m-0">{intro}</p>}
      <ol className="m-0 flex list-decimal flex-col gap-2 ps-6">
        {steps.map((step) => <li key={step} className="ps-1">{step}</li>)}
      </ol>
      {note && <p className="m-0 text-muted">{note}</p>}
    </div>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="m-0 mb-2 text-xl font-extrabold">{title}</h2>
      {children}
    </section>
  )
}
