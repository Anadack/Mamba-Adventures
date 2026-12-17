import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { activities, stays, plans, gallery } from './catalog.js'

const env = { ...process.env, MAMBA_DATA_DIR: mkdtempSync(join(tmpdir(), 'mamba-test-')), PORT: '0' }
// Les tests ne doivent jamais utiliser un compte de messagerie réel.
delete env.SMTP_URL
delete env.MAIL_FROM
const saved = () =>
  execFileSync(process.execPath, ['server.js', '--list'], { env, encoding: 'utf8' })
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((s) => JSON.parse(s))
let server, url
before(async () => {
  server = spawn(process.execPath, ['server.js'], { env })
  const [msg] = await once(server.stdout, 'data')
  url = 'http://127.0.0.1:' + msg.toString().match(/port (\d+)/)[1]
})
after(async () => {
  const stopped = once(server, 'exit')
  server.kill()
  await stopped
  rmSync(env.MAMBA_DATA_DIR, { recursive: true })
})
const inquiry = {
  type: 'visite',
  choice: 'duo',
  count: '2',
  date: '2099-12-01',
  name: 'Test Mamba',
  email: 'test@example.com',
  message: '',
  consent: 'on',
}
const post = (changes) =>
  fetch(url + '/api/demandes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...inquiry, ...changes }),
  })

test('les pages, polices, illustrations et photos du catalogue sont servies', async () => {
  assert.match(await (await fetch(url)).text(), /Mamba Forest Adventures/)
  const ids = [...activities, ...stays].map((a) => a.id)
  assert.equal(new Set(ids).size, ids.length)
  const photos = new Set(
    [...activities, ...stays].map((i) => i.img).concat([...gallery, ...plans].map((g) => g[0]))
  )
  for (const file of [
    'assets/presentation.pdf',
    'assets/photos/parc.webp',
    'app.js',
    'style.css',
    'catalog.js',
    'assets/icons.svg',
    'assets/fonts/dm.woff2',
    'assets/fonts/anton.woff2',
    ...[...photos].map((i) => 'assets/photos/' + i + '.webp'),
  ]) {
    const r = await fetch(url + '/' + file)
    assert.equal(r.status, 200, file)
    assert.ok((await r.arrayBuffer()).byteLength > 100)
  }
})
test('la bande-son du lecteur est un MP3 accessible sur le site', async () => {
  const page = await (await fetch(url)).text()
  const track = page.match(/data-track="([^"]+)"/)?.[1]
  assert.equal(track, 'assets/nkam.mp3')
  const response = await fetch(new URL(track, url))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'audio/mpeg')
  const audio = Buffer.from(await response.arrayBuffer())
  assert.equal(audio.toString('ascii', 0, 3), 'ID3')
  assert.ok(audio.length > 1_000_000 && audio.length < 4_000_000)
})
test('un visiteur ne peut pas lire les demandes, la base ou les fichiers serveur', async () => {
  for (const path of [
    '/.git/config',
    '/data/demandes.sqlite',
    '/server.js',
    '/assets/%2e%2e/data/demandes.sqlite',
  ]) {
    assert.equal((await fetch(url + path)).status, 404)
  }
  assert.equal((await fetch(url + '/api/demandes')).status, 405)
})
test('refus des demandes incomplètes ou erronées', async () => {
  const initial = saved().length
  for (const bad of [
    { consent: '' },
    { count: 0 },
    { email: '@@' },
    { email: 'test@example.com,bcc@example.com' },
    { email: 'test@example.com\r\nBcc: other@example.com' },
    { date: '2001-01-01' },
    { date: '2099-02-31' },
    { choice: 'inconnu' },
    { type: 'partenaire', message: '' },
    { choice: 'favoris', favorites: ['inconnu'] },
  ]) {
    assert.equal((await post(bad)).status, 400)
  }
  assert.equal((await post({ message: 'x'.repeat(12000) })).status, 413)
  assert.equal(saved().length, initial)
})
test('pré-réservation, favoris, partenaire et droits sur les données persistent dans SQLite', async () => {
  const ids = []
  for (const payload of [
    {},
    { type: 'interet', choice: 'favoris', favorites: ['spa', 'moto'] },
    { type: 'partenaire', choice: 'Tourisme', message: 'Collaboration' },
    { type: 'donnees', choice: 'Données personnelles', message: 'Rectification' },
  ]) {
    const r = await post(payload)
    assert.equal(r.status, 201)
    const { reference, notification } = await r.json()
    assert.equal(notification, 'pending')
    assert.match(reference, /^MFA-[A-F0-9]{12}$/)
    ids.push(reference)
  }
  const records = saved().filter((r) => ids.includes(r.reference))
  assert.equal(records.length, 4)
  assert.equal(records.find((r) => r.type === 'visite').quantite, 2)
  assert.match(records.find((r) => r.type === 'interet').choix, /Spa .*Motocross/)
})
