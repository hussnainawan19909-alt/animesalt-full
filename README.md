# Anime Salt

Minimal anime streaming site built with React + Vite.

## Stack
- **React 18** + **Vite**
- **TMDB API** — anime series metadata, posters, ratings
- **Renime API** — anime catalog, streaming providers (Anime Salt primary, WatchAnimeWorld fallback)

## Setup

```bash
npm install
npm run dev
```

## Configuration

The frontend calls the Renime API server-side proxy for TMDB metadata; no API key is exposed in the browser.

## Project Structure

```
src/
├── lib/
│   └── api.js          # Renime API + TMDB proxy helpers
├── components/
│   ├── Player.jsx      # Embed iframe + source fallback
│   ├── AnimeSeasonPicker.jsx
│   └── AnimeSeasonPicker.module.css
├── pages/
│   └── Anime.jsx       # Anime catalog, home rails, watch/detail pages
├── App.jsx             # Header + tab routing
├── App.module.css
├── main.jsx
└── index.css           # CSS variables + global reset
```
