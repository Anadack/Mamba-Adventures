import { activities, stays } from './catalog.js'

export const schema = `CREATE TABLE IF NOT EXISTS demandes (
    reference TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    type TEXT NOT NULL, nom TEXT NOT NULL, email TEXT NOT NULL, choix TEXT NOT NULL,
    date_souhaitee TEXT, quantite INTEGER, message TEXT, consentement INTEGER NOT NULL
  )`
export const insert = `INSERT INTO demandes
  (reference,type,nom,email,choix,date_souhaitee,quantite,message,consentement) VALUES (?,?,?,?,?,?,?,?,1)`
export const purgeSql = "DELETE FROM demandes WHERE created_at <= datetime('now','-12 months')"

const validText = (s, max, min = 1) => typeof s === 'string' && s.length <= max && s.trim().length >= min
const offers = [...activities, ...stays]

export function validate(d) {
  if (!d || !['visite', 'interet', 'partenaire', 'donnees'].includes(d.type) || d.consent !== 'on') return
  if (
    !validText(d.name, 100, 2) ||
    !validText(d.email, 254) ||
    !/^[A-Za-z0-9_+.%'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(d.email) ||
    /[\r\n]/.test(d.name)
  )
    return
  const freeText = ['partenaire', 'donnees'].includes(d.type)
  if (!validText(d.message, 1500, freeText ? 1 : 0) || !validText(d.choice, 120)) return
  let topic = d.choice.trim()
  if (!freeText) {
    if (d.choice === 'favoris') {
      if (!Array.isArray(d.favorites) || !d.favorites.length || d.favorites.length > activities.length) return
      const names = d.favorites.map((id) => activities.find((a) => a.id === id)?.name)
      if (!names.every(Boolean)) return
      topic = names.join(' · ')
    } else {
      topic = d.choice === 'parc' ? 'Parc à la carte' : offers.find((a) => a.id === d.choice)?.name
      if (!topic) return
    }
  }
  let count = null,
    date = null
  if (d.type === 'visite') {
    count = Number(d.count)
    if (!Number.isInteger(count) || count < 1 || count > 500) return
    const unit = offers.find((a) => a.id === d.choice)?.unit
    if (unit) topic += ' (par ' + unit + ')'
    if (d.date) {
      date = d.date
      const today = new Date(Date.now() + 3600000).toISOString().slice(0, 10)
      if (
        typeof date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        date < today ||
        date > '2099-12-31' ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date
      )
        return
    }
  }
  return [d.type, d.name.trim(), d.email.trim(), topic, date, count, d.message.trim()]
}
