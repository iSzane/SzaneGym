import type { Plugin } from 'vite'

/**
 * Strenge Content-Security-Policy im fertigen Build (Szane-Vorlage, bausteine/csp.ts): nur eigene Dateien, keine
 * Inline-Skripte. Einzige fremde Adresse ist der Online-Gerätekatalog (CATALOG_URL in src/db/machines.ts).
 * Im Dev-Server nicht aktiv – Vites Nachladen braucht dort Inline-Skripte.
 */
export const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://iszane.github.io",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

export const csp = (): Plugin => ({
  name: 'szane-csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP_POLICY } }],
})
