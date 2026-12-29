/** How to install the app by hand, where the browser does not offer a button for it.
    The steps are only in English, because they quote menus that no phone or computer shows in Dhivehi. */
export type Guide = { device: string; computer: boolean; browser: string; intro?: string; steps: string[]; note?: string }

const ADD = 'Choose “Add to Home Screen”. You may have to scroll down to find it.'
const FINISH = 'Leave “Open as Web App” on if you see it, then tap Add.'

/** Safari, and every other browser on an iPhone or iPad. */
const appleTouch = (safari: boolean) => [
  safari ? 'Tap Share, the square with an arrow pointing up. If you don’t see it, tap the menu button beside the address first.' : 'Tap Share, the square with an arrow pointing up. It is in the address bar or in the menu.',
  ADD,
  FINISH,
]

/** Browsers name others in their user agent, so the order matters: Chrome comes after everything built on it, and Safari last. */
const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/OPR\/|OPT\/|OPiOS\//, 'Opera'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Version\/[\d.]+.* Safari\//, 'Safari'],
]
/** Facebook, Instagram and other apps that open links in a window of their own. */
const INSIDE_APP = /FBAN|FBAV|FB_IAB|Instagram|\bLine\/|; wv\)/

export function guideFor(ua: string, touchPoints: number): Guide {
  // iPads say they are Macs, but Macs have no touch screen
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)
  const apple = iPad || /iPhone|iPod/.test(ua)
  const android = /Android/.test(ua)
  const device = iPad ? 'iPad'
    : apple ? 'iPhone'
    : android ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet')
    : /Windows/.test(ua) ? 'Windows PC'
    : /Macintosh/.test(ua) ? 'Mac'
    : /CrOS/.test(ua) ? 'Chromebook'
    : 'computer'
  const browser = BROWSERS.find(([is]) => is.test(ua))?.[1] ?? ''
  const at = { device, browser, computer: !apple && !android }

  // on an iPhone or iPad only real browsers put Safari in their name
  if ((apple || android) && (INSIDE_APP.test(ua) || (apple && !/Safari\//.test(ua))))
    return {
      ...at,
      browser: '',
      intro: 'This page is open inside another app, which cannot install it. Open it in your browser first.',
      steps: ['Open the menu, usually three dots in a corner of the screen.', apple ? 'Choose “Open in Safari” or “Open in browser”.' : 'Choose “Open in Chrome” or “Open in browser”.', 'Come back to this page there. It will show you what to do next.'],
    }
  if (apple) return { ...at, steps: appleTouch(browser === 'Safari') }
  if (android) {
    if (browser === 'Samsung Internet') return { ...at, steps: ['Tap the menu, the three lines at the bottom.', 'Tap “Add page to”, then “Home screen”.', 'Tap Add.'] }
    if (browser === 'Firefox') return { ...at, steps: ['Tap the menu, the three dots.', 'Tap “Install” or “Add to Home screen”.', 'Tap “Add automatically”, or drag the icon to where you want it.'] }
    return { ...at, steps: ['Tap the menu, the three dots.', 'Tap “Add to Home screen” or “Install app”.', 'Tap Install.'], note: 'If the app is already installed, open it from your home screen.' }
  }
  if (browser === 'Chrome')
    return { ...at, steps: ['Click the menu, the three dots at the top right.', 'Choose “Cast, save, and share”, then “Install page as app”.', 'Click Install.'], note: 'If the app is already installed, the menu offers to open it instead.' }
  if (browser === 'Edge')
    return { ...at, steps: ['Click the menu, the three dots at the top right.', 'Choose “More tools”, then “Apps”, then “Install this site as an app”.', 'Click Install.'], note: 'If the app is already installed, the menu offers to open it instead.' }
  if (browser === 'Safari' && Number(/Version\/(\d+)/.exec(ua)?.[1]) >= 17)
    return { ...at, steps: ['In the menu bar at the top of the screen, click File.', 'Choose “Add to Dock”.', 'Click Add.'], note: 'This needs macOS Sonoma or later. On an older Mac, open this page in Chrome or Edge.' }
  if (browser === 'Firefox' && device === 'Windows PC')
    return { ...at, steps: ['Click the web apps button in the address bar.', 'If Windows asks to pin the app to the taskbar, choose Yes.'], note: 'If the button is not there, update Firefox, or open this page in Chrome or Edge.' }
  return { ...at, intro: `${browser || 'This browser'} cannot install the app on this ${device}.`, steps: ['Open this page in Chrome or Edge.', 'Come back to this part of the page. It will show you what to do next.'] }
}
