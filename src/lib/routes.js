// Lightweight history routing for indexable, clean URLs.
// Works with static hosting via _redirects / vercel.json fallback.

export const SITE_URL = (import.meta.env.VITE_SITE_URL || 'https://animesalt.cx').replace(/\/$/, '')

export function slugify(value = '') {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function parseRoute(location = typeof window !== 'undefined' ? window.location : null) {
  if (!location) return { name: 'home', path: '/' }
  const path = String(location.pathname || '/').replace(/\/+$/, '') || '/'
  const search = location.search || ''
  const params = new URLSearchParams(search)
  const parts = path.split('/').filter(Boolean)

  if (parts[0] === 'watch' && parts[1]) {
    return {
      name: 'watch',
      path,
      id: decodeURIComponent(parts[1]),
      season: params.get('season') || '1',
      episodeId: params.get('episode') || '',
      tab: 'anime',
    }
  }

  if (parts[0] === 'anime' && parts[1] === 'series' && parts[2]) {
    return {
      name: 'anime-detail',
      path,
      type: 'series',
      id: decodeURIComponent(parts[2]),
      tab: 'anime',
    }
  }

  if (parts[0] === 'anime' && parts[1] === 'search') {
    return { name: 'anime-search', path, q: params.get('q') || '', tab: 'anime' }
  }

  if (parts[0] === 'anime') {
    return { name: 'anime', path, tab: 'anime' }
  }

  if (parts[0] === 'category' && parts[1] && parts[2]) {
    return {
      name: 'category',
      path,
      group: parts[1],
      value: decodeURIComponent(parts[2]),
      apiPath: `${parts[1]}/${parts[2]}`,
      page: Number(params.get('page') || 1),
      tab: 'anime',
    }
  }

  if (parts[0] === 'browse' && parts[1]) {
    return {
      name: 'category',
      path,
      group: 'browse',
      value: decodeURIComponent(parts[1]),
      apiPath: decodeURIComponent(parts[1]),
      page: Number(params.get('page') || 1),
      tab: 'anime',
    }
  }

  if (parts[0] === 'a-z') return { name: 'a-z', path, tab: 'anime' }

  return { name: 'home', path: '/', tab: 'anime' }
}

export function tabForRoute(route = parseRoute()) {
  return route.tab || 'anime'
}

export function navigate(to, { replace = false, scroll = true } = {}) {
  if (typeof window === 'undefined') return
  const url = new URL(to, window.location.origin)
  const next = `${url.pathname}${url.search}${url.hash}`
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`

  if (next === current) return
  if (replace) window.history.replaceState({ path: next }, '', next)
  else window.history.pushState({ path: next }, '', next)

  window.dispatchEvent(new CustomEvent('app:navigate', {
    detail: { pathname: url.pathname, search: url.search },
  }))

  if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' })
}

export function titleUrl(item = {}) {
  const type = 'series'
  const id = slugify(item.id || item.slug || item.title || item.name || 'untitled')
  return `/anime/${type}/${id}/`
}

export function watchUrl({ id, season = 1, episodeId = '' } = {}) {
  if (!id) return '/anime/'
  const params = new URLSearchParams()
  params.set('season', String(season || 1))
  if (episodeId) params.set('episode', String(episodeId))
  return `/watch/${slugify(id)}?${params.toString()}`
}

export function categoryUrl(group, value) {
  return `/category/${slugify(group)}/${slugify(value)}/`
}

export function catalogUrl(path = '', page = 1) {
  const clean = String(path).replace(/^\/+|\/+$/g, '')
  const base = clean.includes('/')
    ? `/category/${clean.split('/').map(slugify).join('/')}/`
    : `/browse/${slugify(clean || 'series')}/`
  return page > 1 ? `${base}?page=${page}` : base
}

export function canonicalUrl(path) {
  const clean = String(path || '/').split('?')[0]
  return `${SITE_URL}${clean.startsWith('/') ? clean : `/${clean}`}`
}
