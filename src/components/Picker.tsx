import { Button, Header, Label, ListBox, ListBoxItem, Popover, Select, SelectValue, Text } from 'react-aria-components'
import type { ReactNode } from 'react'
import { Icon } from './Icon'

/** `lang` is the language of the name, where it is not the page's. `note` is a second name under the first, in English. */
export type Option = { id: string; name: string; lang?: string; note?: string }

type Props = {
  label: string
  hideLabel?: boolean
  options: Option[]
  value: string
  placeholder?: string
  hint?: string
  onChange: (id: string) => void
  /** Styles the button. Defaults to a form field. */
  look?: string
  icon?: ReactNode
  invalid?: boolean
}

/** A list to choose from. It is drawn by the app and not by the phone, so Dhivehi is always in Faruma. */
export function Picker({ label, hideLabel, options, value, placeholder, hint, onChange, look, icon, invalid }: Props) {
  return (
    <Select
      selectedKey={value || null}
      onSelectionChange={(key) => onChange(key === null ? '' : String(key))}
      placeholder={placeholder}
      isInvalid={invalid}
      className={look ? 'contents' : 'flex min-w-0 flex-col gap-1.5'}
    >
      <Label className={hideLabel ? 'sr-only' : 'text-lg font-bold'}>{label}</Label>
      <Button className={look ?? 'field flex h-13 items-center justify-between gap-2 text-start'}>
        <SelectValue className="truncate">{({ selectedText, defaultChildren }) => selectedText || defaultChildren}</SelectValue>
        {icon ?? <Icon name="down" size="small" />}
      </Button>
      {hint && <Text slot="description" className="text-base text-muted">{hint}</Text>}
      <PickerList>
        <Header className="sr-only">{label}</Header>
        {options.map((option) => (
          <PickerItem key={option.id} option={option} />
        ))}
      </PickerList>
    </Select>
  )
}

export function PickerList({ children }: { children: ReactNode }) {
  return (
    // square and in the page's colour, so that nothing behind the list shows past its round corners
    <Popover className="flex min-w-(--trigger-width) max-w-[calc(100vw-2rem)] flex-col bg-page text-ink">
      <div className="min-h-0 overflow-auto rounded-(--r-panel) border border-rule bg-card p-2 shadow-xl">
        <ListBox className="outline-none">{children}</ListBox>
      </div>
    </Popover>
  )
}

export function PickerItem({ option }: { option: Option }) {
  const { note } = option
  return (
    <ListBoxItem
      id={option.id}
      textValue={option.name}
      className={`${note ? 'picker-two' : ''} flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 text-lg font-medium -outline-offset-3 outline-ink data-[focused]:bg-soft data-[focus-visible]:outline-3 data-[selected]:font-bold`}
    >
      {({ isSelected }) => (
        <>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span lang={option.lang} className={note ? 'leading-snug font-bold' : ''}>{option.name}</span>
            {note && <span lang="en" className="text-base leading-snug font-medium text-muted">{note}</span>}
          </span>
          {isSelected && <Icon name="check" size="small" />}
        </>
      )}
    </ListBoxItem>
  )
}
