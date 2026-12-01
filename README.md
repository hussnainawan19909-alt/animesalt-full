# Anime Salt

Minimal anime streaming site built with React + Vite.

## Stack
- **React 18** + **Vite**
- **TMDB API** â€” anime series metadata, posters, ratings
- **Renime API** â€” anime catalog, streaming providers (Anime Salt primary, WatchAnimeWorld fallback)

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
â”œâ”€â”€ lib/
â”‚   â””â”€â”€ api.js          # Renime API + TMDB proxy helpers
â”œâ”€â”€ components/
â”‚   â”œâ”€â”€ Player.jsx      # Embed iframe + source fallback
â”‚   â”œâ”€â”€ AnimeSeasonPicker.jsx
â”‚   â””â”€â”€ AnimeSeasonPicker.module.css
â”œâ”€â”€ pages/
â”‚   â””â”€â”€ Anime.jsx       # Anime catalog, home rails, watch/detail pages
â”œâ”€â”€ App.jsx             # Header + tab routing
â”œâ”€â”€ App.module.css
â”œâ”€â”€ main.jsx
â””â”€â”€ index.css           # CSS variables + global reset
```
