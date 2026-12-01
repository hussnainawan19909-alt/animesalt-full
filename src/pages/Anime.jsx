import React, { useEffect, useMemo, useRef, useState } from 'react'
import { renime, renimeProxyEmbedUrl } from '../lib/api.js'
import {
  SITE_URL,
  catalogUrl,
  categoryUrl,
  navigate,
  parseRoute,
  titleUrl,
} from '../lib/routes.js'
import {
  getHistory,
  getLanguage,
  getWatchlist,
  historyProgress,
  isWatchlisted,
  recordPlayback,
  setLanguage,
  toggleWatchlist,
} from '../lib/storage.js'
import Player from '../components/Player.jsx'
import AnimeSeasonPicker from '../components/AnimeSeasonPicker.jsx'
import SEO from '../components/SEO.jsx'
import styles from './Anime.module.css'

const PROVIDER = 'watchanimeworld'
const FALLBACK_PROVIDER = 'animesalt'
const PROVIDER_BASES = {
  animesalt: 'https://animesalt.cx',
  watchanimeworld: 'https://watchanimeworld.one',
}

const LANGUAGES = [
  { id: 'hindi', label: 'Hindi', flag: '🇮🇳' },
  { id: 'tamil', label: 'Tamil', flag: '🇮🇳' },
  { id: 'telugu', label: 'Telugu', flag: '🇮🇳' },
  { id: 'bengali', label: 'Bengali', flag: '🇮🇳' },
  { id: 'malayalam', label: 'Malayalam', flag: '🇮🇳' },
  { id: 'kannada', label: 'Kannada', flag: '🇮🇳' },
  { id: 'english', label: 'English', flag: '🇬🇧' },
  { id: 'japanese', label: 'Japanese', flag: '🇯🇵' },
  { id: 'korean', label: 'Korean', flag: '🇰🇷' },
]

const QUICK_CATEGORIES = [
  { path: 'series', label: 'Anime Series', icon: '📺' },
  { path: 'genre/action', label: 'Action', icon: '⚔️' },
  { path: 'genre/isekai', label: 'Isekai', icon: '🌀' },
  { path: 'genre/romance', label: 'Romance', icon: '💜' },
  { path: 'franchise/naruto', label: 'Naruto', icon: '🍥' },
  { path: 'franchise/dragon-ball', label: 'Dragon Ball', icon: '🐉' },
  { path: 'franchise/doraemon', label: 'Doraemon', icon: '🔵' },
]

function titleOf(item) {
  return item?.title || item?.name || 'Untitled'
}

function normalizeServerUrl(url, provider = PROVIDER) {
  if (!url) return ''
  if (url.startsWith('//')) return `https:${url}`
  if (url.startsWith('/')) return `${PROVIDER_BASES[provider] || ''}${url}`
  return url
}

function mediaImage(item, provider = PROVIDER) {
  const raw = item?.image || item?.poster || item?.cover || item?.backdrop || item?.background || item?.backdrop_path || ''
  if (!raw) return ''
  if (raw.startsWith('//')) return `https:${raw}`
  if (raw.startsWith('/')) return `${PROVIDER_BASES[provider] || ''}${raw}`
  return raw
}

function toMediaItem(item, provider = PROVIDER, meta = null) {
  if (!item) return item
  const title = titleOf(item)
  const poster = meta?.poster || mediaImage(item, provider)
  const backdrop = meta?.backdrop || mediaImage(item?.backdrop || item?.background || item, provider)
  return {
    ...item,
    id: item.id || item.slug || title,
    title,
    name: title,
    image: poster,
    poster_path: poster,
    backdrop_path: backdrop,
    overview: meta?.overview || item.description || item.overview || '',
    release_date: item.release_date || (item.year ? String(item.year) : '') || meta?.releaseDate || '',
    first_air_date: item.first_air_date || (item.year ? String(item.year) : '') || meta?.releaseDate || '',
    vote_average: meta?.rating || item.vote_average || item.rating || 0,
    genres: meta?.genres || item.genres || [],
    _raw: item._raw || item,
  }
}

function mapItems(items, provider = PROVIDER) {
  return (items || []).filter(Boolean).map((item) => toMediaItem(item, provider))
}

function uniqueItems(items) {
  const seen = new Set()
  return (items || []).filter((item) => {
    if (!item?.id || seen.has(String(item.id))) return false
    seen.add(String(item.id))
    return true
  })
}

