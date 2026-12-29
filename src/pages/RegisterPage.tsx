import { useMemo } from 'react'
import { FEWER, SearchBox, StatusChips } from '../components/Filters'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { LoadFailed, Loading, PageHead } from '../components/Shell'
import { TreeRow } from '../components/TreeRow'
import { useLanguage } from '../i18n'
import { useFilters } from '../lib/filters'
import { usePage, useRegister } from '../lib/hooks'
import { countByStatus, matches, SORTS, SPECIES, sortTrees, speciesOptions } from '../lib/register'
import type { Status, Tree } from '../lib/types'
import { WARDS, wardName } from '../lib/wards'

const NONE: Tree[] = []
/** With fewer trees than this, all of them are in view, and a choice of ward or species only takes up room. */
const MANY = 9
const CHIP = 'chip data-[focus-visible]:outline-3 data-[focus-visible]:outline-ink'

export default function RegisterPage() {
  const { t, lang } = useLanguage()
  const heading = usePage(t('nav.register'))
  const { register, failed, retry } = useRegister()
  const of = useFilters()
  const all = register?.trees ?? NONE
  const { q, status, ward, species } = of.filters
  const shown = useMemo(
    () => sortTrees(all.filter((tree) => matches(tree, { q, status, ward, species })), of.sort, lang),
    [all, q, status, ward, species, of.sort, lang],
  )
  const many = all.length >= MANY || Boolean(ward || species)
  const counts = useMemo(() => countByStatus(all), [all])
  const fewer = FEWER.filter((s) => counts[s] > 0 || s === status)
  const inUse = useMemo(() => {
    const ids = new Set(all.map((tree) => tree.species))
    return speciesOptions(lang, SPECIES.filter((s) => ids.has(s.id)))
  }, [all, lang])

  return (
    <div data-two-colours data-short={many ? undefined : true} className="mx-auto flex min-h-[calc(100dvh-var(--bar-height))] max-w-2xl flex-col side:min-h-dvh">
      <PageHead ref={heading} title={t('nav.register')} />
      <div className="px-4 pt-2 pb-1.5"><SearchBox of={of} /></div>
      <StatusChips of={of} trees={all} all>
        {fewer.length > 0 && (
          <Picker
            label={t('filter.label')}
            hideLabel
            look={CHIP}
            icon={<Icon name="down" size="small" />}
            value={fewer.includes(status as Status) ? status! : ''}
            placeholder={t('filter.more')}
            onChange={(id) => of.set({ status: id as Status })}
            options={fewer.map((s) => ({ id: s, name: `${t(`status.${s}`)} ${counts[s]}` }))}
          />
        )}
        {many && (
          <>
            <Picker
              label={t('tree.ward')}
              hideLabel
              look={CHIP}
              icon={<Icon name="down" size="small" />}
              value={ward || 'all'}
              onChange={(id) => of.set({ ward: id === 'all' ? null : id })}
              options={[{ id: 'all', name: t('filter.ward') }, ...WARDS.map(({ id }) => ({ id, name: wardName(id, lang) }))]}
            />
            <Picker
              label={t('tree.species')}
              hideLabel
              look={CHIP}
              icon={<Icon name="down" size="small" />}
              value={species || 'all'}
              onChange={(id) => of.set({ species: id === 'all' ? null : id })}
              options={[{ id: 'all', name: t('filter.species') }, ...inUse]}
            />
          </>
        )}
      </StatusChips>
      <section className="mt-2 flex-1 rounded-[var(--r-sheet)] bg-card px-4 pt-2 pb-8 side:mx-4 side:mb-4 side:flex-none side:rounded-(--r-panel) side:pb-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="m-0 text-lg font-extrabold" aria-live="polite">
            {shown.length === 1 ? t('count.one') : t('count.many', { n: shown.length })}
          </h2>
          {all.length > 1 && (
            <Picker
              label={t('sort.label')}
              hideLabel
              look="flex h-11 items-center gap-1.5 text-base font-bold"
              icon={<Icon name="sort" size="small" />}
              value={of.sort}
              onChange={(id) => of.set({ sort: id === 'newest' ? null : id })}
              options={SORTS.map((s) => ({ id: s, name: t(`sort.${s}`) }))}
            />
          )}
        </div>
        {failed && <LoadFailed retry={retry} />}
        {!register && !failed && <Loading />}
        {register && shown.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-8">
            <p className="m-0">{t(all.length ? 'filter.none' : 'filter.empty')}</p>
            {of.active && <button type="button" className="chip bg-soft" onClick={of.clear}>{t('filter.clear')}</button>}
          </div>
        )}
        <ul className="m-0 list-none p-0">
          {shown.map((tree) => (
            <li key={tree.id} className="[contain-intrinsic-size:auto_4.375rem] [content-visibility:auto]"><TreeRow tree={tree} /></li>
          ))}
        </ul>
      </section>
    </div>
  )
}
