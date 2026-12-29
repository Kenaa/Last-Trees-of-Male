import { useMemo, useState } from 'react'
import { Button, ComboBox, Group, Input, Label } from 'react-aria-components'
import { useLanguage } from '../i18n'
import { findSpecies, speciesOptions } from '../lib/register'
import { Icon } from './Icon'
import { PickerItem, PickerList } from './Picker'

/** The trees people are most likely to be looking at in Malé. */
const COMMON = ['ficus-benghalensis', 'thespesia-populnea', 'pterocarpus-indicus', 'terminalia-catappa']

type Props = { species: string; text: string; onChange: (species: string, text: string) => void }

export function SpeciesField({ species, text, onChange }: Props) {
  const { t, lang } = useLanguage()
  const all = useMemo(() => speciesOptions(lang), [lang])
  const typed = species ? '' : text.trim()
  // the button shows every tree, whatever has been typed so far
  const [whole, setWhole] = useState(false)
  const options = useMemo(() => (whole ? all : findSpecies(all, typed)), [all, typed, whole])
  const common = COMMON.map((id) => all.find((s) => s.id === id)).filter((s) => s !== undefined)
  // a record begun in the other language, or before the names changed, still shows the name in the list
  const shown = all.find((s) => s.id === species)?.name ?? text

  return (
    <div className="flex flex-col gap-2">
      <ComboBox
        allowsCustomValue
        allowsEmptyCollection
        menuTrigger="input"
        items={options}
        selectedKey={species || null}
        inputValue={shown}
        onOpenChange={(open, trigger) => open && setWhole(trigger === 'manual')}
        onInputChange={(value) => {
          if (value === shown) return
          setWhole(false)
          onChange('', value)
        }}
        onSelectionChange={(key) => {
          const found = all.find((s) => s.id === key)
          if (found) onChange(found.id, found.name)
        }}
      >
        <Label className="sr-only">{t('add.species')}</Label>
        {/* two things to press, so two boxes: a white one to type in, and a tinted button that opens the list */}
        <Group className="flex flex-wrap gap-2">
          <div className="field flex h-13 min-w-36 flex-1 items-center gap-2.5 pe-2">
            <Icon name="search" size="small" />
            <Input name="species" placeholder={t('add.speciesType')} className="h-full min-w-0 flex-1 border-0 bg-transparent text-ink outline-none" />
          </div>
          <Button aria-label={t('add.speciesShow')} className="press group flip flex min-h-13 items-center gap-1.5 rounded-(--r-field) bg-selected ps-4 pe-3 text-base font-bold whitespace-nowrap text-ink">
            {t('add.speciesList')}
            <span className="transition-transform group-aria-expanded:rotate-180">
              <Icon name="down" size="small" />
            </span>
          </Button>
        </Group>
        <PickerList>
          {options.map((s) => (
            <PickerItem key={s.id} option={s} />
          ))}
        </PickerList>
      </ComboBox>
      <p className="m-0 text-base text-muted" role="status">{typed && !findSpecies(all, typed).length ? t('add.speciesNone') : t('add.speciesHint')}</p>
      <div className="grid grid-cols-2 gap-2 pt-1">
        {common.map((s, i) => (
          <button key={s.id} type="button" aria-pressed={species === s.id} onClick={() => (species === s.id ? onChange('', '') : onChange(s.id, s.name))} className={`chip h-auto min-h-16 flex-col justify-center gap-0.5 px-2 py-2 text-lg leading-snug whitespace-normal ${i % 4 === 1 || i % 4 === 2 ? 'flip' : ''}`}>
            <span lang={s.lang}>{s.name}</span>
            {s.note && <span lang="en" className="text-base leading-snug font-medium">{s.note}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
