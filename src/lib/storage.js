// Local, privacy-friendly viewing state. No account or backend required.

const WATCHLIST_KEY = 'cs_anime_watchlist'
const HISTORY_KEY = 'cs_anime_history'
const LANGUAGE_KEY = 'cs_anime_language'

function read(key, fallback) {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function write(key, value) {
  if (typeof window === 'undefined') return
  try { window.localStorage.setItem(key, JSON.stringify(value)) } catch {}
}

function list(key) {
  const value = read(key, [])
  return Array.isArray(value) ? value : []
}

export function getLanguage() {
  if (typeof window === 'undefined') return 'hindi'
  try { return window.localStorage.getItem(LANGUAGE_KEY) || 'hindi' } catch { return 'hindi' }
}

export function setLanguage(language) {
  if (typeof window === 'undefined') return
  try { window.localStorage.setItem(LANGUAGE_KEY, language) } catch {}
}

export function getWatchlist() {
  return list(WATCHLIST_KEY)
}

export function isWatchlisted(id) {
  if (!id) return false
  return getWatchlist().some((item) => String(item.id) === String(id))
}

export function toggleWatchlist(item) {
  if (!item?.id) return false
  const current = getWatchlist()
  const exists = current.some((entry) => String(entry.id) === String(item.id))
  const next = exists
    ? current.filter((entry) => String(entry.id) !== String(item.id))
    : [{ id: item.id, title: item.title || item.name, image: item.image || item.poster, type: item.type, addedAt: Date.now() }, ...current].slice(0, 100)
  write(WATCHLIST_KEY, next)
  return !exists
}

export function getHistory() {
  return list(HISTORY_KEY)
}

export function recordPlayback(entry) {
  if (!entry?.id) return
  const current = getHistory()
  const next = [{
    id: entry.id,
    title: entry.title || '',
    image: entry.image || '',
    type: entry.type || 'series',
    season: Number(entry.season || 1),
    episode: entry.episode || '',
    episodeId: entry.episodeId || '',
    totalEpisodes: Number(entry.totalEpisodes || 0),
    watchedAt: Date.now(),
  }, ...current.filter((item) => String(item.id) !== String(entry.id))].slice(0, 30)
  write(HISTORY_KEY, next)
}

export function historyProgress(id, totalEpisodes = 0) {
  const entry = getHistory().find((item) => String(item.id) === String(id))
  if (!entry) return null
  const watched = Math.max(Number(entry.episode) || 1, 1)
  const total = Number(totalEpisodes) || Number(entry.totalEpisodes) || 0
  const percent = total > 0 ? Math.min(96, Math.max(8, Math.round((watched / total) * 100))) : null
  return { ...entry, watched, total, percent }
}
