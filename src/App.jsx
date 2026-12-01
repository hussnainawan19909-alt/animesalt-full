import React, { useEffect, useState } from 'react'
import Anime from './pages/Anime.jsx'
import SEO from './components/SEO.jsx'
import { navigate, parseRoute, tabForRoute } from './lib/routes.js'
import styles from './App.module.css'

function clearAnimeSession() {
  ['mv_query', 'mv_player', 'an_query', 'an_player', 'an_selected'].forEach(k => sessionStorage.removeItem(k))
}

const TAB_PATHS = {
  home: '/',
  anime: '/anime/',
}

export default function App() {
  const [tab, setTab] = useState(() => tabForRoute(parseRoute()))
  const [homeKey, setHomeKey] = useState(0)
  const [searchSignal, setSearchSignal] = useState(0)

  useEffect(() => {
    function syncRoute() {
      setTab(tabForRoute(parseRoute()))
    }
    window.addEventListener('popstate', syncRoute)
    window.addEventListener('app:navigate', syncRoute)
    return () => {
      window.removeEventListener('popstate', syncRoute)
      window.removeEventListener('app:navigate', syncRoute)
    }
  }, [])

  function goTab(t) {
    setTab(t)
    navigate(TAB_PATHS[t] || '/anime/')
  }

  function goHome() {
    clearAnimeSession()
    setTab('home')
    setHomeKey(k => k + 1)
    navigate('/')
  }

  function triggerSearch() {
    setTab('home')
    navigate('/')
    setSearchSignal(s => s + 1)
  }

  return (
    <div className={styles.app}>
      <SEO
        canonicalPath={parseRoute().path}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Anime Salt',
          url: 'https://animesalt.cx/',
          potentialAction: {
            '@type': 'SearchAction',
            target: 'https://animesalt.cx/anime?q={search_term_string}',
            'query-input': 'required name=search_term_string',
          },
        }}
      />

      <header className={styles.header}>
        <div className={styles.left}>
          <a
            className={styles.logo}
            href="/"
            onClick={(e) => { e.preventDefault(); goHome() }}
            aria-label="Anime Salt home"
          >
            <span className={styles.logoAccent}>Anime</span> Salt
          </a>
          <nav className={styles.tabs} aria-label="Primary">
            <button className={styles.tab} onClick={goHome}>Home</button>
            <button className={`${styles.tab} ${tab === 'anime' ? styles.active : ''}`} onClick={() => goTab('anime')}>Anime</button>
          </nav>
        </div>
        <div className={styles.right}>
          <button className={styles.searchBtn} onClick={triggerSearch} aria-label="Search anime">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <span className={styles.searchText}>Search</span>
          </button>
        </div>
      </header>

      <main className={styles.main}>
        {tab === 'home' ? (
          <Anime key={homeKey} searchSignal={searchSignal} />
        ) : tab === 'anime' ? (
          <Anime key="anime" />
        ) : null}
      </main>

      <footer className={styles.footer}>
        <nav className={styles.footerNav} aria-label="Footer">
          <a href="/category/language/hindi/">Hindi Dubbed</a>
          <a href="/category/language/tamil/">Tamil Dubbed</a>
          <a href="/category/language/telugu/">Telugu Dubbed</a>
          <a href="/browse/series/">Anime Series</a>
          <a href="/a-z/">A–Z Directory</a>
        </nav>
        <p className={styles.footerText}>
          &copy; {new Date().getFullYear()} Anime Salt. Metadata from TMDB.{' '}
          <a
            href="https://www.codespecters.com/"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.footerLink}
          >
            Code Specter
          </a>
          {' '}| Digital Entertainment Democratized
        </p>
      </footer>
    </div>
  )
}
