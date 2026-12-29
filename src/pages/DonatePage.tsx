import { PageHeadBack } from '../components/Shell'
import { useToast } from '../components/Toast'
import { useLanguage } from '../i18n'
import { usePage } from '../lib/hooks'
import type { Donate } from '../lib/donate'

/** The app only shows where to send money. It never handles a payment, and keeps no record of one. */
export default function DonatePage({ donate: { bank, link } }: { donate: Donate }) {
  const { t } = useLanguage()
  const heading = usePage(t('donate.title'))
  const toast = useToast()

  const copy = async (account: string) => {
    try {
      await navigator.clipboard.writeText(account)
      toast(t('donate.copied'))
    } catch {
      toast(t('donate.copyFailed'))
    }
  }

  return (
    <div className="mx-auto max-w-2xl pb-8">
      <PageHeadBack from="/about" ref={heading} title={t('donate.title')} />
      <div className="flex flex-col gap-6 px-4 pt-2">
        <p className="m-0">{t('donate.lede')}</p>
        {bank && (
          <section>
            <h2 className="m-0 mb-2 text-xl font-extrabold">{t('donate.transfer')}</h2>
            <div className="panel flex flex-col gap-4">
              <dl className="m-0 flex flex-col gap-3">
                <Detail label={t('donate.bank')}>{bank.bank}</Detail>
                <Detail label={t('donate.name')}>{bank.name}</Detail>
                <Detail label={t('donate.account')}><span className="text-2xl tabular-nums select-all">{bank.account}</span></Detail>
              </dl>
              <button type="button" className="btn-main btn-fit" onClick={() => void copy(bank.account)}>{t('donate.copy')}</button>
              <p className="m-0 text-muted">{bank.shown ? t('donate.checkShort', { name: bank.shown }) : t('donate.check')}</p>
            </div>
          </section>
        )}
        {link && (
          <section>
            <h2 className="m-0 mb-2 text-xl font-extrabold">{t('donate.online')}</h2>
            <p className="m-0 mb-3">{t('donate.onlineBody', { site: link.site })}</p>
            <a href={link.href} target="_blank" rel="noreferrer" className="btn-plain btn-fit float no-underline">{t('donate.onlineButton')}</a>
          </section>
        )}
      </div>
    </div>
  )
}

/** Bank details are in Latin letters in both languages. */
function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="m-0 text-lg font-bold break-words"><bdi dir="ltr" lang="en">{children}</bdi></dd>
    </div>
  )
}
