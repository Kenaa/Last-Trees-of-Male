import { useState } from 'react'
import { TextField } from '../components/Fields'
import { canAnswer, LongField, MessageForm } from '../components/MessageForm'
import { PageHeadBack } from '../components/Shell'
import { useLanguage } from '../i18n'
import { usePage } from '../lib/hooks'
import { readMessage, type IslandMessage } from '../lib/message'

const STORE = 'island-request'
const wrong = ({ name, island, contact }: IslandMessage) => (!name.trim() ? 'name' : !island.trim() ? 'island' : !canAnswer(contact) ? 'contact' : undefined)

export default function IslandPage() {
  const { t } = useLanguage()
  const heading = usePage(t('island.title'))
  const [message, setMessage] = useState(() => readMessage<IslandMessage>(STORE, { name: '', island: '', contact: '', message: '', website: '' }))
  const change = (part: Partial<IslandMessage>) => setMessage((now) => ({ ...now, ...part }))
  return (
    <div data-form-page className="mx-auto flex min-h-[calc(100dvh-var(--bar-height))] max-w-2xl flex-col side:min-h-dvh">
      <PageHeadBack from="/about" ref={heading} title={t('island.title')} />
      <MessageForm kind="island" store={STORE} message={message} onChange={change} wrong={wrong} sentBody="island.sentBody">
        {(checked) => (
          <>
            <p className="m-0">{t('island.lede')}</p>
            <TextField tight id="name" label={t('island.name')} value={message.name} onChange={(name) => change({ name })} autoComplete="name" max={80} error={checked && !message.name.trim() ? t('err.islandName') : undefined} />
            <TextField tight id="island" label={t('island.island')} value={message.island} onChange={(island) => change({ island })} max={80} error={checked && !message.island.trim() ? t('err.islandWhere') : undefined} />
            <TextField tight id="contact" label={t('island.contact')} hint={t('island.contactHint')} value={message.contact} onChange={(contact) => change({ contact })} max={120} exact error={checked && !canAnswer(message.contact) ? t('err.islandContact') : undefined} />
            <LongField label={t('island.message')} hint={t('island.messageHint')} value={message.message} onChange={(text) => change({ message: text })} />
          </>
        )}
      </MessageForm>
    </div>
  )
}
