import { useSyncExternalStore } from 'react'

type InstallEvent = Event & { prompt: () => Promise<unknown> }

let offer: InstallEvent | null = null
let done = false
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())

// Chrome makes the offer once, early, so it has to be caught before the About page opens.
addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  offer = event as InstallEvent
  tell()
})
addEventListener('appinstalled', () => {
  offer = null
  done = true
  tell()
})

export type Install = 'installed' | 'offer' | 'steps'

function state(): Install {
  if (matchMedia('(display-mode: standalone)').matches || done) return 'installed'
  if (offer) return 'offer'
  return 'steps'
}

export const useInstall = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }, state)

export async function install() {
  await offer?.prompt()
  offer = null
  tell()
}
