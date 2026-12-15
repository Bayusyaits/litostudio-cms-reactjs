// Google reCAPTCHA v2 checkbox for the signed-out forms. Does nothing without VITE_RECAPTCHA_SITE_KEY.
import { useCallback, useRef, useState } from 'react'

interface Recaptcha {
  render(el: HTMLElement, options: Record<string, unknown>): number
  reset(widget: number): void
}
type CaptchaWindow = Window & { grecaptcha?: Recaptcha; onRecaptchaLoad?: () => void }

const SITE_KEY = (import.meta.env.VITE_RECAPTCHA_SITE_KEY as string | undefined) ?? ''

let loading: Promise<Recaptcha> | undefined
function load(): Promise<Recaptcha> {
  loading ??= new Promise((resolve) => {
    const w = window as CaptchaWindow
    w.onRecaptchaLoad = () => resolve(w.grecaptcha!)
    const script = document.createElement('script')
    script.src = 'https://www.google.com/recaptcha/api.js?render=explicit&onload=onRecaptchaLoad'
    script.async = true
    document.head.appendChild(script)
  })
  return loading
}

/** Render `box` in the form; call take() before sending (null: not ticked) and reset() after. */
export function useCaptcha() {
  const token = useRef('')
  const widget = useRef<number>()
  const [missing, setMissing] = useState(false)

  const mount = useCallback((el: HTMLDivElement | null) => {
    if (!el || el.dataset.captcha) return
    el.dataset.captcha = '1'
    void load().then((api) => {
      widget.current = api.render(el, {
        sitekey: SITE_KEY,
        callback: (t: string) => { token.current = t; setMissing(false) },
        'expired-callback': () => { token.current = '' },
      })
    })
  }, [])

  return {
    box: SITE_KEY ? (
      <div>
        <div ref={mount} />
        {missing && <p role="alert" className="mt-1 text-xs text-[var(--cms-danger)]">Please complete the CAPTCHA.</p>}
      </div>
    ) : null,
    take(): string | null {
      if (!SITE_KEY) return ''
      setMissing(!token.current)
      return token.current || null
    },
    reset() {
      token.current = ''
      if (widget.current !== undefined) (window as CaptchaWindow).grecaptcha?.reset(widget.current)
    },
  }
}
