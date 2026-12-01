/**
 * Build-time static SEO page generator.
 * Fetches indexable catalog/detail data through Renime API (Anime Salt primary)
 * and writes server-rendered HTML into dist/. No API key is used in the browser.
 */

import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const SITE_URL = (process.env.SITE_URL || 'https://animesalt.cx').replace(/\/$/, '')
const API_BASE = (process.env.RENIME_API || 'http://localhost:3000/api').replace(/\/$/, '')
const DIST = path.resolve(process.cwd(), 'dist')
const PROVIDER = 'animesalt'
const MAX_TITLES = Number(process.env.SEO_MAX_TITLES || 100)
const MAX_DETAILS = Number(process.env.SEO_MAX_DETAILS || 24)
const REQUEST_TIMEOUT = Number(process.env.SEO_REQUEST_TIMEOUT || 9000)
const BATCH_SIZE = 4

const CATEGORIES = [
  ['series', 'All Anime Series'],
  ['language/hindi', 'Hindi Dubbed Anime'],
  ['language/tamil', 'Tamil Dubbed Anime'],
  ['language/telugu', 'Telugu Dubbed Anime'],
  ['language/english', 'English Dubbed Anime'],
  ['genre/action', 'Action Anime'],
  ['genre/isekai', 'Isekai Anime'],
  ['genre/romance', 'Romance Anime'],
  ['franchise/naruto', 'Naruto Series'],
  ['franchise/dragon-ball', 'Dragon Ball Series'],
  ['franchise/doraemon', 'Doraemon Series'],
]

async function apiFetch(endpoint) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)
  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const json = await response.json()
    if (json?.success === true && json.data !== undefined) {
      const data = json.data
      const extra = {}
      if (json.currentPage !== undefined) extra.currentPage = json.currentPage
      if (json.totalPages !== undefined) extra.totalPages = json.totalPages
      return data && typeof data === 'object' && !Array.isArray(data) ? { ...data, ...extra } : data
    }
    return json
  } finally {
    clearTimeout(timer)
  }
}

function slugify(value = '') {
  return String(value).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'untitled'
}

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function escapeXml(value = '') {
  return escapeHtml(value)
}

