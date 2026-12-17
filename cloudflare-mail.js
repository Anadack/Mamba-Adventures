import { EmailMessage } from 'cloudflare:email'

const sender = 'demandes@mariageanadacketvanessa2026.com'

function encode(text) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)))
}

export function sendEmail(binding, { to, replyTo, subject, text }) {
  // Les champs dynamiques sont en UTF-8. Replier les lignes MIME pour les messages longs.
  const encodedSubject = subject.split(/(?<= · )/).map((part) => '=?UTF-8?B?' + encode(part) + '?=')
  const raw = [
    'From: Mamba Forest Adventures <' + sender + '>',
    'To: ' + to,
    'Reply-To: ' + replyTo,
    'Date: ' + new Date().toUTCString(),
    'Message-ID: <' + crypto.randomUUID() + '@' + sender.split('@')[1] + '>',
    'Subject: ' + encodedSubject.join('\r\n '),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encode(text)
      .match(/.{1,76}/g)
      .join('\r\n'),
    '',
  ].join('\r\n')
  return binding.send(new EmailMessage(sender, to, raw))
}
