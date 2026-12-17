import { createServer } from 'node:http'
import { createReadStream, mkdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { queueSchema, enqueue, ready, notify } from './notifications.js'
import { schema, insert, purgeSql, validate } from './inquiries.js'

const root = fileURLToPath(new URL('.', import.meta.url))
const dataDir = process.env.MAMBA_DATA_DIR || join(root, 'data')
mkdirSync(dataDir, { recursive: true, mode: 0o700 })
const db = new DatabaseSync(join(dataDir, 'demandes.sqlite'))
db.exec(`
  PRAGMA busy_timeout=3000;
  PRAGMA secure_delete=ON;
  PRAGMA foreign_keys=ON;
  ${schema};
  ${queueSchema};
`)
const purge = () => db.exec(purgeSql)
purge()
const write = db.prepare(insert)
const queue = db.prepare(enqueue)
const query = (sql, ref) => db.prepare(sql).get(ref)
let send
if (process.env.SMTP_URL && process.env.MAIL_FROM && !process.argv.includes('--list')) {
  const { default: nodemailer } = await import('nodemailer')
  const smtp = nodemailer.createTransport(process.env.SMTP_URL, {
    from: process.env.MAIL_FROM,
    disableFileAccess: true,
    disableUrlAccess: true,
  })
  send = message => smtp.sendMail(message)
}
async function retryPending() {
  for (const { reference } of db.prepare(ready).all()) await notify(query, send, reference)
}
const limits = new Map()
async function receive(req, res) {
  const reply = (status, obj = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(obj))
  }
  if (req.method !== 'POST') return reply(405)
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(415)
  if (req.headers['sec-fetch-site'] === 'cross-site') return reply(403)
  const ip = req.socket.remoteAddress,
    now = Date.now()
  if ((limits.get(ip)?.length || 0) >= 15) {
    const recent = limits.get(ip).filter((t) => t > now - 60000)
    limits.set(ip, recent)
    if (recent.length >= 15) return reply(429)
  }
  let raw = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 10000) return reply(413)
  }
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    return reply(400)
  }
  const values = validate(data)
  if (!values) return reply(400)
  const reference = 'MFA-' + randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()
  db.exec('BEGIN IMMEDIATE')
  try {
    write.run(reference, ...values)
    queue.run(reference)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  limits.set(ip, [...(limits.get(ip) || []), now])
  reply(201, { reference, notification: await notify(query, send, reference) })
}

const mime = {
  '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain',
}
function serve(req, res) {
  const path = req.url.split('?')[0]
  if (path === '/api/demandes') return receive(req, res)
  const file = path === '/' ? '/index.html' : path
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405)
    res.end()
    return
  }
  const allowed =
    ['/assets/nkam.mp3', '/assets/presentation.pdf', '/index.html', '/app.js', '/catalog.js', '/style.css'].includes(file) ||
    /^\/assets\/(?:photos\/|fonts\/)?[a-z0-9-]+\.(?:webp|svg|woff2|png|txt)$/.test(file)
  const full = join(root, file)
  if (!allowed || !statSync(full, { throwIfNoEntry: false })?.isFile()) {
    res.writeHead(404)
    res.end()
    return
  }
  res.writeHead(200, {
    'Content-Type': mime[extname(file)],
    'Cache-Control': file.startsWith('/assets/') ? 'public, max-age=86400' : 'no-cache',
  })
  if (req.method === 'HEAD') res.end()
  else
    createReadStream(full)
      .on('error', () => res.destroy())
      .pipe(res)
}

if (process.argv.includes('--list')) {
  for (const entry of db.prepare('SELECT * FROM demandes ORDER BY created_at DESC').iterate())
    console.log(JSON.stringify(entry))
  db.close()
} else {
  if (send) {
    void retryPending()
    setInterval(retryPending, 300000).unref()
  }
  setInterval(purge, 3600000).unref()
  setInterval(() => {
    for (const [ip, times] of limits) if (times.at(-1) < Date.now() - 60000) limits.delete(ip)
  }, 60000).unref()
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"
    )
    try {
      await serve(req, res)
    } catch {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  })
  server.listen(Number(process.env.PORT ?? 3000), '0.0.0.0', () =>
    console.log('Mamba Forest Adventures · port ' + server.address().port)
  )
}
