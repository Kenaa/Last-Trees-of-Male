import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

const Context = createContext<(message: string) => void>(() => {})
export const useToast = () => useContext(Context)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')
  const timer = useRef(0)
  const show = useCallback((text: string) => {
    clearTimeout(timer.current)
    setMessage(text)
    timer.current = window.setTimeout(() => setMessage(''), 5000)
  }, [])
  return (
    <Context value={show}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(1.5rem+var(--bar-height))] z-50 flex justify-center">
        {message && (
          <p className="m-0 rounded-(--r-ctl) border border-rule bg-action px-5 py-3 text-center text-base font-bold text-on-action">{message}</p>
        )}
      </div>
    </Context>
  )
}
