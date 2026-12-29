import { PageHead } from '../components/Shell'
import { useLanguage } from '../i18n'
import { usePage } from '../lib/hooks'

/** Shown when a page breaks or a part of the app does not arrive. Loading again also gets the parts of a newer version. */
export default function FailedPage() {
  const { t } = useLanguage()
  const heading = usePage(t('page.failed'))
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 pb-8">
      <PageHead ref={heading} title={t('page.failed')} />
      <div className="flex flex-col gap-4 px-4">
        <p className="m-0 text-lg">{t('page.failedHint')}</p>
        <button type="button" className="btn-main btn-fit" onClick={() => location.reload()}>{t('tryAgain')}</button>
      </div>
    </div>
  )
}
