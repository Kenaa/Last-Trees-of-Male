import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useLanguage } from '../i18n'
import { latestRegister, loadRegister, onRegister } from './register'
import type { Register } from './types'

type State = { register: Register | null; failed: boolean; retry: () => void }

export function useRegister(): State {
  const register = useSyncExternalStore(onRegister, latestRegister)
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => {
    setFailed(false)
    loadRegister().catch(() => setFailed(true))
  }, [])
  useEffect(load, [load])
  return { register, failed: failed && !register, retry: load }
}

/** Goes back, or to this page when the app was opened here. */
export function useBack(otherwise: string) {
  const { to } = useLanguage()
  const navigate = useNavigate()
  const { key } = useLocation()
  return () => (key === 'default' ? navigate(to(otherwise)) : navigate(-1))
}

/** Names the page, and moves the reading position to its heading when a person arrives from another page. */
export function usePage(title: string) {
  const { t } = useLanguage()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    document.title = title === t('app') ? title : `${title} | ${t('app')}`
  }, [title, t])
  useEffect(() => {
    if (history.state?.idx > 0) heading.current?.focus({ preventScroll: true })
  }, [])
  return heading
}
