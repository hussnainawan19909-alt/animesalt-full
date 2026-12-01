/**
 * Episodes Page Extractor
 * Copyright (c) 2025 Dark & Pyro Team
 * ⚠️ Educational use only. Respect copyright laws.
 */

const { BaseExtractor } = require('./base.extractor');
const { WatchAnimeWorldBase } = require('../base/base');

class EpisodesExtractor extends BaseExtractor {
  constructor(providerKey) {
    super();
    this.base = new WatchAnimeWorldBase(providerKey);
  }

  getSourceName() {
    return this.base.providerName || 'AnimeSalt';
  }

  extractEpisode($, item, fallbackSeason = '') {
    const episodeNum = this.extractText($(item).find('.num-epi').first());
    const title = this.extractText($(item).find('.entry-title').first());
    const image = this.extractImage($(item).find('img').first());
    const link = this.extractAttribute($(item).find('a.lnk-blk').first(), 'href');

    let episodeId = '';
    if (link) episodeId = this.parseContentUrl(link).id;

    const parsed = this.parseSeasonEpisode(title || episodeId || episodeNum, fallbackSeason);
    const plainNumber = episodeNum.match(/^\d{1,4}$/);

    return {
      id: episodeId,
      season: parsed.season || String(fallbackSeason || ''),
      episode: parsed.episode || (plainNumber ? plainNumber[1] : ''),
      title: title || '',
      image: this.normalizeImageUrl(image),
    };
  }

  async extract(html, season = '') {
    const $ = this.loadCheerio(html);
    const episodes = [];

    let nodes = $('article.post.episodes');
    if (!nodes.length) nodes = $('li').filter((_, el) => $(el).find('article.post.episodes').length > 0);
    if (!nodes.length) nodes = $('#episode_by_temp li');

    nodes.each((_, el) => {
      const node = $(el).is('article.post.episodes') ? $(el) : $(el).find('article.post.episodes').first();
      const target = node.length ? node : $(el);
      const episode = this.extractEpisode($, target, season);
      if (episode.id || episode.title) episodes.push(episode);
    });

    return episodes;
  }

  async getPostId(id) {
    const { httpClient } = require('../utils/http');
    const { getRandomUserAgent } = require('../config/user-agents');

    const urls = [
      `${this.base.baseUrl}/series/${id}/`,
      `${this.base.baseUrl}/movies/${id}/`,
    ];

    let lastError;
    for (const url of urls) {
      try {
        const html = await httpClient.get(url, {
          headers: { 'User-Agent': getRandomUserAgent() },
        });
        const $ = this.loadCheerio(html);
        const bodyClass = $('body').attr('class') || '';
        const postIdMatch = bodyClass.match(/postid-(\d+)/);
        if (postIdMatch) return postIdMatch[1];
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError || new Error(`Failed to fetch post ID for ID: ${id}`);
  }

  async extractFromAjax(id, season) {
    const { httpClient } = require('../utils/http');
    const { getRandomUserAgent } = require('../config/user-agents');

    const postId = await this.getPostId(id);
    const ajaxUrl = `${this.base.baseUrl}/wp-admin/admin-ajax.php?action=action_select_season&season=${season}&post=${postId}`;
    const html = await httpClient.get(ajaxUrl, {
      headers: {
        'User-Agent': getRandomUserAgent(),
        Accept: '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: `${this.base.baseUrl}/series/${id}/`,
        'X-Requested-With': 'XMLHttpRequest',
      },
    });

    return {
      postId,
      episodes: await this.extract(html, season),
    };
  }
}

module.exports = { EpisodesExtractor };
