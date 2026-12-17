// Ne servir que les fichiers du navigateur. Les demandes SQLite restent privées.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs'

mkdirSync('dist', { recursive: true })
for (const path of ['index.html', 'app.js', 'catalog.js', 'style.css', 'assets']) {
  cpSync(path, 'dist/' + path, { recursive: true })
}
writeFileSync('dist/_headers', `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'
`)
