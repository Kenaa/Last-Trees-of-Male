export type Donate = {
  bank: { bank: string; name: string; account: string; shown: string } | null
  link: { href: string; site: string } | null
}

/** Reads where donations go from the build settings. Null when nothing usable is there, and then the app does not mention donating. */
export function readDonate(env: Record<string, string | undefined>): Donate | null {
  const read = (key: string) => (env[key] ?? '').trim()
  const [bank, name, account] = [read('VITE_DONATE_BANK'), read('VITE_DONATE_NAME'), read('VITE_DONATE_ACCOUNT')]
  const url = readUrl(read('VITE_DONATE_LINK'))
  const donate = {
    bank: bank && name && account ? { bank, name, account, shown: read('VITE_DONATE_NAME_SHOWN') } : null,
    link: url?.protocol === 'https:' ? { href: url.href, site: url.hostname.replace(/^www\./, '') } : null,
  }
  return donate.bank || donate.link ? donate : null
}

// URL.parse would be shorter, but older iPhones do not have it, and this runs before the first page shows
function readUrl(text: string) {
  try {
    return new URL(text)
  } catch {
    return null
  }
}
