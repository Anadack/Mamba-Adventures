import { schema, insert, purgeSql, validate } from './inquiries.js'

import { queueSchema, enqueue, ready, notify } from './notifications.js'
import { sendEmail } from './cloudflare-mail.js'

const deliver = (env, reference) =>
  notify(
    (sql, ref) => env.DB.prepare(sql).bind(ref).first(),
    (message) => sendEmail(env.MAIL, message),
    reference
  )

const reply = (status, data = {}) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })

async function receive(request, env) {
  const url = new URL(request.url)
  if (url.pathname !== '/api/demandes') return new Response('Introuvable', { status: 404 })
  if (request.method !== 'POST') return reply(405)
  const origin = request.headers.get('Origin')
  if ((origin && origin !== url.origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site')
    return reply(403)
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415)
  if (!request.body) return reply(400)
  const key = request.headers.get('CF-Connecting-IP') || 'local'
  if (!(await env.FORM_LIMIT.limit({ key })).success) return reply(429)

  let text = ''
  for await (const chunk of request.body.pipeThrough(new TextDecoderStream())) {
    text += chunk
    if (text.length > 10000) return reply(413)
  }
  let data
  try {
    data = JSON.parse(text)
  } catch {
    return reply(400)
  }
  const values = validate(data)
  if (!values) return reply(400)
  const reference = 'MFA-' + crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()
  await env.DB.batch([
    env.DB.prepare(schema),
    env.DB.prepare(queueSchema),
    env.DB.prepare(insert).bind(reference, ...values),
    env.DB.prepare(enqueue).bind(reference),
  ])
  return reply(201, { reference, notification: await deliver(env, reference) })
}

export default {
  async fetch(request, env) {
    try {
      return await receive(request, env)
    } catch {
      return reply(503)
    }
  },
  async scheduled(_event, env) {
    const [, , , pending] = await env.DB.batch([
      env.DB.prepare(schema),
      env.DB.prepare(queueSchema),
      env.DB.prepare(purgeSql),
      env.DB.prepare(ready),
    ])
    for (const row of pending.results) await deliver(env, row.reference)
  },
}
