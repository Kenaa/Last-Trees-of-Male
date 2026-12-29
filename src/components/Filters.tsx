import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { useLanguage } from '../i18n'
import type { useFilters } from '../lib/filters'
import { countByStatus } from '../lib/register'
import type { Status, Tree } from '../lib/types'
import { Icon } from './Icon'
import { TreeMark } from './TreeMark'

type Props = { of: ReturnType<typeof useFilters> }

/** `name` puts the app's name inside the box until somebody searches, so the map needs one bar and not two. */
export function SearchBox({ of, name, end, look = 'h-12' }: Props & { name?: React.ReactNode; end?: React.ReactNode; look?: string }) {
  const { t } = useLanguage()
  const { q } = of.filters
  // The address follows a moment later, so a box that showed the address would lose letters and move the cursor.
  const [text, setText] = useState(q)
  const typed = useRef(0)
  const seen = useRef(0)
  const state = useLocation().state as { typed?: number } | null
  useEffect(() => {
    // Each change from this box carries the next number. Any other change came from a button, a link or the back button.
    const number = state?.typed ?? 0
    if (number > seen.current && number <= typed.current) seen.current = number
    else setText(q)
  }, [q, state])
  const write = (words: string) => {
    typed.current += 1
    setText(words)
    of.set({ q: words }, { typed: typed.current })
  }
  return (
    <div role="search" className={`group @container flex items-center gap-2.5 rounded-(--r-ctl) border-[1.5px] border-field bg-card px-4 text-ink has-focus-visible:outline-3 has-focus-visible:outline-ink ${look}`}>
      <Icon name="search" size="small" />
      <div className="relative h-full min-w-0 flex-1">
      {name}
      <input
        type="search"
        name="q"
        enterKeyHint="search"
        aria-label={t('search')}
        placeholder={t('search')}
        value={text}
        onChange={(e) => write(e.target.value)}
        className={`absolute inset-0 h-full w-full border-0 bg-transparent text-base text-inherit outline-none ${name ? 'not-focus:placeholder:text-transparent' : ''} [&::-webkit-search-cancel-button]:appearance-none`}
      />
      </div>
      {text ? (
        <button type="button" aria-label={t('filter.clear')} onClick={() => write('')} className="press -me-2.5 flex size-11 items-center justify-center rounded-(--r-icon)">
          <Icon name="close" size="small" />
        </button>
      ) : end}
    </div>
  )
}

/** The less common states. The register keeps them in a list, so the trees start higher on a small phone. */
export const FEWER: Status[] = ['cutback', 'threatened', 'relocated']
const ORDER: Status[] = ['standing', 'lost', 'cutback', 'threatened', 'relocated']

/** On a narrow phone the usual states still fit on one line. */
const SMALL = '@max-[23rem]:gap-1.5 @max-[23rem]:px-2.5 @max-[23rem]:text-[0.9375rem]'

export function StatusChips({ of, trees, all, children }: Props & { trees: Tree[]; all?: boolean; children?: React.ReactNode }) {
  const { t } = useLanguage()
  const counts = countByStatus(trees)
  const now = of.filters.status
  return (
    <div role="group" aria-label={t('filter.label')} className="chips @container py-1">
      {all && (
        <button type="button" className={`chip ${SMALL}`} aria-pressed={!now} onClick={() => of.set({ status: null })}>
          {t('all')}
          <span className="font-medium">{trees.length}</span>
        </button>
      )}
      {ORDER.filter((s) => s === 'standing' || s === 'lost' || (!all && s === now)).map((s) => (
        <button key={s} type="button" className={`chip ps-2.5 ${SMALL} @max-[23rem]:ps-1.5`} aria-pressed={now === s} onClick={() => of.set({ status: now === s ? null : s })}>
          <span className={now === s ? 'flex rounded-full bg-card p-0.5' : 'contents'}>
            <TreeMark status={s} size={now === s ? 22 : 26} />
          </span>
          {t(`status.${s}`)}
          <span className="font-medium">{counts[s]}</span>
        </button>
      ))}
      {children}
    </div>
  )
}
