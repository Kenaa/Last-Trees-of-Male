import { useState } from 'react'
import { TextField } from '../components/Fields'
import { LongField, MessageForm } from '../components/MessageForm'
import { PageHeadBack } from '../components/Shell'
import { useLanguage } from '../i18n'
import { usePage } from '../lib/hooks'
import { readMessage, type VolunteerMessage } from '../lib/message'
import { isEmail } from '../lib/moderate'

const STORE = 'moderator-offer'
const wrong = ({ name, email }: VolunteerMessage) => (!name.trim() ? 'name' : !isEmail(email) ? 'email' : undefined)

/** An offer to become a moderator. It lets nobody in: the owner reads it and decides whom to invite. */
export default function VolunteerPage() {
  const { t } = useLanguage()
  const heading = usePage(t('volunteer.title'))
  const [message, setMessage] = useState(() => readMessage<VolunteerMessage>(STORE, { name: '', email: '', message: '', website: '' }))
  const change = (part: Partial<VolunteerMessage>) => setMessage((now) => ({ ...now, ...part }))
  return (
    <div data-form-page className="mx-auto flex min-h-[calc(100dvh-var(--bar-height))] max-w-2xl flex-col side:min-h-dvh">
      <PageHeadBack from="/about" ref={heading} title={t('volunteer.title')} />
      <MessageForm kind="volunteer" store={STORE} message={message} onChange={change} wrong={wrong} sentBody="volunteer.sentBody">
        {(checked) => (
          <>
            <p className="m-0">{t('volunteer.lede')}</p>
            <TextField tight id="name" label={t('island.name')} value={message.name} onChange={(name) => change({ name })} autoComplete="name" max={80} error={checked && !message.name.trim() ? t('err.islandName') : undefined} />
            <TextField tight id="email" type="email" label={t('volunteer.email')} hint={t('volunteer.emailHint')} value={message.email} onChange={(email) => change({ email })} autoComplete="email" max={120} error={checked && !isEmail(message.email) ? t('err.volunteerEmail') : undefined} />
            <LongField label={t('volunteer.message')} hint={t('volunteer.messageHint')} value={message.message} onChange={(text) => change({ message: text })} />
          </>
        )}
      </MessageForm>
    </div>
  )
}
