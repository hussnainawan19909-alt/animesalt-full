import React from 'react'
import styles from './SeasonPicker.module.css'

function imageUrl(url) {
  if (!url) return ''
  if (url.startsWith('//')) return `https:${url}`
  return url
}

export default function AnimeSeasonPicker({
  show,
  seasons = [],
  season,
  episodes = [],
  loading = false,
  error = '',
  activeEpisodeId,
  onSeasonChange,
  onPlay,
}) {
  if (!show) return null

  const poster = imageUrl(show.image || show.background)

  return (
    <div className={styles.wrap}>
      <div className={styles.showHeader}>
        {poster && <img src={poster} alt={show.title} className={styles.showPoster} />}
        <div className={styles.showMeta}>
          <h3 className={styles.showName}>{show.title}</h3>
          {show.year && <span className={styles.showYear}>{show.year}</span>}
          {show.type && <span className={styles.showYear}>{show.type}</span>}
          {show.languages?.length > 0 && (
            <span className={styles.showRating}>{show.languages.slice(0, 3).join(', ')}</span>
          )}
        </div>
      </div>

      {seasons.length > 0 && (
        <div className={styles.seasonTabs}>
          {seasons.map(s => (
            <button
              key={s}
              className={`${styles.seasonTab} ${Number(s) === Number(season) ? styles.seasonActive : ''}`}
              onClick={() => onSeasonChange(s)}
            >
              S{s}
            </button>
          ))}
        </div>
      )}

      <div className={styles.episodesWrap}>
        {loading ? (
          <div className={styles.epGrid}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className={styles.epSkeleton} />
            ))}
          </div>
        ) : error ? (
          <p className={styles.noEps} style={{ color: '#ff6b6b' }}>{error}</p>
        ) : episodes.length > 0 ? (
          <div className={styles.epGrid}>
            {episodes.map((ep, i) => {
              const thumb = imageUrl(ep.image)
              const num = ep.episode || ep.episodeNumber || i + 1
              const active = activeEpisodeId && activeEpisodeId === ep.id
              return (
                <button
                  key={ep.id || `${season}-${num}`}
                  className={`${styles.epCard} ${active ? styles.epCardActive : ''}`}
                  onClick={() => onPlay(ep)}
                  title={ep.title || `Episode ${num}`}
                >
                  <div className={styles.epThumb}>
                    {thumb
                      ? <img src={thumb} alt={ep.title || `Episode ${num}`} loading="lazy" />
                      : <div className={styles.epThumbFallback}>▶</div>
                    }
                    <div className={styles.epPlayOverlay}>▶</div>
                  </div>
                  <div className={styles.epInfo}>
                    <span className={styles.epNum}>E{num}</span>
                    <span className={styles.epName}>{ep.title || `Episode ${num}`}</span>
                  </div>
                </button>
              )
            })}
          </div>
        ) : (
          <p className={styles.noEps}>No episode data available.</p>
        )}
      </div>
    </div>
  )
}
