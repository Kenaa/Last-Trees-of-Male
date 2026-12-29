import { useState, type Ref } from 'react'
import { ErrorText } from './Fields'

const LENGTH = 6

type Props = { id: string; label: string; value: string; onChange: (value: string) => void; error?: string; ref?: Ref<HTMLInputElement> }

/**
 * One leaf for each digit of a code. It is a single field with six boxes drawn under it, so that a phone can fill in
 * the whole code, a pasted code lands in every box, and a screen reader hears one field and not six.
 */
export function CodeField({ id, label, value, onChange, error, ref }: Props) {
  /** The digits that are selected, for "Select all". The field's own colours are hidden. */
  const [picked, setPicked] = useState([0, 0])
  const write = (text: string) => {
    const digits = text.replace(/\D/g, '')
    const added = digits.startsWith(value) ? digits.slice(value.length) : digits
    setPicked([0, 0])
    if (digits.length <= LENGTH) onChange(digits)
    // a whole code pasted after some digits, or the first digit after a wrong code, starts again
    else if (error || added.length >= LENGTH) onChange(added.slice(0, LENGTH))
  }
  const at = Math.min(value.length, LENGTH - 1)
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-lg font-bold">{label}</label>
      <div dir="ltr" className="group relative max-w-96">
        <input
          ref={ref}
          id={id}
          name={id}
          inputMode="numeric"
          autoComplete="one-time-code"
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => write(e.target.value)}
          onSelect={({ currentTarget: field }) => {
            const [from, to] = [field.selectionStart ?? 0, field.selectionEnd ?? 0]
            // the next digit always goes in the marked box, wherever the finger landed
            if (from === to && to < field.value.length) field.setSelectionRange(field.value.length, field.value.length)
            setPicked([from, to])
          }}
          className="code-input absolute inset-0 z-10 h-full w-full"
        />
        <div aria-hidden="true" className="grid grid-cols-6 gap-2">
          {Array.from({ length: LENGTH }, (_, i) => (
            <span
              key={i}
              data-digit
              className={`flex h-16 items-center justify-center rounded-(--r-field) border-field text-[1.75rem] leading-none font-bold tabular-nums ${error ? 'border-[3px]' : 'border-[1.5px]'} ${i >= picked[0]! && i < picked[1]! ? 'bg-selected' : 'bg-card'} ${i === at ? 'outline-offset-1 outline-ink group-focus-within:outline-3' : ''}`}
            >
              {value[i]}
            </span>
          ))}
        </div>
      </div>
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </div>
  )
}
