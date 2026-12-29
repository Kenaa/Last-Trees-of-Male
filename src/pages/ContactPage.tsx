import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { TextField } from '../components/Fields'
import { canAnswer, LongField, MessageForm } from '../components/MessageForm'
import { PageHeadBack } from '../components/Shell'
import { useLanguage } from '../i18n'
import { usePage } from '../lib/hooks'
import { readMessage, type ContactMessage } from '../lib/message'

const STORE = 'contact-message'
/** People may leave out how to reach them, but a number or address that is there has to work. */
const badContact = (contact: string) => Boolean(contact.trim()) && !canAnswer(contact)
const wrong = ({ message, contact }: ContactMessage) => (!message.trim() ? 'message' : badContact(contact) ? 'contact' : undefined)

/** Corrections, requests to take something down, and anything else. Nothing sent from here is ever shown on the site. */
export default function ContactPage() {
  const { t } = useLanguage()
  const heading = usePage(t('contact.title'))
  const [params] = useSearchParams()
  const [message, setMessage] = useState(() => {
    const kept = readMessage<ContactMessage>(STORE, { tree: '', message: '', name: '', contact: '', website: '' })
    return { ...kept, tree: params.get('tree')?.slice(0, 40) || kept.tree }
  })
  const change = (part: Partial<ContactMessage>) => setMessage((now) => ({ ...now, ...part }))
  return (
    <div data-form-page className="mx-auto flex min-h-[calc(100dvh-var(--bar-height))] max-w-2xl flex-col side:min-h-dvh">
      <PageHeadBack from="/about" ref={heading} title={t('contact.title')} />
      <MessageForm kind="contact" store={STORE} message={message} onChange={change} wrong={wrong} sentBody="contact.sentBody">
        {(checked) => (
          <>
            <p className="m-0">{t('contact.lede')}</p>
            <TextField tight id="tree" label={t('contact.tree')} hint={t('contact.treeHint')} value={message.tree} onChange={(tree) => change({ tree })} max={40} exact />
            <LongField label={t('contact.message')} hint={t('contact.messageHint')} value={message.message} onChange={(text) => change({ message: text })} error={checked && !message.message.trim() ? t('err.contactMessage') : undefined} />
            <TextField tight id="name" label={t('island.name')} hint={t('contact.nameHint')} value={message.name} onChange={(name) => change({ name })} autoComplete="name" max={80} />
            <TextField tight id="contact" label={t('island.contact')} hint={t('contact.contactHint')} value={message.contact} onChange={(contact) => change({ contact })} max={120} exact error={checked && badContact(message.contact) ? t('err.contactWrong') : undefined} />
          </>
        )}
      </MessageForm>
    </div>
  )
}
