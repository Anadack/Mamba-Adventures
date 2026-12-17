// Ce destinataire est fixe. Aucun champ saisi dans le navigateur ne peut le modifier.
export const recipient = 'mambaaventures@gmail.com'

const labels = {
  visite: 'Pré-réservation',
  interet: 'Manifestation d’intérêt',
  partenaire: 'Partenariat',
  donnees: 'Données personnelles',
}

export function messageFor(row) {
  const title = labels[row.type]
  const text = [
    'Mamba Forest Adventures',
    title + ' · ' + row.reference,
    '',
    'Nom : ' + row.nom,
    'E-mail : ' + row.email,
    'Objet : ' + row.choix,
    row.date_souhaitee && 'Date souhaitée : ' + row.date_souhaitee,
    row.quantite && 'Quantité : ' + row.quantite,
    '',
    row.message || 'Aucun message complémentaire.',
  ]
    .filter((line) => line != null)
    .join('\r\n')
  return {
    to: recipient,
    replyTo: row.email,
    subject: '[Mamba] ' + title + ' · ' + row.reference,
    text,
  }
}

// La mise en file et la demande sont enregistrées dans la même transaction.
// Seule la référence est conservée dans la file. Une suppression efface aussi le rappel.
export const queueSchema = `CREATE TABLE IF NOT EXISTS envois (
  reference TEXT PRIMARY KEY REFERENCES demandes(reference) ON DELETE CASCADE,
  prochaine_tentative INTEGER NOT NULL DEFAULT 0, essais INTEGER NOT NULL DEFAULT 0
)`
export const enqueue = 'INSERT INTO envois (reference) VALUES (?)'
export const ready = `SELECT reference FROM envois
  WHERE prochaine_tentative <= unixepoch() ORDER BY prochaine_tentative LIMIT 10`
const claim = `UPDATE envois SET prochaine_tentative = unixepoch() + min(300 * (1 << min(essais, 8)), 43200),
  essais = essais + 1 WHERE reference = ? AND prochaine_tentative <= unixepoch() RETURNING reference`
const read = 'SELECT * FROM demandes WHERE reference = ?'
const done = 'DELETE FROM envois WHERE reference = ?'

// L'UPDATE atomique empêche le traitement simultané par la requête et la tâche planifiée.
export async function notify(query, send, ref) {
  if (!send) return 'pending'
  try {
    if (!(await query(claim, ref))) return 'pending'
    const row = await query(read, ref)
    if (!row) return 'pending'
    await send(messageFor(row))
    await query(done, ref)
    return 'accepted'
  } catch {
    // Ne jamais inclure les données personnelles ou les identifiants SMTP dans les journaux.
    console.warn('Notification à réessayer', ref)
    return 'pending'
  }
}
