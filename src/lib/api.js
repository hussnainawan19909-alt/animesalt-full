// Renime is the single server-side gateway. TMDB key is never sent to the browser.
export const RENIME_BASE = (import.meta.env.VITE_RENIME_API || '/api').replace(/\/$/, '')
const TMDB_PROXY = `${RENIME_BASE}/tmdb`

export const IMG_BASE = 'https://image.tmdb.org/t/p/w300'
export const IMG_BASE_LG = 'https://image.tmdb.org/t/p/w780'

async function tmdbFetch(path) {
  const res = await fetch(`${TMDB_PROXY}?path=${encodeURIComponent(path)}`)
  if (!res.ok) {
    let msg = `TMDB error: ${res.status}`
    try { const j = await res.json(); msg = j.error || j.message || msg } catch {}
    throw new Error(msg)
  }
  const json = await res.json()
  return json && json.success === true && json.data !== undefined ? json.data : json
}

export function posterUrl(path, large = false) {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path
  return (large ? IMG_BASE_LG : IMG_BASE) + path
}

export function backdropUrl(path) {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path
  return `https://image.tmdb.org/t/p/w1280${path}`
}

export function formatRating(rating) {
  if (!rating) return null
  return parseFloat(rating).toFixed(1)
}

export function getYear(dateStr) {
  return (dateStr || '').slice(0, 4)
}

// ── Renime API (Hindi anime, primary provider: Anime Salt) ─────────────────

async function renimeFetchRaw(path) {
  const res = await fetch(`${RENIME_BASE}${path}`)
  if (!res.ok) {
    let msg = `Renime error: ${res.status}`
    try { const j = await res.json(); msg = j.error || j.message || msg } catch {}
    throw new Error(msg)
  }
  return res.json()
}

async function renimeFetch(path) {
  const json = await renimeFetchRaw(path)
  // home/health/providers use {success,data,...} envelope
  if (json && json.success === true && json.data !== undefined) return json.data
  return json
}

export function renimeProxyEmbedUrl(url) {
  if (!url) return ''
  return `${RENIME_BASE}/proxy/embed?url=${encodeURIComponent(url)}`
}

export const renime = {
  home: (provider = 'animesalt') => renimeFetch(`/home?provider=${encodeURIComponent(provider)}`),
  search: (q, provider = 'animesalt') => renimeFetch(`/search?q=${encodeURIComponent(q)}&provider=${encodeURIComponent(provider)}`),
  suggest: (q, provider = 'animesalt') => renimeFetch(`/search?suggestion=${encodeURIComponent(q)}&provider=${encodeURIComponent(provider)}`),
  info: (id, provider = 'animesalt') => renimeFetch(`/info/${encodeURIComponent(id)}?provider=${encodeURIComponent(provider)}`),
  episodes: (id, season, provider = 'animesalt') => renimeFetch(`/episodes/${encodeURIComponent(id)}/${season}?provider=${encodeURIComponent(provider)}`),
  embed: (id, provider = 'animesalt') => renimeFetch(`/embed/${encodeURIComponent(id)}?provider=${encodeURIComponent(provider)}`),
  // TMDB metadata via server proxy. The frontend never sees the API key.
  meta: ({ title = '', year = '', type = 'tv', id = null, season = null } = {}) => {
    const params = new URLSearchParams()
    if (title) params.set('title', title)
    if (year) params.set('year', String(year))
    params.set('type', type)
    if (id) params.set('id', String(id))
    if (season) params.set('season', String(season))
    return renimeFetch(`/meta?${params.toString()}`)
  },
  tmdb: (path) => tmdbFetch(path),
  category: async (path, page = 1, provider = 'animesalt') => {
    // Category keeps pagination counters outside the data envelope, so keep them.
    const json = await renimeFetchRaw(`/category/${path}?page=${page}&provider=${encodeURIComponent(provider)}`)
    if (json?.success === true && json.data !== undefined) {
      return { ...json.data, currentPage: json.currentPage, totalPages: json.totalPages }
    }
    return json
  },
}
