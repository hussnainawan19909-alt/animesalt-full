/**
 * TMDB metadata service.
 * The API key is read from .env and never returned to clients.
 * Educational use only. Respect copyright laws.
 */

const axios = require('axios');

const TMDB_BASE = 'https://api.themoviedb.org/3';
const IMAGE_BASE = 'https://image.tmdb.org/t/p';
const CACHE_TTL_MS = 1000 * 60 * 30;

const PATH_ALLOWLIST = [
  /^\/trending\/(movie|tv)\/(day|week)$/,
  /^\/(movie|tv)\/(popular|top_rated)$/,
  /^\/movie\/(now_playing|upcoming)$/,
  /^\/tv\/(airing_today|on_the_air)$/,
  /^\/discover\/(movie|tv)$/,
  /^\/search\/(movie|tv|multi)$/,
  /^\/(movie|tv)\/\d+$/,
  /^\/(movie|tv)\/\d+\/(credits|videos|similar|recommendations|images|release_dates|content_ratings)$/,
  /^\/tv\/\d+\/season\/\d+$/,
  /^\/tv\/\d+\/season\/\d+\/(credits|videos|images)$/,
  /^\/person\/\d+$/,
  /^\/person\/\d+\/(movie_credits|tv_credits|combined_credits)$/,
];

const ALLOWED_QUERY_KEYS = new Set([
  'page',
  'language',
  'query',
  'year',
  'primary_release_year',
  'first_air_date_year',
  'include_adult',
  'with_genres',
  'with_origin_country',
  'sort_by',
  'region',
  'append_to_response',
]);

const ALLOWED_SORT_VALUES = new Set([
  'popularity.desc',
  'popularity.asc',
  'vote_average.desc',
  'vote_average.asc',
  'release_date.desc',
  'release_date.asc',
  'first_air_date.desc',
  'first_air_date.asc',
  'title.asc',
  'name.asc',
]);

const ALLOWED_APPEND_VALUES = new Set([
  'credits',
  'videos',
  'similar',
  'recommendations',
  'images',
  'release_dates',
  'content_ratings',
]);

const cache = new Map();

function normalizePath(rawPath) {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    throw new Error('TMDB path is required');
  }

  let path;
  try {
    path = decodeURIComponent(rawPath.trim());
  } catch {
    throw new Error('Invalid TMDB path encoding');
  }

  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/\/+$/, '') || '/';

  if (
    path.includes('..') ||
    path.includes('//') ||
    path.includes('\\') ||
    path.includes('@') ||
    path.includes(':') ||
    /[?#]/.test(path)
  ) {
    throw new Error('Invalid TMDB path');
  }

  if (!PATH_ALLOWLIST.some((pattern) => pattern.test(path))) {
    throw new Error('TMDB path is not allowed');
  }

  return path;
}

function sanitizeQuery(input = {}) {
  const output = {};

  for (const [rawKey, rawValue] of Object.entries(input)) {
    if (!ALLOWED_QUERY_KEYS.has(rawKey) || rawValue === undefined || rawValue === null) continue;
    const value = String(rawValue).trim();
    if (!value || value.length > 200) continue;

    switch (rawKey) {
      case 'page': {
        const page = parseInt(value, 10);
        if (Number.isFinite(page) && page >= 1) output.page = String(Math.min(page, 500));
        break;
      }
      case 'language':
        if (/^[a-z]{2}(?:-[A-Za-z]{2})?$/i.test(value)) output.language = value;
        break;
      case 'query':
        output.query = value.slice(0, 100);
        break;
      case 'year':
      case 'primary_release_year':
      case 'first_air_date_year':
        if (/^\d{4}$/.test(value)) output[rawKey] = value;
        break;
      case 'include_adult':
        output.include_adult = 'false';
        break;
      case 'with_genres':
        if (/^[\d,]+$/.test(value) && value.length <= 60) output.with_genres = value;
        break;
      case 'with_origin_country':
        if (/^[A-Za-z,]+$/.test(value) && value.length <= 40) output.with_origin_country = value.toUpperCase();
        break;
      case 'sort_by':
        if (ALLOWED_SORT_VALUES.has(value)) output.sort_by = value;
        break;
      case 'region':
        if (/^[A-Z]{2}$/.test(value.toUpperCase())) output.region = value.toUpperCase();
        break;
      case 'append_to_response': {
        const parts = value.split(',').map((v) => v.trim()).filter(Boolean);
        if (parts.length && parts.every((v) => ALLOWED_APPEND_VALUES.has(v))) {
          output.append_to_response = [...new Set(parts)].join(',');
        }
        break;
      }
      default:
        break;
    }
  }

  return output;
}

function cacheKey(path, params) {
  const sorted = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  return `${path}?${sorted}`;
}

async function get(pathInput, queryInput = {}) {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) {
    throw new Error('TMDB_API_KEY is not configured');
  }

  const path = normalizePath(pathInput);
  const params = sanitizeQuery(queryInput);
  const key = cacheKey(path, params);
  const now = Date.now();
  const cached = cache.get(key);

  if (cached && cached.expires > now) return cached.value;
  if (cache.size > 500) cache.clear();

  try {
    const response = await axios.get(`${TMDB_BASE}${path}`, {
      params: { ...params, api_key: apiKey },
      timeout: 10000,
      headers: { Accept: 'application/json' },
    });
    cache.set(key, { value: response.data, expires: now + CACHE_TTL_MS });
    return response.data;
  } catch (error) {
    const status = error.response?.status;
    if (status === 429 || (status >= 500 && status < 600)) {
      const stale = cache.get(key);
      if (stale) return stale.value;
    }
    const message = status ? `TMDB request failed (${status})` : 'TMDB request failed';
    const wrapped = new Error(message);
    wrapped.status = status || 502;
    throw wrapped;
  }
}

