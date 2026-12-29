import { Link } from 'react-router'
import { LoadFailed, Loading, PageHead } from '../components/Shell'
import { TreeMark } from '../components/TreeMark'
import { TreeNames, TreePlace } from '../components/TreeRow'
import { photoAt } from '../config'
import { useLanguage } from '../i18n'
import { formatDate } from '../lib/format'
import { usePage, useRegister } from '../lib/hooks'
import { lossesByYear, lossOf } from '../lib/register'
import { REASONS, type Reason } from '../lib/types'

export default function LostPage() {
  const { t, to, lang } = useLanguage()
  const heading = usePage(t('lost.title'))
  const { register, failed, retry } = useRegister()
  const years = lossesByYear(register?.trees ?? [])
  return (
    <div className="mx-auto max-w-2xl pb-8">
      <PageHead ref={heading} title={t('lost.title')} />
      <div className="flex flex-col gap-5.5 px-4 pt-3">
        {failed && <LoadFailed retry={retry} />}
        {!register && !failed && <Loading />}
        {register && years.length === 0 && <p className="m-0">{t('lost.none')}</p>}
        {years.map(([year, trees]) => (
          <section key={year ?? 0} className="flex flex-col gap-2">
            <h2 className="m-0 text-xl font-extrabold">{year ?? t('lost.undated')}</h2>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {trees.map((tree) => {
                const loss = lossOf(tree)
                const known = REASONS.includes(loss?.reason as Reason)
                const photo = tree.photos[0]
                const parts = [tree.status === 'relocated' && t('status.relocated'), formatDate(loss?.date, lang, { year: false }).replace(String(year), ''), t(`reason.${known ? (loss!.reason as Reason) : 'unknown'}`)]
                return (
                  <li key={tree.id}>
                    <Link to={to(`/tree/${tree.id}`)} className="press panel grid grid-cols-[48px_minmax(0,1fr)] items-center gap-x-4 overflow-hidden text-ink no-underline">
                      {photo && <img src={photoAt(photo.src)} alt="" loading="lazy" decoding="async" style={{ backgroundImage: `url("${photoAt(photo.thumb)}")` }} className="col-span-2 bg-cover bg-[50%_30%] -mx-4 -mt-4 mb-4 aspect-[4/3] max-h-[min(30rem,55dvh)] w-[calc(100%+2rem)] max-w-none object-cover object-[50%_30%]" />}
                      <TreeMark status={tree.status} size={48} />
                      <span className="flex flex-col gap-0.5">
                        <TreeNames tree={tree} />
                        <span className="text-base text-muted"><TreePlace tree={tree} /></span>
                        <span className="text-base font-bold">{parts.filter((p) => p && p.trim()).join(lang === 'dv' ? '، ' : '. ')}</span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