function findItemInHome(home, id) {
  if (!home || !id) return null
  const wanted = String(id).toLowerCase()
  const pools = [
    home?.newestDrops,
    home?.newAnimeArrivals,
    home?.mostWatchedShows,
    home?.cartoonSeries,
  ]
  for (const pool of pools) {
    const found = (pool || []).find((item) => (
      String(item?.id || '').toLowerCase() === wanted
      || String(item?.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-') === wanted
    ))
    if (found) return found
  }
  return null
}

function prettyLabel(value = '') {
  return decodeURIComponent(String(value))
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function groupLabel(group = '') {
  const names = {
    language: 'Language',
    genre: 'Genre',
    franchise: 'Franchise',
    network: 'Network',
    status: 'Status',
    browse: 'Browse',
  }
  return names[group] || 'Catalog'
}

function mediaTypeForMeta() {
  // Anime Salt catalog only exposes anime series.
  return 'tv'
}

function buildDescription(show = {}, meta = null) {
  const title = titleOf(show)
  const core = meta?.overview
    ? meta.overview.slice(0, 190)
    : `Explore ${title} with a complete season guide, episode list and language availability.`
  return `${title}: ${core} Browse cast, ratings and streaming servers on Anime Salt.`
}

function buildServers(raw = [], serverProvider = PROVIDER) {
  return raw
    .map((server) => ({ ...server, url: normalizeServerUrl(server.url, serverProvider) }))
    .filter((server) => server.url)
    .map((server) => ({
      ...server,
      url: renimeProxyEmbedUrl(server.url),
      sourceProvider: serverProvider,
    }))
}

function MediaCard({ item, rank, progress, onOpen, onToggleList, listed }) {
  const [broken, setBroken] = useState(false)
  const title = titleOf(item)
  const year = String(item.release_date || item.first_air_date || item.year || '').slice(0, 4)
  const rating = item.vote_average ? Number(item.vote_average).toFixed(1) : ''

  return (
    <article className={styles.card}>
      <button className={styles.cardPoster} onClick={() => onOpen(item)} aria-label={`Open ${title}`}>
        {item.image && !broken ? (
          <img src={item.image} alt={title} loading="lazy" onError={() => setBroken(true)} />
        ) : (
          <span className={styles.posterFallback}>{title.slice(0, 2).toUpperCase()}</span>
        )}
        <span className={styles.cardType}>SERIES</span>
        {rank ? <span className={styles.rankBadge}>#{rank}</span> : null}
        {item.season || item.episodes ? (
          <span className={styles.cardSeason}>{item.season || ''}{item.episodes ? ` · ${item.episodes}` : ''}</span>
        ) : null}
        <span className={styles.playOverlay}>▶</span>
        {progress?.percent ? (
          <span className={styles.cardProgress}><i style={{ width: `${progress.percent}%` }} /></span>
        ) : null}
      </button>
      <div className={styles.cardBody}>
        <button className={styles.cardTitle} onClick={() => onOpen(item)} title={title}>{title}</button>
        <div className={styles.cardMeta}>
          {rating ? <span className={styles.star}>★ {rating}</span> : null}
          {year ? <span>{year}</span> : null}
          {progress ? <span>Ep {progress.watched}</span> : null}
        </div>
        <button
          className={`${styles.listBtn} ${listed ? styles.listBtnActive : ''}`}
          onClick={() => onToggleList(item)}
          aria-label={listed ? 'Remove from watchlist' : 'Add to watchlist'}
        >
          {listed ? '♥ Saved' : '♡ Watchlist'}
        </button>
      </div>
    </article>
  )
}

function Rail({ title, items, note, onOpen, onToggleList, getListed, rank = false, getProgress }) {
  if (!items?.length) return null
  return (
    <section className={styles.railBlock}>
      <div className={styles.railHead}>
        <div>
          <h2 className={styles.railTitle}>{title}</h2>
          {note ? <p className={styles.railNote}>{note}</p> : null}
        </div>
        <span className={styles.railCount}>{items.length} titles</span>
      </div>
      <div className={styles.railScroll}>
        {items.map((item, index) => (
          <div className={styles.railItem} key={`${item.id}-${index}`}>
            <MediaCard
              item={item}
              rank={rank ? index + 1 : 0}
              progress={getProgress?.(item.id)}
              listed={getListed?.(item.id)}
              onOpen={onOpen}
              onToggleList={onToggleList}
            />
          </div>
        ))}
      </div>
    </section>
  )
}

function Hero({ item, meta, onPlay, onDetails }) {
  if (!item) return null
  const backdrop = meta?.backdrop || item.backdrop_path || item.image
  const title = meta?.title || titleOf(item)
  const overview = meta?.overview || `${title} — watch season-wise episodes, check available languages and find the fastest streaming server.`
  const rating = meta?.rating || item.vote_average

  return (
    <section className={styles.hero}>
      {backdrop ? <img className={styles.heroBackdrop} src={backdrop} alt="" aria-hidden="true" /> : null}
      <div className={styles.heroShade} />
      <div className={styles.heroContent}>
        <span className={styles.heroKicker}>FEATURED ON ANIME SALT</span>
        <h1 className={styles.heroTitle}>{title}</h1>
        <div className={styles.heroMeta}>
          {meta?.releaseDate?.slice(0, 4) || item.year ? <span>{String(meta?.releaseDate?.slice(0, 4) || item.year).slice(0, 4)}</span> : null}
          {rating ? <span className={styles.heroRating}>★ {Number(rating).toFixed(1)}</span> : null}
          {item.season ? <span>{item.season}</span> : null}
          {item.episodes ? <span>{item.episodes}</span> : null}
          <span className={styles.heroBadge}>HINDI DUB AVAILABLE</span>
        </div>
        <p className={styles.heroOverview}>{overview.slice(0, 260)}</p>
        <div className={styles.heroActions}>
          <button className={styles.primaryBtn} onClick={onPlay}>▶ Watch now</button>
          <button className={styles.ghostBtn} onClick={onDetails}>ℹ Details & episodes</button>
          {meta?.trailer ? (
            <a
              className={styles.ghostBtn}
              href={`https://www.youtube.com/watch?v=${meta.trailer}`}
              target="_blank"
              rel="noreferrer"
            >
              ▶ Trailer
            </a>
          ) : null}
        </div>
      </div>
    </section>
  )
}

function DetailPanel({
  show,
  meta,
  seasons,
  season,
  episodes,
  episodesLoading,
  episodesError,
  activeEpisodeId,
  onSeasonChange,
  onPlay,
  onWatchlist,
  listed,
  onProviderChange,
  provider,
  notice,
}) {
  if (!show) return null
  const poster = meta?.poster || show.image || show.poster
  const backdrop = meta?.backdrop || show.backdrop_path || show.background || poster
  const title = meta?.title || titleOf(show)
  const year = String(meta?.releaseDate || show.release_date || show.year || '').slice(0, 4)
  const rating = meta?.rating || show.vote_average
  const episodeCount = Number(show.episodes) || episodes.length || meta?.seasons?.find((s) => Number(s.number) === Number(season))?.episodeCount || 0
  const description = meta?.overview || show.overview || show.description || ''

  async function share() {
    const url = window.location.href
    if (navigator.share) {
      try { await navigator.share({ title, url }) } catch {}
    } else if (navigator.clipboard) {
      try { await navigator.clipboard.writeText(url) } catch {}
    }
  }

  return (
    <section className={styles.detail}>
      <div className={styles.detailHero}>
        {backdrop ? <img className={styles.detailBackdrop} src={backdrop} alt="" aria-hidden="true" /> : null}
        <div className={styles.detailShade} />
        <div className={styles.detailHeroInner}>
          {poster ? <img className={styles.detailPoster} src={poster} alt={`${title} poster`} /> : null}
          <div className={styles.detailInfo}>
            <span className={styles.detailKicker}>ANIME SERIES</span>
            <h2 className={styles.detailTitle}>{title}</h2>
            <div className={styles.detailMeta}>
              {year ? <span>{year}</span> : null}
              {rating ? <span className={styles.star}>★ {Number(rating).toFixed(1)}</span> : null}
              {seasons.length ? <span>{seasons.length} season{seasons.length > 1 ? 's' : ''}</span> : null}
              {episodeCount ? <span>{episodeCount} episodes</span> : null}
              {show.duration ? <span>{show.duration}</span> : null}
            </div>
            {show.languages?.length ? (
              <div className={styles.langPills}>
                {show.languages.slice(0, 6).map((lang, i) => <span key={`${lang}-${i}`}>{lang}</span>)}
              </div>
            ) : null}
            <p className={styles.detailOverview}>{description.slice(0, 520)}</p>
            <div className={styles.detailActions}>
              <button className={styles.primaryBtn} onClick={() => episodes[0] && onPlay(episodes[0])} disabled={!episodes.length}>
                ▶ {episodes.length ? 'Play episode 1' : 'Play'}
              </button>
              <button className={`${styles.ghostBtn} ${listed ? styles.savedBtn : ''}`} onClick={onWatchlist}>
                {listed ? '♥ In watchlist' : '♡ Watchlist'}
              </button>
              <button className={styles.ghostBtn} onClick={share}>↗ Share</button>
              {meta?.trailer ? (
                <a className={styles.ghostBtn} href={`https://www.youtube.com/watch?v=${meta.trailer}`} target="_blank" rel="noreferrer">▶ Trailer</a>
              ) : null}
            </div>
            <div className={styles.providerRow}>
              <span>Server source</span>
              <button className={provider === 'animesalt' ? styles.providerActive : ''} onClick={() => onProviderChange('animesalt')}>Anime Salt</button>
              <button className={provider === 'watchanimeworld' ? styles.providerActive : ''} onClick={() => onProviderChange('watchanimeworld')}>WatchAnimeWorld</button>
            </div>
            {notice ? <p className={styles.notice}>{notice}</p> : null}
          </div>
        </div>
      </div>

      {meta?.genres?.length ? (
        <div className={styles.chipRow}>
          {meta.genres.map((genre) => (
            <a key={genre} className={styles.chip} href={categoryUrl('genre', genre)} onClick={(e) => { e.preventDefault(); navigate(categoryUrl('genre', genre)) }}>
              {genre}
            </a>
          ))}
        </div>
      ) : null}

      {meta?.cast?.length ? (
        <div className={styles.castRow}>
          <h3 className={styles.blockTitle}>Cast</h3>
          <div className={styles.castScroll}>
            {meta.cast.map((person) => (
              <div className={styles.castCard} key={`${person.id}-${person.name}`}>
                {person.profile ? <img src={person.profile} alt={person.name} loading="lazy" /> : <span>{person.name.slice(0, 2).toUpperCase()}</span>}
                <strong>{person.name}</strong>
                {person.character ? <small>{person.character}</small> : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <AnimeSeasonPicker
        show={show}
        seasons={seasons}
        season={season}
        episodes={episodes}
        loading={episodesLoading}
        error={episodesError}
        activeEpisodeId={activeEpisodeId}
        onSeasonChange={onSeasonChange}
        onPlay={onPlay}
      />
    </section>
  )
}

export default function Anime() {
  const [provider, setProvider] = useState(PROVIDER)
  const [notice, setNotice] = useState('')
  const [home, setHome] = useState(null)
  const [view, setView] = useState('home')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [category, setCategory] = useState(null)
  const [items, setItems] = useState([])
  const [sort, setSort] = useState('popular')
  const [language, setLanguageState] = useState(getLanguage())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [selected, setSelected] = useState(null)
  const [info, setInfo] = useState(null)
  const [meta, setMeta] = useState(null)
  const [heroMeta, setHeroMeta] = useState(null)
  const [infoError, setInfoError] = useState('')
  const [infoLoading, setInfoLoading] = useState(false)
  const [season, setSeason] = useState(1)
  const [episodes, setEpisodes] = useState([])
  const [episodesLoading, setEpisodesLoading] = useState(false)
  const [episodesError, setEpisodesError] = useState('')

  const [activeEpisode, setActiveEpisode] = useState(null)
  const [servers, setServers] = useState([])
  const [serversLoading, setServersLoading] = useState(false)
  const [serversError, setServersError] = useState('')
  const [activeServer, setActiveServer] = useState(0)
  const [player, setPlayer] = useState(null)

  const [moreItems, setMoreItems] = useState([])
  const [nextPage, setNextPage] = useState(2)
  const [hasMore, setHasMore] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [watchlistTick, setWatchlistTick] = useState(0)
  const [historyTick, setHistoryTick] = useState(0)

  const playerAnchorRef = useRef(null)
  const detailsAnchorRef = useRef(null)
  const sentinelRef = useRef(null)
  const loadMoreRef = useRef(null)
  const loadingMoreRef = useRef(false)
  const detailTokenRef = useRef(0)

  const loadShowRef = useRef(null)
  const loadCategoryRef = useRef(null)
  const runSearchRef = useRef(null)
  const playEpisodeRef = useRef(null)

  const route = parseRoute()
  const homePools = useMemo(() => {
    const pools = [
      home?.newestDrops,
      home?.newAnimeArrivals,
      home?.mostWatchedShows,
      home?.cartoonSeries,
    ]
    return mapItems(uniqueItems(pools.flat()), provider)
  }, [home, provider])

  const hero = useMemo(() => {
    const candidate = home?.mostWatchedShows?.[0]
      || home?.newestDrops?.[0]
      || home?.newAnimeArrivals?.[0]
      || homePools[0]
    return toMediaItem(candidate, provider)
  }, [home, homePools, provider])

  const continueItems = useMemo(() => {
    const history = getHistory()
    void historyTick
    return history.map((entry) => {
      const found = homePools.find((item) => String(item.id) === String(entry.id))
      return {
        ...(found || { id: entry.id, title: entry.title, image: entry.image, type: entry.type }),
        _history: entry,
      }
    })
  }, [homePools, historyTick])

  const watchlistItems = useMemo(() => {
    void watchlistTick
    return getWatchlist().map((item) => toMediaItem(item, provider))
  }, [watchlistTick, provider])

  const sortedItems = useMemo(() => {
    const list = [...items]
    if (sort === 'az') list.sort((a, b) => titleOf(a).localeCompare(titleOf(b)))
    if (sort === 'rating') list.sort((a, b) => (Number(b.vote_average) || 0) - (Number(a.vote_average) || 0))
    if (sort === 'newest') list.reverse()
    return list
  }, [items, sort])

  const show = useMemo(() => (selected || info ? { ...(selected || {}), ...(info || {}) } : null), [selected, info])
  const seasons = info?.seasonsList || info?.seasons || []
  const routeName = route.name
  const noindex = routeName === 'watch' || view === 'search'

  function getListed(id) {
    void watchlistTick
    return isWatchlisted(id)
  }

  function getProgress(id) {
    void historyTick
    return historyProgress(id)
  }

  function toggleList(rawItem) {
    const item = rawItem?._raw || rawItem
    toggleWatchlist(item)
    setWatchlistTick((n) => n + 1)
  }

  async function fetchEpisodes(id, s, infoData) {
    try {
      const data = await renime.episodes(id, s, provider)
      const eps = Array.isArray(data) ? data : (data.episodes || [])
      if (eps.length) return eps
    } catch {}
    const fallback = (infoData?.episodesList || []).filter((ep) => String(ep.season) === String(s))
    return fallback.length ? fallback : (infoData?.episodesList || [])
  }

  async function loadEpisodes(id, s, infoData) {
    setEpisodesLoading(true)
    setEpisodesError('')
    setEpisodes([])
    const eps = await fetchEpisodes(id, s, infoData)
    if (eps.length) setEpisodes(eps)
    else setEpisodesError('No episode data available for this season.')
    setEpisodesLoading(false)
  }

  function buildPlayer(ep, server, idx, showOverride) {
    const current = showOverride || show || {}
    const epLabel = ep.episode ? `Ep ${ep.episode}` : (ep.title || 'Play')
    const seasonLabel = ep.season ? `S${ep.season} · ` : ''
    return {
      src: server?.url || '',
      title: titleOf(current),
      year: String(current.year || current.release_date || '').slice(0, 4),
      rating: null,
      overview: (current.description || current.overview || '').slice(0, 220),
      badge: `${seasonLabel}${epLabel}${server?.name ? ` · ${server.name}` : ''}`,
      selectedId: current.id,
    }
  }

  async function playEpisode(ep, showOverride) {
    const current = showOverride || show || {}
    if (!ep?.id) return
    setActiveEpisode(ep)
    setServers([])
    setServersError('')
    setServersLoading(true)
    setPlayer(null)
    setActiveServer(0)

    try {
      let data = await renime.embed(ep.id, provider)
      let raw = Array.isArray(data) ? data : (data.servers || [])
      let list = buildServers(raw, provider)
      setNotice('')

      if (!list.length && provider !== FALLBACK_PROVIDER) {
        data = await renime.embed(ep.id, FALLBACK_PROVIDER)
        raw = Array.isArray(data) ? data : (data.servers || [])
        list = buildServers(raw, FALLBACK_PROVIDER)
        if (list.length) setNotice(`${provider === 'animesalt' ? 'Anime Salt' : 'WatchAnimeWorld'} has no servers for this episode — showing ${FALLBACK_PROVIDER === 'animesalt' ? 'Anime Salt' : 'WatchAnimeWorld'} fallback.`)
      }

      if (!list.length) {
        setServersError('No streaming servers available for this episode. Try another server source above.')
        return
      }

      setServers(list)
      setActiveServer(0)
      setPlayer(buildPlayer(ep, list[0], 0, current))

      recordPlayback({
        id: current.id,
        title: titleOf(current),
        image: current.image || current.poster,
        type: current.type,
        season: ep.season || season,
        episode: ep.episode || ep.title || '',
        episodeId: ep.id,
        totalEpisodes: episodes.length,
      })
      setHistoryTick((n) => n + 1)
      requestAnimationFrame(() => playerAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    } catch (e) {
      setServersError(e.message || 'Failed to load streaming servers')
    } finally {
      setServersLoading(false)
    }
  }

  function selectServer(idx) {
    setActiveServer(idx)
    if (activeEpisode && servers[idx]) setPlayer(buildPlayer(activeEpisode, servers[idx], idx, show))
  }

  async function loadShow(rawItem, opts = {}) {
    const base = rawItem?._raw || rawItem
    if (!base?.id) return
    const initial = toMediaItem(base, provider)
    const token = ++detailTokenRef.current

    setSelected(initial)
    setInfo(null)
    setMeta(null)
    setInfoError('')
    setInfoLoading(true)
    setEpisodes([])
    setEpisodesError('')
    setActiveEpisode(null)
    setServers([])
    setServersError('')
    setPlayer(null)
    setActiveServer(0)
    setNotice('')
    if (!opts.noNavigate) navigate(titleUrl(initial), { scroll: false })

    try {
      const data = await renime.info(base.id, provider)
      if (token !== detailTokenRef.current) return
      const merged = toMediaItem({ ...base, ...data, id: base.id, type: data.type || base.type }, provider)
      const foundSeasons = data.seasonsList || data.seasons || []
      const targetSeason = Number(opts.season || foundSeasons[0] || 1)
      let eps = []

      setInfo(data)
      setSelected(merged)
      setSeason(targetSeason)

      eps = await fetchEpisodes(base.id, targetSeason, data)
      if (token !== detailTokenRef.current) return
      if (eps.length) setEpisodes(eps)
      else setEpisodesError('No episode data available for this season.')

      try {
        const metadata = await renime.meta({
          title: data.title || merged.title,
          year: data.year || merged.release_date,
          type: 'tv',
          season: targetSeason,
        })
        if (token === detailTokenRef.current && metadata?.available) setMeta(metadata)
      } catch {}

      if (opts.episodeId) {
        const ep = eps.find((entry) => String(entry.id) === String(opts.episodeId))
        if (ep) await playEpisode(ep, merged)
      } else if (opts.autoFirst && eps[0]) {
        await playEpisode(eps[0], merged)
      }

      if (!opts.skipScroll) {
        setTimeout(() => detailsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
      }
    } catch (e) {
      if (token === detailTokenRef.current) setInfoError(e.message || 'Failed to load details')
    } finally {
      if (token === detailTokenRef.current) setInfoLoading(false)
    }
  }

  async function onSeasonChange(next) {
    const s = Number(next)
    setSeason(s)
    setActiveEpisode(null)
    setServers([])
    setPlayer(null)
    setServersError('')
    if (selected) await loadEpisodes(selected.id, s, info)
    if (show) {
      try {
        const metadata = await renime.meta({
          title: titleOf(show),
          year: show.year || show.release_date,
          type: mediaTypeForMeta(show),
          season: s,
        })
        if (metadata?.available) setMeta(metadata)
      } catch {}
    }
  }

  async function runSearch(q, doNavigate = true) {
    const term = String(q || '').trim()
    if (!term) return
    setQuery(term)
    setView('search')
    setLoading(true)
    setError('')
    setResults([])
    setSelected(null)
    setInfo(null)
    setMeta(null)
    setPlayer(null)
    if (doNavigate) navigate(`/anime/search?q=${encodeURIComponent(term)}`)
    try {
      const data = await renime.search(term, provider)
      const found = Array.isArray(data) ? data : (data.items || data.results || [])
      setResults(mapItems(found, provider))
    } catch (e) {
      setError(e.message || 'Search failed')
    } finally {
      setLoading(false)
    }
  }

  async function loadCategory(path, label, opts = {}) {
    const page = Number(opts.page || 1)
    setView('category')
    setCategory({ path, label, page })
    setLoading(true)
    setError('')
    setItems([])
    setSelected(null)
    setInfo(null)
    setMeta(null)
    setPlayer(null)
    if (!opts.noNavigate) navigate(catalogUrl(path, page))
    try {
      const data = await renime.category(path, page, provider)
      const found = Array.isArray(data) ? data : (data.items || [])
      setItems(mapItems(found, provider))
      setNextPage(page + 1)
      setHasMore(Number(data?.totalPages || 1) > page)
    } catch (e) {
      setError(e.message || 'Could not load this category')
      setHasMore(false)
    } finally {
      setLoading(false)
    }
  }

  function resetHome() {
    setView('home')
    setQuery('')
    setError('')
    setSelected(null)
    setInfo(null)
    setMeta(null)
    setPlayer(null)
    setActiveEpisode(null)
    navigate('/anime/')
  }

  function chooseLanguage(id) {
    setLanguageState(id)
    setLanguage(id)
    loadCategory(`language/${id}`, `${LANGUAGES.find((l) => l.id === id)?.label || prettyLabel(id)} dubbed anime`)
  }

  async function loadMore() {
    if (loadingMoreRef.current) return
    loadingMoreRef.current = true
    setLoadingMore(true)

    try {
      if (view === 'category' && category) {
        const pageToLoad = category.page + 1
        const data = await renime.category(category.path, pageToLoad, provider)
        const found = mapItems(Array.isArray(data) ? data : (data.items || []), provider)
        setItems((prev) => uniqueItems([...prev, ...found]))
        setCategory({ ...category, page: pageToLoad })
        setHasMore(Number(data?.totalPages || 1) > pageToLoad)
      } else if (view === 'home') {
        const pageToLoad = nextPage
        const data = await renime.category('series', pageToLoad, provider)
        const found = mapItems(Array.isArray(data) ? data : (data.items || []), provider)
        setMoreItems((prev) => uniqueItems([...prev, ...found]))
        setNextPage(pageToLoad + 1)
        setHasMore(Number(data?.totalPages || 0) > pageToLoad)
      }
    } catch {
      setHasMore(false)
    } finally {
      loadingMoreRef.current = false
      setLoadingMore(false)
    }
  }

  loadShowRef.current = loadShow
  loadCategoryRef.current = loadCategory
  runSearchRef.current = runSearch
  playEpisodeRef.current = playEpisode
  loadMoreRef.current = loadMore

  useEffect(() => {
    let cancelled = false
    async function boot() {
      setLoading(true)
      setError('')
      try {
        const data = await renime.home(provider)
        if (cancelled) return
        setHome(data)

        const current = parseRoute()
        if (current.name === 'watch' || current.name === 'anime-detail') {
          const found = findItemInHome(data, current.id) || {
            id: current.id,
            title: prettyLabel(current.id),
            type: 'series',
          }
          await loadShowRef.current(found, {
            noNavigate: true,
            skipScroll: true,
            season: current.name === 'watch' ? Number(current.season || 1) : null,
            episodeId: current.episodeId || null,
          })
        } else if (current.name === 'category') {
          await loadCategoryRef.current(current.apiPath, `${groupLabel(current.group)}: ${prettyLabel(current.value)}`, {
            noNavigate: true,
            page: current.page || 1,
          })
        } else if (current.name === 'anime-search' && current.q) {
          await runSearchRef.current(current.q, false)
        }
      } catch (e) {
        if (!cancelled) setError(e.message || 'Failed to load Anime Salt home')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    boot()
    return () => { cancelled = true }
  }, [provider])

  useEffect(() => {
    if (!hero) return
    let cancelled = false
    setHeroMeta(null)
    renime.meta({ title: hero.title, year: hero.release_date || hero.year, type: mediaTypeForMeta(hero) })
      .then((data) => { if (!cancelled && data?.available) setHeroMeta(data) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [hero?.id])

  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !hasMore || loading) return
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) loadMoreRef.current?.()
    }, { rootMargin: '420px', threshold: 0 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [view, loading, hasMore, category?.path])

  const canonicalPath = routeName === 'watch' || routeName === 'anime-detail'
    ? titleUrl(show || { id: route.id, type: route.type })
    : view === 'category' && category
      ? catalogUrl(category.path, category.page > 1 ? category.page : 1)
      : '/anime/'

  const jsonLd = show
    ? {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'TVSeries',
            name: titleOf(show),
            image: show.image || meta?.poster,
            description: buildDescription(show, meta),
            genre: meta?.genres || [],
            datePublished: String(meta?.releaseDate || show.release_date || show.year || '').slice(0, 4) || undefined,
            ...(meta?.rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: meta.rating, bestRating: 10, ratingCount: meta.voteCount || 1 } } : {}),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'Anime', item: `${SITE_URL}/anime/` },
              { '@type': 'ListItem', position: 3, name: titleOf(show) },
            ],
          },
        ],
      }
    : {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: view === 'category' ? category?.label || 'Anime catalog' : 'Hindi Dubbed Anime & Cartoon Series',
        description: 'Season guides, language availability, cast and streaming links for anime and cartoon series.',
      }

  return (
    <div className={styles.page}>
      <SEO
        canonicalPath={canonicalPath}
        noindex={noindex}
        title={show ? titleOf(show) : view === 'category' ? category?.label : view === 'search' ? `Search: ${query}` : 'Hindi Dubbed Anime & Cartoon Series'}
        description={show ? buildDescription(show, meta) : 'Discover Hindi dubbed anime and cartoons with season guides, cast, ratings and fast streaming links.'}
        ogImage={show?.image || meta?.backdrop || hero?.image}
        ogType={show ? 'tv_show' : 'website'}
        jsonLd={jsonLd}
      />

      {player && (
        <div ref={playerAnchorRef} className={styles.playerBlock}>
          <Player
            {...player}
            sourceLabels={servers.map((s) => s.name || `Server ${s.server || ''}`.trim())}
            onClose={() => { setPlayer(null); setActiveEpisode(null); setServers([]) }}
          />
          {servers.length > 1 ? (
            <div className={styles.serverBar}>
              <span>Server</span>
              {servers.map((srv, i) => (
                <button
                  key={`${srv.server}-${i}`}
                  className={i === activeServer ? styles.serverActive : styles.serverBtn}
                  onClick={() => selectServer(i)}
                >
                  {srv.name || `Server ${srv.server || i + 1}`}
                </button>
              ))}
              <button className={styles.serverBtn} onClick={() => selectServer((activeServer + 1) % servers.length)}>Next ↻</button>
            </div>
          ) : null}
          {/abyss/i.test(servers[activeServer]?.name || '') ? (
            <p className={styles.tip}>Choose audio (Hindi, Tamil, Telugu, English…) inside the player, then press play.</p>
          ) : null}
          {serversError ? <p className={styles.errorText}>{serversError}</p> : null}
        </div>
      )}

      {serversLoading ? <p className={styles.loadingText}>Loading streaming servers…</p> : null}

      <div ref={detailsAnchorRef}>
        {infoLoading ? <p className={styles.loadingText}>Loading details…</p> : null}
        {infoError ? <p className={styles.errorText}>{infoError}</p> : null}
        {show ? (
          <DetailPanel
            show={show}
            meta={meta}
            seasons={seasons}
            season={season}
            episodes={episodes}
            episodesLoading={episodesLoading}
            episodesError={episodesError}
            activeEpisodeId={activeEpisode?.id}
            onSeasonChange={onSeasonChange}
            onPlay={playEpisode}
            onWatchlist={() => toggleList(show)}
            listed={getListed(show.id)}
            provider={provider}
            notice={notice}
            onProviderChange={(next) => {
              setProvider(next)
              setNotice(`Switched server source to ${next === 'animesalt' ? 'Anime Salt' : 'WatchAnimeWorld'}.`)
            }}
          />
        ) : null}
      </div>

      {meta?.similar?.length ? (
        <Rail title="You may also like" note="Matched from TMDB metadata" items={mapItems(meta.similar, provider)} onOpen={loadShow} onToggleList={toggleList} getListed={getListed} />
      ) : null}

      <div className={styles.toolbar}>
        <form className={styles.searchRow} onSubmit={(e) => { e.preventDefault(); runSearch(query) }}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search anime, cartoon…"
            className={styles.input}
            aria-label="Search anime"
          />
          <button type="submit" className={styles.primaryBtn}>Search</button>
          {view !== 'home' ? <button type="button" className={styles.ghostBtn} onClick={resetHome}>Home</button> : null}
        </form>
        <div className={styles.sortRow}>
          <span>Sort</span>
          {[
            ['popular', 'Popular'],
            ['newest', 'Newest'],
            ['rating', 'Rating'],
            ['az', 'A–Z'],
          ].map(([id, label]) => (
            <button key={id} className={sort === id ? styles.sortActive : styles.sortBtn} onClick={() => setSort(id)}>{label}</button>
          ))}
        </div>
      </div>

      <div className={styles.languageStrip}>
        <span className={styles.stripLabel}>Language</span>
        {LANGUAGES.map((lang) => (
          <button
            key={lang.id}
            className={`${styles.langChip} ${language === lang.id ? styles.langActive : ''}`}
            onClick={() => chooseLanguage(lang.id)}
          >
            <span>{lang.flag}</span>{lang.label}
          </button>
        ))}
      </div>

      <div className={styles.quickRow}>
        {QUICK_CATEGORIES.map((cat) => (
          <button key={cat.path} className={styles.quickChip} onClick={() => loadCategory(cat.path, cat.label)}>
            <span>{cat.icon}</span>{cat.label}
          </button>
        ))}
      </div>

      {view === 'home' ? (
        <>
          <Hero item={hero} meta={heroMeta} onPlay={() => loadShow(hero, { autoFirst: true })} onDetails={() => loadShow(hero)} />

          <Rail
            title="Continue watching"
            note="Pick up where you left off"
            items={continueItems}
            onOpen={(item) => {
              const h = item._history || {}
              const found = homePools.find((entry) => String(entry.id) === String(h.id)) || item
              loadShow(found, { season: h.season, episodeId: h.episodeId, autoFirst: !h.episodeId })
            }}
            onToggleList={toggleList}
            getListed={getListed}
          />

          <Rail
            title="Trending now"
            note="Most watched on Anime Salt"
            items={home?.mostWatchedShows || []}
            rank
            onOpen={loadShow}
            onToggleList={toggleList}
            getListed={getListed}
          />

          <Rail
            title="Fresh episode drops"
            note="New episodes added recently"
            items={home?.newestDrops || []}
            onOpen={loadShow}
            onToggleList={toggleList}
            getListed={getListed}
          />

          <Rail title="New anime arrivals" items={home?.newAnimeArrivals || []} onOpen={loadShow} onToggleList={toggleList} getListed={getListed} />
          <Rail title="Cartoon series" items={home?.cartoonSeries || []} onOpen={loadShow} onToggleList={toggleList} getListed={getListed} />

          <Rail
            title="Your watchlist"
            note="Saved on this device"
            items={watchlistItems}
            onOpen={loadShow}
            onToggleList={toggleList}
            getListed={getListed}
          />

          <section className={styles.gridBlock}>
            <div className={styles.railHead}>
              <h2 className={styles.railTitle}>Browse all series</h2>
              <span className={styles.railCount}>Infinite scroll enabled</span>
            </div>
            <div className={styles.grid}>
              {homePools.slice(0, 24).map((item) => (
                <MediaCard key={item.id} item={item} listed={getListed(item.id)} onOpen={loadShow} onToggleList={toggleList} />
              ))}
              {moreItems.map((item) => (
                <MediaCard key={`more-${item.id}`} item={item} listed={getListed(item.id)} onOpen={loadShow} onToggleList={toggleList} />
              ))}
            </div>
          </section>
        </>
      ) : (
        <section className={styles.gridBlock}>
          <div className={styles.railHead}>
            <div>
              <h2 className={styles.railTitle}>{view === 'search' ? `Results for “${query}”` : category?.label || 'Anime catalog'}</h2>
              <p className={styles.railNote}>{loading ? 'Loading…' : `${sortedItems.length} titles found`}</p>
            </div>
          </div>
          {error ? <p className={styles.errorText}>{error}</p> : null}
          {!loading && !error && sortedItems.length === 0 ? <p className={styles.empty}>No titles found. Try another search or filter.</p> : null}
          <div className={styles.grid}>
            {(view === 'search' ? results : sortedItems).map((item, i) => (
              <MediaCard key={`${item.id}-${i}`} item={item} listed={getListed(item.id)} onOpen={loadShow} onToggleList={toggleList} progress={getProgress(item.id)} />
            ))}
          </div>
        </section>
      )}

      {loading && !home ? (
        <div className={styles.grid}>
          {Array.from({ length: 12 }).map((_, i) => <div key={i} className={styles.skeleton} />)}
        </div>
      ) : null}

      {error && !home ? <p className={styles.errorText}>{error} — make sure Renime API is running.</p> : null}

      <div ref={sentinelRef} className={styles.sentinel}>
        {loadingMore ? 'Loading more…' : hasMore && view !== 'search' ? 'Scroll for more' : ''}
      </div>
    </div>
  )
}

