import { defineConfig } from '@playwright/test'

const PORT = 4180
const address = (port: number) => `http://localhost:${port}/Last-Trees-of-Male/`

/** The app as it is published, and the app with Dhivehi switched on, so that it keeps working until it is needed. */
// two previews of one project, each with its own port and folder, hence --bypass-lock
// made up, so the donation page can be checked. The real details go in .env.production.
const DONATE = { VITE_DONATE_BANK: 'Test Bank', VITE_DONATE_NAME: 'Test Name', VITE_DONATE_ACCOUNT: '0000000000000', VITE_DONATE_NAME_SHOWN: 'TST.NAME', VITE_DONATE_LINK: 'https://donate.example/trees' }

const server = (port: number, dhivehi: 'on' | 'off', folder: string) => ({
  command: `npm run build && npx vite preview --port ${port} --strictPort --bypass-lock`,
  env: { VITE_SUBMIT_URL: 'https://script.google.com/macros/s/test/exec', VITE_DHIVEHI: dhivehi, VITE_PHOTO_URL: `http://localhost:${PORT + 2}`, OUT_DIR: folder, ...DONATE },
  port,
  reuseExistingServer: !process.env.CI,
  timeout: 120_000,
})

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    actionTimeout: 8_000,
    // only the offline tests need it, and it would hide the pretend answers from Google
    serviceWorkers: 'block',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'english', grepInvert: /@dhivehi/, use: { baseURL: address(PORT) } },
    { name: 'dhivehi', grep: /@dhivehi|@both/, use: { baseURL: address(PORT + 1) } },
  ],
  webServer: [{ command: `node tests/photo-server.mjs ${PORT + 2}`, port: PORT + 2, reuseExistingServer: !process.env.CI }, server(PORT, 'off', 'dist'), server(PORT + 1, 'on', 'dist-dhivehi')],
})
