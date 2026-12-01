/**
 * Copyright (c) 2025 Dark & Pyro Team
 * ⚠️ Educational use only. Respect copyright laws.
 */

const cheerio = require('cheerio');
const { httpClient } = require('../utils/http');
const { logger } = require('../utils/logger');
const { ScraperError } = require('../utils/errors');

class BaseExtractor {
  async scrape(url, options) {
    try {
      logger.info(`Scraping URL: ${url}`);
      const html = await httpClient.get(url, options);
      const data = await this.extract(html, url);

      return {
        data,
        metadata: {
          url,
          extractedAt: new Date().toISOString(),
          source: this.getSourceName(),
          provider: this.base?.providerId || 'unknown',
        },
      };
    } catch (error) {
      logger.error(`Failed to scrape ${url}`, error);
      throw new ScraperError(
        `Failed to scrape ${url}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        error instanceof Error ? error : undefined
      );
    }
  }

  loadCheerio(html) {
    return cheerio.load(html);
  }

  sanitizeText(text) {
    if (!text) return '';
    return text.trim().replace(/\s+/g, ' ');
  }

  extractAttribute(element, attribute) {
    return element?.attr(attribute)?.trim() || '';
  }

  extractText(element) {
    return this.sanitizeText(element?.text());
  }

  /**
   * Extract a lazily-loaded image src (AnimeSalt stores real URLs in data-src).
   */
  extractImage(el) {
    const raw = this.extractAttribute(el, 'data-src')
      || this.extractAttribute(el, 'data-lazy-src')
      || this.extractAttribute(el, 'data-original')
      || this.extractAttribute(el, 'src');
    return this.normalizeImageUrl(raw);
  }

  normalizeImageUrl(imageUrl) {
    if (!imageUrl) return '';

    // Protocol-relative → https
    if (imageUrl.startsWith('//')) {
      imageUrl = `https:${imageUrl}`;
    }

    // Common CDN / legacy domain fixes (both sites share similar image infra)
    imageUrl = imageUrl
      .replace(/img\.anime-world\.co/g, 'img.watchanimeworld.net')
      .replace(/http:\/\//g, 'https://');

    return imageUrl;
  }

  /**
   * Parse season/episode numbers from labels like "Blue Box 1x1", "S2E8",
   * "blue-box-2x8" or a plain episode number with a known season.
   */
  parseSeasonEpisode(label = '', fallbackSeason = '') {
    const source = String(label || '');
    let season = '';
    let episode = '';

    const cross = source.match(/(?:^|\D)(\d{1,3})\s*[xX]\s*(\d{1,4})(?:\D|$)/);
    if (cross) {
      season = cross[1];
      episode = cross[2];
    } else {
      const s01e = source.match(/[sS](\d{1,3})\s*[eE](\d{1,4})/);
      if (s01e) {
        season = s01e[1];
        episode = s01e[2];
      } else {
        const plain = source.match(/(?:episode|ep|\b)(\d{1,4})\b/i);
        if (plain) episode = plain[1];
        season = String(fallbackSeason || '');
      }
    }

    return { season: String(season || ''), episode: String(episode || '') };
  }

  /**
   * Extract slug / type from a full or relative content URL.
   */
  parseContentUrl(link) {
    if (!link) {
      return { id: '', type: 'unknown' };
    }

    const fullUrl = this.base ? this.base.buildUrl(link) : link;
    const cleanUrl = fullUrl.replace(/\/$/, '');
    const urlParts = cleanUrl.split('/').filter(Boolean);
    const id = urlParts[urlParts.length - 1] || '';

    let type = 'unknown';
    if (fullUrl.includes('/series/')) {
      type = 'series';
    } else if (fullUrl.includes('/movies/') || fullUrl.includes('/movie/')) {
      type = 'movie';
    }

    return { id, type, fullUrl };
  }
}

module.exports = { BaseExtractor };
