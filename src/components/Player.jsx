import React, { useState, useEffect, useRef } from 'react'
import styles from './Player.module.css'

const PROVIDER_NAMES = ['Vidora', 'VidSrc', '2Embed']

export default function Player({ src, sources, sourceLabels, title, year, rating, overview, badge, onClose }) {
  const list = sources && sources.length ? sources : (src ? [src] : [])
  const [idx, setIdx] = useState(0)
  const [status, setStatus] = useState('loading') // loading | ready | error
  const timerRef = useRef(null)
  const iframeRef = useRef(null)

  useEffect(() => {
    setIdx(0)
    setStatus('loading')
  }, [list.join('|')])

  useEffect(() => {
    // timeout fallback: if iframe doesn't load in 10s, try next
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      // Only auto-switch if still loading (onLoad didn't fire)
      if (status === 'loading' && idx < list.length - 1) {
        setIdx(i => i + 1)
        setStatus('loading')
      } else if (status === 'loading') {
        setStatus('error')
      }
    }, 6000)
    return () => { if (timerRef.current) clearTimeout(timerRef.current) }
  }, [idx, list.length, status])

  if (!list.length) return null

  const currentSrc = list[idx]
  const providerName = sourceLabels?.[idx] || PROVIDER_NAMES[idx] || `Server ${idx + 1}`

  function handleLoad() {
    if (timerRef.current) clearTimeout(timerRef.current)
    setStatus('ready')
  }

  function handleError() {
    if (timerRef.current) clearTimeout(timerRef.current)
    if (idx < list.length - 1) {
      setIdx(i => i + 1)
      setStatus('loading')
    } else {
      setStatus('error')
    }
  }

  function tryNext() {
    if (idx < list.length - 1) {
      setIdx(i => i + 1)
      setStatus('loading')
    }
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.meta}>
        <div className={styles.metaTop}>
          <h2 className={styles.title}>{title}</h2>
          {onClose && (
            <button className={styles.closeBtn} onClick={onClose} aria-label="Close player">✕</button>
          )}
        </div>
        <div className={styles.pills}>
          {year && <span className={styles.pill}>{year}</span>}
          {rating && <span className={`${styles.pill} ${styles.gold}`}>★ {rating}</span>}
          {badge && <span className={`${styles.pill} ${styles.badge}`}>{badge}</span>}
          {list.length > 1 && <span className={styles.pill}>Source: {providerName}</span>}
        </div>
        {overview && <p className={styles.overview}>{overview}</p>}
      </div>
      <div className={styles.playerBox}>
        {status === 'error' ? (
          <div className={styles.errorBox}>
            <p>Playback failed on all providers.</p>
            {list.length > 1 && idx < list.length - 1 && (
              <button className={styles.retryBtn} onClick={tryNext}>Try next source</button>
            )}
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            src={currentSrc}
            allowFullScreen
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            title={title}
            onLoad={handleLoad}
            onError={handleError}
          />
        )}
        {status === 'loading' && list.length > 1 && (
          <div className={styles.loadingOverlay}>
            <span>Loading via {providerName}…</span>
            {idx < list.length - 1 && (
              <button className={styles.skipBtn} onClick={tryNext}>Skip to next source</button>
            )}
          </div>
        )}
        {status === 'ready' && list.length > 1 && idx < list.length - 1 && (
          <div className={styles.sourceBar}>
            <span>Not working? </span>
            <button className={styles.skipBtn} onClick={tryNext}>Try next source ({PROVIDER_NAMES[idx + 1] || 'next'})</button>
          </div>
        )}
      </div>
    </div>
  )
}