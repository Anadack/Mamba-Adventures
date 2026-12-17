import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { insert, schema, validate, purgeSql } from './inquiries.js'
import { notify, enqueue, queueSchema, ready, recipient } from './notifications.js'

function setup(t, fields) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(schema)
  db.exec(queueSchema)
  const data = {
    name: 'Test Mamba',
    email: 'visiteur+test@example.org',
    message: 'Détail de ma demande',
    consent: 'on',
    to: 'other@example.org',
    ...fields,
  }
  const ref = 'MFA-000000000001'
  db.prepare(insert).run(ref, ...validate(data))
  db.prepare(enqueue).run(ref)
  const query = (sql, reference) => db.prepare(sql).get(reference)
  return { db, send: (fn) => notify(query, fn, ref) }
}

test('même boîte de destination dans le Worker, les formulaires et le site', () => {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
  assert.equal(recipient, 'mambaaventures@gmail.com')
  assert.deepEqual(config.send_email, [{ name: 'MAIL', destination_address: recipient }])
  const html = readFileSync('index.html', 'utf8')
  assert.ok(html.includes('mailto:' + recipient))
  assert.ok(html.includes('https://maps.app.goo.gl/LEZtTNJVUjVu5sGc9'))
})

for (const [fields, expected] of [
  [
    { type: 'visite', choice: 'duo', date: '2099-01-15', count: '3' },
    /Week-end en amoureux.*2099-01-15.*Quantité : 3/s,
  ],
  [{ type: 'interet', choice: 'favoris', favorites: ['spa', 'moto'] }, /Spa & massages.*Motocross/s],
  [{ type: 'partenaire', choice: 'Tourisme' }, /Tourisme/],
  [{ type: 'donnees', choice: 'Données personnelles' }, /Données personnelles/],
]) {
  test('notification de ' + fields.type, async (t) => {
    const { db, send } = setup(t, fields)
    const received = []
    assert.equal(await send(async (message) => received.push(message)), 'accepted')
    assert.equal(received.length, 1)
    const [message] = received
    assert.equal(message.to, recipient)
    assert.equal(message.replyTo, 'visiteur+test@example.org')
    assert.match(message.subject, /MFA-000000000001/)
    assert.match(message.text, /Test Mamba/)
    assert.match(message.text, /Détail de ma demande/)
    assert.match(message.text, expected)
    assert.equal(db.prepare('SELECT count(*) AS n FROM envois').get().n, 0)
    assert.equal(db.prepare('SELECT count(*) AS n FROM demandes').get().n, 1)
  })
}

test('une panne laisse le message en attente et deux relances ne le doublent pas', async (t) => {
  const { db, send } = setup(t, { type: 'interet', choice: 'parc' })
  assert.equal(
    await send(async () => {
      throw new Error('test')
    }),
    'pending'
  )
  assert.equal(db.prepare('SELECT essais FROM envois').get().essais, 1)
  assert.equal(db.prepare(ready).all().length, 0)
  db.exec('UPDATE envois SET prochaine_tentative=0')
  let sent = 0
  await Promise.all([send(async () => sent++), send(async () => sent++)])
  assert.equal(sent, 1)
  assert.equal(db.prepare('SELECT count(*) AS n FROM envois').get().n, 0)
})

test('la purge efface également les relances en attente', (t) => {
  const { db } = setup(t, { type: 'interet', choice: 'parc' })
  db.exec("UPDATE demandes SET created_at=datetime('now', '-13 months')")
  db.exec(purgeSql)
  assert.equal(db.prepare(ready).all().length, 0)
})