function pretty(value = '') {
  return decodeURIComponent(String(value)).replace(/-/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function imageUrl(item = {}) {
  const raw = item.image || item.poster || item.cover || item.backdrop || item.backdrop_path || ''
  if (!raw) return ''
  if (raw.startsWith('//')) return `https:${raw}`
  if (raw.startsWith('/')) return `https://animesalt.cx${raw}`
  return raw
}

function itemsFrom(data) {
  if (Array.isArray(data)) return data
  return data?.items || data?.results || []
}

function titleOf(item = {}) {
  return item.title || item.name || 'Untitled'
}

function typePath(item = {}) {
  return 'series'
}

function detailPath(item = {}) {
  return `/anime/${typePath(item)}/${slugify(item.id || titleOf(item))}/`
}

function catalogPath(key = '') {
  const clean = String(key).replace(/^\/+|\/+$/g, '')
  return clean.includes('/') ? `/category/${clean}/` : `/browse/${slugify(clean)}/`
}

function dedupe(items = []) {
  const seen = new Set()
  return items.filter((item) => {
    const key = String(item?.id || titleOf(item))
    if (!item?.title || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function shell({ title, description, canonical, jsonLd, content, image = '', robots = 'index, follow' }) {
  const ld = jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="${escapeHtml(robots)}" />
  <link rel="canonical" href="${escapeHtml(canonical)}" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />
  <meta property="og:type" content="website" />
  ${image ? `<meta property="og:image" content="${escapeHtml(image)}" />` : ''}
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="preconnect" href="https://image.tmdb.org" crossorigin />
  <style>
    :root{--bg:#08080c;--surface:#11111a;--surface2:#181827;--primary:#8b5cf6;--pink:#ec4899;--text:#f8fafc;--muted:#94a3b8;--line:rgba(255,255,255,.09)}
    *{box-sizing:border-box;margin:0;padding:0}
    body{background:var(--bg);color:var(--text);font:16px/1.6 Inter,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased}
    a{color:inherit;text-decoration:none}
    .top{position:sticky;top:0;z-index:5;display:flex;gap:1.2rem;align-items:center;padding:.9rem clamp(1rem,4vw,3rem);background:rgba(8,8,12,.9);backdrop-filter:blur(14px);border-bottom:1px solid var(--line)}
    .brand{font-weight:800;font-size:1.25rem}.brand span{color:var(--primary)}
    .top nav{display:flex;gap:1rem;flex-wrap:wrap}.top nav a{color:var(--muted);font-size:.85rem}.top nav a:hover{color:#fff}
    .wrap{max-width:1280px;margin:0 auto;padding:2rem clamp(1rem,4vw,3rem) 4rem}
    h1{font-size:clamp(1.8rem,4vw,2.8rem);line-height:1.12;letter-spacing:-.03em;margin-bottom:.6rem}
    h2{font-size:1.2rem;margin:2rem 0 .8rem}h3{font-size:1rem;margin-bottom:.4rem}
    .lede{color:var(--muted);max-width:760px;margin-bottom:1.5rem}
    .crumbs{color:#71717a;font-size:.78rem;margin-bottom:1rem}.crumbs a{color:#a5b4fc}
    .hero{display:grid;grid-template-columns:220px 1fr;gap:1.5rem;padding:1.5rem;border:1px solid var(--line);border-radius:18px;background:var(--surface);overflow:hidden}
    .hero img{width:220px;height:330px;object-fit:cover;border-radius:12px}
    .meta{display:flex;flex-wrap:wrap;gap:.5rem;margin:.7rem 0}.meta span{padding:.2rem .6rem;border-radius:999px;background:rgba(255,255,255,.07);font-size:.78rem}
    .rating{color:#fbbf24;font-weight:700}.tagline{color:#c4b5fd;font-size:.8rem;font-weight:700;letter-spacing:.08em}
    .btn{display:inline-flex;align-items:center;gap:.4rem;margin:.8rem .5rem 0 0;padding:.7rem 1.2rem;border-radius:999px;background:linear-gradient(135deg,var(--primary),var(--pink));color:#fff;font-weight:700;font-size:.88rem}
    .btn.alt{background:rgba(255,255,255,.08);border:1px solid var(--line)}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:1rem}
    .card{display:block;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--surface);transition:.18s}
    .card:hover{transform:translateY(-3px);border-color:rgba(167,139,250,.6)}
    .card img{display:block;width:100%;aspect-ratio:2/3;object-fit:cover;background:#1c1c28}
    .card div{padding:.6rem}.card strong{display:block;font-size:.83rem;line-height:1.35}.card small{color:#71717a;font-size:.7rem}
    .badge{display:inline-block;margin:.4rem;padding:.15rem .45rem;border-radius:5px;background:var(--primary);font-size:.6rem;font-weight:800;letter-spacing:.06em}
    .panel{border:1px solid var(--line);background:var(--surface);border-radius:16px;padding:1.2rem;margin:1.2rem 0}
    .chips{display:flex;flex-wrap:wrap;gap:.45rem}.chips a,.chips span{padding:.3rem .7rem;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.04);font-size:.77rem;color:var(--muted)}
    .eps{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:.6rem}
    .eps a{padding:.65rem .8rem;border-radius:9px;background:rgba(255,255,255,.04);border:1px solid var(--line);font-size:.8rem}
    .eps a:hover{border-color:var(--primary)}
    .qa{margin:.8rem 0}.qa b{display:block;color:#c4b5fd}.qa p{color:var(--muted);font-size:.88rem}
    footer{border-top:1px solid var(--line);padding:2rem clamp(1rem,4vw,3rem);color:#71717a;text-align:center;font-size:.78rem}
    @media(max-width:700px){.hero{grid-template-columns:1fr}.hero img{width:160px;height:240px}.grid{grid-template-columns:repeat(2,1fr)}}
  </style>
  ${ld}
</head>
<body>
  <header class="top">
    <a class="brand" href="/"><span>ANIME</span>SALT</a>
    <nav aria-label="Primary">
      <a href="/">Home</a><a href="/anime/">Anime</a><a href="/browse/series/">Series</a><a href="/category/language/hindi/">Hindi Dubbed</a><a href="/a-z/">A–Z</a>
    </nav>
  </header>
  <main class="wrap">${content}</main>
  <footer>Anime Salt — metadata from TMDB. Educational use only. Respect copyright laws.</footer>
</body>
</html>`
}

function cardHtml(item) {
  const img = imageUrl(item)
  const href = detailPath(item)
  return `<a class="card" href="${escapeHtml(href)}">
    ${img ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(titleOf(item))} poster" loading="lazy" />` : '<div style="aspect-ratio:2/3;display:grid;place-items:center;color:#55556a;font-weight:800">' + escapeHtml(titleOf(item).slice(0, 2).toUpperCase()) + '</div>'}
    <div><span class="badge">SERIES</span><strong>${escapeHtml(titleOf(item))}</strong><small>${escapeHtml(item.year || item.season || 'Anime')}</small></div>
  </a>`
}

function gridHtml(items) {
  if (!items.length) return '<div class="panel">No titles are available right now. Check back soon.</div>'
  return `<div class="grid">${items.map(cardHtml).join('')}</div>`
}

function breadcrumbs(labels) {
  return `<nav class="crumbs" aria-label="Breadcrumb">${labels.map((label, i) => {
    const part = i === 0 ? '<a href="/">Home</a>' : label.href ? `<a href="${escapeHtml(label.href)}">${escapeHtml(label.name)}</a>` : escapeHtml(label.name || label)
    return `${i ? ' / ' : ''}${part}`
  }).join('')}</nav>`
}

function detailContent(item = {}, info = {}, meta = {}) {
  const title = meta.title || info.title || titleOf(item)
  const poster = meta.poster || imageUrl(item) || imageUrl(info)
  const backdrop = meta.backdrop || info.background || ''
  const year = String(meta.releaseDate || info.year || item.year || '').slice(0, 4)
  const rating = meta.rating || 0
  const seasons = info.seasonsList || info.seasons || []
  const episodes = info.episodesList || []
  const languages = info.languages || []
  const genres = meta.genres || info.genres || []
  const cast = meta.cast || []
  const similar = meta.similar || []
  const id = slugify(info.id || item.id || title)
  const detailHref = detailPath(item)
  const overview = meta.overview
    ? meta.overview.slice(0, 340)
    : `${title} is listed in the Anime Salt catalog. This guide collects season information, language availability, cast details and direct watch links in one place.`

  const seasonChips = seasons.length
    ? `<div class="chips">${seasons.slice(0, 30).map((s) => `<a href="/watch/${escapeHtml(id)}?season=${Number(s)}">Season ${Number(s)}</a>`).join('')}</div>`
    : ''

  const episodeLinks = episodes.length
    ? `<div class="eps">${episodes.slice(0, 36).map((ep) => {
        const label = ep.title ? `E${ep.episode || ''} · ${ep.title}` : `Episode ${ep.episode || ''}`
        return `<a href="/watch/${escapeHtml(id)}?season=${Number(ep.season || 1)}&episode=${encodeURIComponent(ep.id || '')}">${escapeHtml(label.slice(0, 52))}</a>`
      }).join('')}</div>`
    : '<div class="panel">Episode links are loaded in the player. Open the watch page to browse available episodes.</div>'

  const faqs = [
    {
      q: `Is ${title} available Hindi dubbed?`,
      a: languages.length
        ? `The catalog lists ${languages.slice(0, 6).join(', ')} availability for ${title}. Language options can vary by episode and server.`
        : `Language options for ${title} depend on the selected streaming server. Open the watch page and choose a server to see available audio tracks.`,
    },
    {
      q: `How many seasons does ${title} have?`,
      a: seasons.length ? `This guide tracks ${seasons.length} season${seasons.length > 1 ? 's' : ''}: ${seasons.map((s) => Number(s)).join(', ')}.` : 'Season data is loaded from the provider and shown on the watch page.',
    },
    {
      q: `Where can I watch ${title} online?`,
      a: `You can watch ${title} through the Anime Salt player, which uses Anime Salt as the primary source and WatchAnimeWorld as a fallback when a server is unavailable.`,
    },
  ]

  return `${breadcrumbs([
    { name: 'Anime', href: '/anime/' },
    { name: 'Series', href: catalogPath('series') },
    { name: title },
  ])}
  <section class="hero">
    ${poster ? `<img src="${escapeHtml(poster)}" alt="${escapeHtml(title)} poster" />` : '<div style="height:330px;display:grid;place-items:center;color:#55556a;font-size:2rem">' + escapeHtml(title.slice(0, 2).toUpperCase()) + '</div>'}
    <div>
      ${meta.tagline ? `<div class="tagline">${escapeHtml(meta.tagline.toUpperCase())}</div>` : ''}
      <h1>${escapeHtml(title)}</h1>
      <div class="meta">
        ${year ? `<span>${escapeHtml(year)}</span>` : ''}
        ${rating ? `<span class="rating">★ ${Number(rating).toFixed(1)}</span>` : ''}
        <span>Series</span>
        ${seasons.length ? `<span>${seasons.length} seasons</span>` : ''}
        ${episodes.length ? `<span>${episodes.length} episodes</span>` : ''}
      </div>
      <p class="lede">${escapeHtml(overview)}</p>
      ${genres.length ? `<div class="chips">${genres.map((g) => `<a href="/category/genre/${slugify(g)}/">${escapeHtml(g)}</a>`).join('')}</div>` : ''}
      <div style="margin-top:1rem">
        <a class="btn" href="/watch/${escapeHtml(id)}?season=1">▶ Watch ${escapeHtml(title)}</a>
        <a class="btn alt" href="${escapeHtml(detailHref)}">Open guide</a>
        ${meta.trailer ? `<a class="btn alt" href="https://www.youtube.com/watch?v=${escapeHtml(meta.trailer)}" rel="noopener">▶ Trailer</a>` : ''}
      </div>
    </div>
  </section>

  <h2>Season & episode guide</h2>
  <div class="panel">
    <h3>Seasons</h3>
    ${seasonChips || '<p class="lede">Season list is shown in the player.</p>'}
    <h3 style="margin-top:1rem">Recent episodes</h3>
    ${episodeLinks}
  </div>

  ${languages.length || cast.length ? `<h2>Languages & cast</h2><div class="panel">
    ${languages.length ? `<h3>Available languages</h3><div class="chips">${languages.map((l) => `<span>${escapeHtml(l)}</span>`).join('')}</div>` : ''}
    ${cast.length ? `<h3 style="margin-top:1rem">Cast</h3><div class="chips">${cast.map((p) => `<span>${escapeHtml(p.name)}</span>`).join('')}</div>` : ''}
  </div>` : ''}

  <h2>About ${escapeHtml(title)}</h2>
  <div class="panel"><p class="lede" style="margin:0">${escapeHtml(meta.overview || `This series guide is built from catalog metadata and server information. ${descriptionSafe(title)}`)}</p></div>

  ${similar.length ? `<h2>More like ${escapeHtml(title)}</h2>${gridHtml(similar.map((s) => ({ id: s.id, title: s.title, image: s.poster, type: 'series' })))}` : ''}

  <h2>Frequently asked questions</h2>
  <div class="panel">${faqs.map((f) => `<div class="qa"><b>${escapeHtml(f.q)}</b><p>${escapeHtml(f.a)}</p></div>`).join('')}</div>`
}

function descriptionSafe(title) {
  return `Browse ${title} with quick access to episodes, dubbed versions and alternate servers on Anime Salt.`
}

function detailJsonLd(item = {}, info = {}, meta = {}) {
  const title = meta.title || info.title || titleOf(item)
  const type = 'TVSeries'
  const entity = {
    '@type': type,
    name: title,
    description: meta.overview || `${title} — watch episodes, check languages and find streaming servers on Anime Salt.`,
    image: meta.poster || imageUrl(item) || imageUrl(info),
    genre: meta.genres || info.genres || [],
  }
  if (meta.rating) entity.aggregateRating = { '@type': 'AggregateRating', ratingValue: meta.rating, bestRating: 10, ratingCount: meta.voteCount || 1 }
  return {
    '@context': 'https://schema.org',
    '@graph': [
      entity,
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Anime', item: `${SITE_URL}/anime/` },
          { '@type': 'ListItem', position: 3, name: title, item: `${SITE_URL}${detailPath(item)}` },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `Is ${title} available Hindi dubbed?`,
            acceptedAnswer: { '@type': 'Answer', text: `Check the language options on the ${title} watch page. Availability can differ by server and episode.` },
          },
          {
            '@type': 'Question',
            name: `Where can I watch ${title} online?`,
            acceptedAnswer: { '@type': 'Answer', text: `Watch ${title} through Anime Salt, with WatchAnimeWorld as fallback.` },
          },
        ],
      },
    ],
  }
}

async function writePage(relativePath, html) {
  const target = path.join(DIST, relativePath.replace(/^\//, ''))
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, html, 'utf8')
}

async function batches(items, size, handler) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.allSettled(items.slice(i, i + size).map(handler))
  }
}

async function main() {
  await mkdir(DIST, { recursive: true })
  const generated = []
  let homeData = null

  try {
    homeData = await apiFetch(`/home?provider=${PROVIDER}`)
  } catch (error) {
    console.warn(`[seo] Renime API unavailable (${error.message}); generating core pages only.`)
  }

  const pool = []
  if (homeData) {
    const homePools = [
      homeData.newestDrops,
      homeData.newAnimeArrivals,
      homeData.mostWatchedShows,
      homeData.cartoonSeries,
    ]
    pool.push(...homePools.flat().filter(Boolean))
  }

  const categoryItems = new Map()
  await batches(CATEGORIES, 4, async ([key, label]) => {
    try {
      const data = await apiFetch(`/category/${key}?page=1&provider=${PROVIDER}`)
      const found = dedupe(itemsFrom(data))
      categoryItems.set(key, found)
      pool.push(...found)
    } catch (error) {
      console.warn(`[seo] category ${key} skipped: ${error.message}`)
    }
  })

  const titles = dedupe(pool).slice(0, MAX_TITLES)

  // Detail data for the highest-value titles. Metadata is fetched server-side.
  const details = new Map()
  await batches(titles.slice(0, MAX_DETAILS), BATCH_SIZE, async (item) => {
    const id = item.id || slugify(titleOf(item))
    const type = 'tv'
    const params = new URLSearchParams({ type })
    if (titleOf(item)) params.set('title', titleOf(item))
    if (item.year) params.set('year', String(item.year).slice(0, 4))
    const [infoResult, metaResult] = await Promise.allSettled([
      apiFetch(`/info/${encodeURIComponent(id)}?provider=${PROVIDER}`),
      apiFetch(`/meta?${params.toString()}`),
    ])
    details.set(id, {
      info: infoResult.status === 'fulfilled' && infoResult.value && !Array.isArray(infoResult.value) ? infoResult.value : {},
      meta: metaResult.status === 'fulfilled' && metaResult.value?.available ? metaResult.value : {},
    })
  })

  // Homepage / anime hub
  const animeHub = shell({
    title: 'Hindi Dubbed Anime & Cartoon Series — Anime Salt',
    description: 'Browse Hindi dubbed anime and cartoon series with season guides, episode lists, cast, ratings and fast streaming links.',
    canonical: `${SITE_URL}/anime/`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Hindi Dubbed Anime & Cartoon Series',
      description: 'Season guides and streaming links for anime and cartoon series.',
    },
    content: `${breadcrumbs([{ name: 'Anime' }])}
      <h1>Hindi Dubbed Anime & Cartoon Series</h1>
      <p class="lede">Start with a language, pick a series, then jump straight into the episode guide. Anime Salt combines catalog data with TMDB artwork and metadata.</p>
      <h2>Browse by language</h2>
      <div class="chips">${['hindi', 'tamil', 'telugu', 'english', 'bengali', 'malayalam', 'kannada'].map((l) => `<a href="/category/language/${l}/">${pretty(l)} dubbed</a>`).join('')}</div>
      <h2>Popular right now</h2>
      ${gridHtml(titles.slice(0, 36))}`,
  })
  await writePage('anime/index.html', animeHub)
  generated.push('/anime/')

  // Category hubs
  for (const [key, label] of CATEGORIES) {
    const found = categoryItems.get(key) || []
    const all = dedupe([...found, ...titles]).slice(0, 36)
    const canonical = `${SITE_URL}${catalogPath(key)}/`
    const html = shell({
      title: `${label} — Watch Online | Anime Salt`,
      description: `Discover ${label.toLowerCase()} with season guides, language availability, cast details and direct watch links on Anime Salt.`,
      canonical,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: label,
        description: `${label} catalog on Anime Salt.`,
      },
      content: `${breadcrumbs([{ name: 'Anime', href: '/anime/' }, { name: label }])}
        <h1>${escapeHtml(label)}</h1>
        <p class="lede">Browse ${escapeHtml(label.toLowerCase())} with quick access to episodes, dubbed versions and alternate servers.</p>
        <h2>All titles</h2>${gridHtml(all)}`,
    })
    await writePage(`${catalogPath(key).replace(/^\//, '')}index.html`, html)
    generated.push(`${catalogPath(key)}`)
  }

  // A–Z directory
  const azKeys = [...new Set(titles.map((item) => titleOf(item)[0]?.toUpperCase()).filter(Boolean))].sort()
  const azHtml = shell({
    title: 'Anime A–Z Directory — Anime Salt',
    description: 'Browse anime and cartoon series from A to Z with season guides and streaming links.',
    canonical: `${SITE_URL}/a-z/`,
    jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Anime A–Z Directory' },
    content: `${breadcrumbs([{ name: 'Anime', href: '/anime/' }, { name: 'A–Z' }])}
      <h1>Anime A–Z Directory</h1>
      <p class="lede">Find a title by its first letter.</p>
      <div class="chips">${azKeys.map((k) => `<a href="#letter-${k}">${escapeHtml(k)}</a>`).join('')}</div>
      ${azKeys.map((k) => `<h2 id="letter-${escapeHtml(k)}">${escapeHtml(k)}</h2>${gridHtml(titles.filter((item) => titleOf(item)[0]?.toUpperCase() === k).slice(0, 24))}`).join('')}`,
  })
  await writePage('a-z/index.html', azHtml)
  generated.push('/a-z/')

  // Detail pages
  await batches(titles.slice(0, MAX_DETAILS), BATCH_SIZE, async (item) => {
    const id = item.id || slugify(titleOf(item))
    const data = details.get(id) || {}
    const title = data.meta?.title || data.info?.title || titleOf(item)
    const canonical = `${SITE_URL}${detailPath(item)}`
    const html = shell({
      title: `${title} — Episodes, Cast & Watch Online | Anime Salt`,
      description: `${title}: season guide, episode links, language availability, cast and streaming servers on Anime Salt.`,
      canonical,
      image: data.meta?.poster || imageUrl(item),
      jsonLd: detailJsonLd(item, data.info || {}, data.meta || {}),
      content: detailContent(item, data.info || {}, data.meta || {}),
    })
    await writePage(`${detailPath(item).replace(/^\//, '')}index.html`, html)
    generated.push(detailPath(item))
  })

  // Sitemap + robots
  const urls = [...new Set(['/', ...generated])]
  const today = new Date().toISOString().slice(0, 10)
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${escapeXml(`${SITE_URL}${url}`)}</loc><lastmod>${today}</lastmod><changefreq>${url === '/' ? 'daily' : 'weekly'}</changefreq><priority>${url === '/' ? '1.0' : url.startsWith('/anime/') || url.startsWith('/anime') ? '0.8' : '0.6'}</priority></url>`).join('\n')}\n</urlset>\n`
  await writePage('sitemap.xml', sitemap)
  await writePage('robots.txt', `User-agent: *\nAllow: /\nDisallow: /watch/\nDisallow: /api/\nDisallow: /*?\n\nSitemap: ${SITE_URL}/sitemap.xml\n`)

  console.log(`[seo] generated ${urls.length} sitemap URLs (${titles.length} catalog titles, ${details.size} detail pages).`)
}

main().catch((error) => {
  console.error('[seo] generation failed:', error.message)
  process.exitCode = 1
})
