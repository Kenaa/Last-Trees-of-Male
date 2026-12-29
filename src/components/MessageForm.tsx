import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { translate, useLanguage, type Key } from '../i18n'
import { sendMessage, writeMessage, type Outcome } from '../lib/message'
import { ErrorText, LabelRow } from './Fields'

type Props<T> = {
  kind: 'island' | 'contact' | 'volunteer'
  /** Where the message is kept on this phone until it is sent. */
  store: string
  message: T
  onChange: (change: Partial<T>) => void
  /** The first field that has to be put right, by its id. */
  wrong: (message: T) => string | undefined
  sentBody: Key
  children: (checked: boolean) => ReactNode
}

/** What the private forms share: keeping the message, sending it, and saying how that went. */
export function MessageForm<T extends { website: string }>({ kind, store, message, onChange, wrong, sentBody, children }: Props<T>) {
  const { t, to, lang } = useLanguage()
  const [checked, setChecked] = useState(false)
  const [state, setState] = useState<'open' | 'busy' | Outcome>('open')
  const form = useRef<HTMLFormElement>(null)
  const thanks = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (state === 'sent') thanks.current?.focus()
    else writeMessage(store, message)
  }, [store, message, state])

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (state === 'busy') return
    setChecked(true)
    const first = wrong(message)
    if (first) return form.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
    setState('busy')
    const outcome = await sendMessage(kind, message, lang)
    if (outcome === 'sent') writeMessage(store, null)
    setState(outcome)
  }

  if (state === 'sent')
    return (
      <div className="flex flex-col gap-4 px-4 pt-3" role="status">
        <p ref={thanks} tabIndex={-1} className="m-0 text-xl font-bold outline-none">{t('island.sent')}</p>
        <p className="m-0">{t(sentBody)}</p>
        <Link to={to('/')} className="btn-main btn-fit no-underline">{t('sent.map')}</Link>
      </div>
    )
  return (
    <form ref={form} noValidate onSubmit={send} className="flex flex-1 flex-col gap-3.5 px-4 pt-1">
      {children(checked)}
      {/* People never see this. A program that fills in everything gives itself away. */}
      <div hidden>
        <label>
          {translate('en', 'close')}
          <input tabIndex={-1} autoComplete="off" value={message.website} onChange={(e) => onChange({ website: e.target.value } as Partial<T>)} />
        </label>
      </div>
      {/* Always in view, and clear of the round Add button that stands a little above the bar. */}
      <div className="sticky bottom-(--bar-height) z-10 -mx-4 mt-auto flex flex-col gap-2 bg-page px-4 pt-1 pb-6.5 side:pb-4 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-4 before:bg-linear-to-t before:from-page before:to-transparent side:bottom-0 [@media(height<20rem)]:static">
        <div role="alert">
          {state === 'failed' && <ErrorText>{t('island.failed')}</ErrorText>}
          {state === 'off' && <ErrorText>{t('island.off')}</ErrorText>}
        </div>
        <button type="submit" className="btn-main btn-end" aria-disabled={state === 'busy'}>{state === 'busy' ? t('add.sending') : t('island.send')}</button>
      </div>
    </form>
  )
}

/** Takes the room that is left on the screen, and grows with what is written, so the page scrolls only for a long message. */
export function LongField({ label, hint, error, value, onChange }: { label: string; hint: string; error?: string; value: string; onChange: (value: string) => void }) {
  const box = 'col-start-1 row-start-1 min-h-16 w-full px-4 py-2 text-lg'
  return (
    <div className="flex flex-1 flex-col gap-1.5">
      <LabelRow id="message" label={label} hint={hint} />
      <div className="grid flex-1">
        {/* the same words, unseen, give the box its height */}
        <div aria-hidden="true" dir="auto" className={`${box} invisible border-[1.5px] whitespace-pre-wrap [overflow-wrap:anywhere]`}>{value}{'\u200b'}</div>
        <textarea
          id="message"
          name="message"
          dir="auto"
          rows={1}
          maxLength={2000}
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'message-error message-hint' : 'message-hint'}
          onChange={(e) => onChange(e.target.value)}
          className={`field ${box} resize-none overflow-hidden ${error ? 'border-[3px]' : ''}`}
        />
      </div>
      <ErrorText id="message-error">{error}</ErrorText>
    </div>
  )
}

/** Something that looks like an email address or a phone number. */
export const canAnswer = (contact: string) => /@|\d{6}/.test(contact.replace(/[\s-]/g, ''))