function imageUrl(path, size = 'w500') {
  if (!path || typeof path !== 'string') return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${IMAGE_BASE}/${size}${path.startsWith('/') ? path : `/${path}`}`;
}

function normalizeTitle(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function pickBestSearchResult(results = [], title = '', year = '') {
  if (!results.length) return null;
  const wanted = normalizeTitle(title);
  const wantedYear = parseInt(year, 10);

  let best = results[0];
  let bestScore = -1;

  for (const item of results) {
    const candidate = normalizeTitle(item.title || item.name || '');
    let score = candidate === wanted ? 100 : candidate.includes(wanted) || wanted.includes(candidate) ? 60 : 0;
    const candidateYear = parseInt((item.release_date || item.first_air_date || '').slice(0, 4), 10);
    if (wantedYear && candidateYear === wantedYear) score += 30;
    if (wantedYear && candidateYear && Math.abs(candidateYear - wantedYear) === 1) score += 8;
    if (item.popularity) score += Math.min(Number(item.popularity) / 100, 10);
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }

  return best;
}

function cleanSimilar(items = []) {
  return items.slice(0, 12).map((item) => ({
    id: item.id,
    title: item.title || item.name || '',
    poster: imageUrl(item.poster_path, 'w342'),
    backdrop: imageUrl(item.backdrop_path, 'w780'),
    rating: item.vote_average || 0,
    year: (item.release_date || item.first_air_date || '').slice(0, 4),
    overview: item.overview || '',
  }));
}

function cleanCast(items = []) {
  return items.slice(0, 12).map((person) => ({
    id: person.id,
    name: person.name,
    character: person.character || '',
    profile: imageUrl(person.profile_path, 'w185'),
  }));
}

function pickTrailer(videos = []) {
  const preferred = videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer')
    || videos.find((v) => v.site === 'YouTube' && v.type === 'Teaser')
    || videos.find((v) => v.site === 'YouTube');
  return preferred?.key || null;
}

async function getMeta({ title = '', year = '', type = 'tv', id = null, season = null } = {}) {
  const mediaType = type === 'movie' ? 'movie' : 'tv';
  const numericId = id && /^\d+$/.test(String(id)) ? String(id) : null;
  let tmdbId = numericId;

  if (!tmdbId) {
    const cleanTitle = String(title).trim();
    if (!cleanTitle) return { available: false, reason: 'Title is required for metadata lookup' };

    const searchPath = `/search/${mediaType}`;
    const searchParams = { query: cleanTitle, include_adult: 'false' };
    if (/^\d{4}$/.test(String(year))) {
      if (mediaType === 'movie') searchParams.year = String(year);
      else searchParams.first_air_date_year = String(year);
    }

    const search = await get(searchPath, searchParams);
    const match = pickBestSearchResult(search.results, cleanTitle, year);
    if (!match) return { available: false, reason: 'No TMDB match found' };
    tmdbId = String(match.id);
  }

  const details = await get(`/${mediaType}/${tmdbId}`, {
    append_to_response: 'credits,videos,similar,recommendations',
  });

  const seasonNumber = season && /^\d+$/.test(String(season)) ? String(season) : null;
  let seasonDetails = null;
  if (mediaType === 'tv' && seasonNumber) {
    try {
      seasonDetails = await get(`/tv/${tmdbId}/season/${seasonNumber}`);
    } catch {
      seasonDetails = null;
    }
  }

  const similar = details.similar?.results?.length
    ? details.similar.results
    : details.recommendations?.results || [];

  return {
    available: true,
    id: details.id,
    mediaType,
    title: details.title || details.name || title,
    overview: details.overview || '',
    tagline: details.tagline || '',
    poster: imageUrl(details.poster_path, 'w500'),
    backdrop: imageUrl(details.backdrop_path, 'w1280'),
    rating: details.vote_average || 0,
    voteCount: details.vote_count || 0,
    releaseDate: details.release_date || details.first_air_date || '',
    genres: (details.genres || []).map((g) => g.name),
    cast: cleanCast(details.credits?.cast),
    trailer: pickTrailer(details.videos?.results),
    similar: cleanSimilar(similar),
    seasons: (details.seasons || [])
      .filter((s) => s.season_number > 0)
      .map((s) => ({
        number: s.season_number,
        name: s.name || `Season ${s.season_number}`,
        episodeCount: s.episode_count || 0,
        airDate: s.air_date || '',
        poster: imageUrl(s.poster_path, 'w342'),
        overview: s.overview || '',
      })),
    seasonDetails: seasonDetails
      ? {
          number: seasonDetails.season_number,
          name: seasonDetails.name || `Season ${seasonNumber}`,
          episodes: (seasonDetails.episodes || []).map((ep) => ({
            number: ep.episode_number,
            title: ep.name || `Episode ${ep.episode_number}`,
            overview: ep.overview || '',
            airDate: ep.air_date || '',
            still: imageUrl(ep.still_path, 'w500'),
            rating: ep.vote_average || 0,
          })),
        }
      : null,
  };
}

module.exports = {
  get,
  getMeta,
  normalizePath,
  sanitizeQuery,
  imageUrl,
};
