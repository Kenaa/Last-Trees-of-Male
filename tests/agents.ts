const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
const PHONE = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)'
const BLINK = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'

/** What each browser says it is, and what the About page should make of it. */
export const AGENTS = [
  { name: 'Safari on an iPhone', ua: `${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`, touch: 5, title: 'iPhone, in Safari', step: 'beside the address' },
  { name: 'Chrome on an iPhone', ua: `${IPHONE} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, touch: 5, title: 'iPhone, in Chrome', step: 'Add to Home Screen' },
  { name: 'Facebook on an iPhone', ua: `${IPHONE} Mobile/22H20 [FBAN/FBIOS;FBAV/540.0.0.0]`, touch: 5, title: 'iPhone', step: 'Open in Safari' },
  { name: 'Safari on an iPad', ua: `${MAC} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15`, touch: 5, title: 'iPad, in Safari', step: 'Add to Home Screen' },
  { name: 'Chrome on an Android phone', ua: `${PHONE} Chrome/143.0.0.0 Mobile Safari/537.36`, touch: 5, title: 'Android phone, in Chrome', step: 'Add to Home screen' },
  { name: 'Chrome on an Android tablet', ua: `${PHONE} Chrome/143.0.0.0 Safari/537.36`, touch: 5, title: 'Android tablet, in Chrome', step: 'Add to Home screen' },
  { name: 'Samsung Internet', ua: `${PHONE} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`, touch: 5, title: 'Android phone, in Samsung Internet', step: 'Add page to' },
  { name: 'Firefox on an Android phone', ua: 'Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0', touch: 5, title: 'Android phone, in Firefox', step: 'Add automatically' },
  { name: 'Instagram on an Android phone', ua: 'Mozilla/5.0 (Linux; Android 15; SM-S921B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Instagram/410.0.0.0', touch: 5, title: 'Android phone', step: 'Open in Chrome' },
  { name: 'Chrome on a PC', ua: `${WINDOWS} ${BLINK}`, touch: 0, title: 'Windows PC, in Chrome', step: 'Install page as app' },
  { name: 'Edge on a PC with a touch screen', ua: `${WINDOWS} ${BLINK} Edg/143.0.0.0`, touch: 10, title: 'Windows PC, in Edge', step: 'Install this site as an app' },
  { name: 'Firefox on a PC', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0', touch: 0, title: 'Windows PC, in Firefox', step: 'web apps button' },
  { name: 'Safari on a Mac', ua: `${MAC} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15`, touch: 0, title: 'Mac, in Safari', step: 'Add to Dock' },
  { name: 'Chrome on a Mac', ua: `${MAC} ${BLINK}`, touch: 0, title: 'Mac, in Chrome', step: 'Install page as app' },
  { name: 'Firefox on a Mac', ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:146.0) Gecko/20100101 Firefox/146.0', touch: 0, title: 'Mac, in Firefox', step: 'Chrome or Edge' },
]
