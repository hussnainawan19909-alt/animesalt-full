import React, { useEffect } from 'react'
import { SITE_URL, canonicalUrl } from '../lib/routes.js'

const SITE_NAME = 'Anime Salt'
const DEFAULT_DESC = 'Discover Hindi dubbed anime and cartoon series with season guides, cast, ratings and fast streaming links.'

function setMeta(name, content, attr = 'name') {
  let el = document.querySelector(`meta[${attr}="${name}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, name)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setLink(rel, href) {
  let el = document.querySelector(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', rel)
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

export default function SEO({
  title,
  description,
  canonical,
  canonicalPath,
  ogImage,
  ogType = 'website',
  jsonLd,
  noindex = false,
  locale = 'en_IN',
}) {
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — Watch Hindi Dubbed Anime Online`
  const desc = description || DEFAULT_DESC
  const url = canonical || (canonicalPath ? canonicalUrl(canonicalPath) : SITE_URL)
  const image = ogImage || `${SITE_URL}/og-default.jpg`
  const robots = noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'
  const ldKey = jsonLd ? JSON.stringify(jsonLd) : ''

  useEffect(() => {
    document.title = fullTitle
    document.documentElement.setAttribute('lang', 'en')

    setMeta('description', desc)
    setMeta('robots', robots)
    setMeta('og:site_name', SITE_NAME, 'property')
    setMeta('og:title', fullTitle, 'property')
    setMeta('og:description', desc, 'property')
    setMeta('og:url', url, 'property')
    setMeta('og:type', ogType, 'property')
    setMeta('og:image', image, 'property')
    setMeta('og:locale', locale, 'property')
    setMeta('twitter:card', 'summary_large_image')
    setMeta('twitter:title', fullTitle)
    setMeta('twitter:description', desc)
    setMeta('twitter:image', image)
    setLink('canonical', url)

    let script = document.querySelector('script[data-seo-jsonld]')
    if (!script) {
      script = document.createElement('script')
      script.type = 'application/ld+json'
      script.setAttribute('data-seo-jsonld', 'true')
      document.head.appendChild(script)
    }
    if (ldKey) script.textContent = ldKey
    else script.remove()
  }, [fullTitle, desc, url, image, ogType, robots, locale, ldKey])

  return null
}
