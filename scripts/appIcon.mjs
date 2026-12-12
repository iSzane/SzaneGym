// App-Icon: grüner Pump-Arm (lucide „Biceps Flexed“) auf der dunklen Kartenfarbe der App.
// Erzeugt public/favicon.svg (Quelle für PWA/iOS via `npm run icons`) und die Android-Launcher-Icons.
// Aufruf: node scripts/appIcon.mjs
import fs from 'node:fs'
import { execSync } from 'node:child_process'
import sharp from 'sharp'

const GREEN = '#4ade80'
const BG = '#15181d'
const ARM = [
  'M12.409 13.017A5 5 0 0 1 22 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 0 1 3 3 2 2 0 0 1-2 2c-1.105 0-1.64-.444-2-1',
  'M15 14a5 5 0 0 0-7.584 2',
  'M9.964 6.825C8.019 7.977 9.5 13 8 15',
]

/** Arm zentriert; size = Kantenlänge des Arm-Feldes in px innerhalb einer 512er-Fläche */
function arm(size) {
  const s = size / 24
  const o = (512 - size) / 2
  const paths = ARM.map((d) => `<path d="${d}"/>`).join('')
  const g = (extra) => `<g transform="translate(${o} ${o}) scale(${s})" fill="none" stroke="${GREEN}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${extra}>${paths}</g>`
  return `<g filter="url(#glow)" opacity="0.5">${g('')}</g>${g('')}`
}

const defs = `<defs>
  <radialGradient id="bg" cx="50%" cy="30%" r="80%">
    <stop offset="0" stop-color="#1e2229"/>
    <stop offset="1" stop-color="${BG}"/>
  </radialGradient>
  <filter id="glow" filterUnits="userSpaceOnUse" x="0" y="0" width="512" height="512"><feGaussianBlur stdDeviation="16"/></filter>
</defs>`

/** Volles Icon (eckig mit Rundung, rund oder ohne Form) */
function icon({ shape = 'square', armSize = 300 } = {}) {
  const bg =
    shape === 'circle' ? `<circle cx="256" cy="256" r="256" fill="url(#bg)"/>` : shape === 'none' ? '' : `<rect width="512" height="512" rx="${shape === 'full' ? 0 : 112}" fill="url(#bg)"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}${bg}${arm(armSize)}</svg>`
}

const out = (p, svg, size) => sharp(Buffer.from(svg)).resize(size, size).png().toFile(p)

if (process.argv[2] === 'preview') {
  await out(process.argv[3], icon(), 512)
  process.exit(0)
}

fs.writeFileSync('public/favicon.svg', icon() + '\n')
// Favicon (.ico) und PWA-Größen aus dem SVG
execSync('npx pwa-assets-generator', { stdio: 'inherit' })
// iPhone (Home-Bildschirm) und maskierbares PWA-Icon randlos – iOS/Android schneiden die Form selbst zu
await out('public/apple-touch-icon-180x180.png', icon({ shape: 'full' }), 180)
await out('public/maskable-icon-512x512.png', icon({ shape: 'full', armSize: 250 }), 512)

// Android: Launcher (alt), rund und adaptiv (Vordergrund im sicheren Bereich, Hintergrundfarbe separat)
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
for (const [d, f] of Object.entries(DENS)) {
  const dir = `android/app/src/main/res/mipmap-${d}`
  await out(`${dir}/ic_launcher.png`, icon({ shape: 'square' }), 48 * f)
  await out(`${dir}/ic_launcher_round.png`, icon({ shape: 'circle' }), 48 * f)
  // Adaptiv: 108dp-Fläche, sichtbar ist die Mitte (≈ 66 %) – Arm entsprechend kleiner
  await out(`${dir}/ic_launcher_foreground.png`, icon({ shape: 'none', armSize: 230 }), 108 * f)
}
fs.writeFileSync(
  'android/app/src/main/res/values/ic_launcher_background.xml',
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`,
)
process.stdout.write('Icons geschrieben\n')
