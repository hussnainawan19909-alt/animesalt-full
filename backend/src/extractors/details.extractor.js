/**
 * Details Page Extractor
 * Copyright (c) 2025 Dark & Pyro Team
 * ⚠️ Educational use only. Respect copyright laws.
 */

const { BaseExtractor } = require('./base.extractor');
const { WatchAnimeWorldBase } = require('../base/base');

class DetailsExtractor extends BaseExtractor {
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
    if (link) {
      const fullUrl = this.base.buildUrl(link);
      const urlParts = fullUrl.split('/').filter(part => part);
      episodeId = urlParts[urlParts.length - 1] || '';
    }

    // AnimeSalt labels episodes as "Blue Box 1x1"; .num-epi is only "1".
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

  extractRecommended($) {
    const recommended = [];

    $('.owl-carousel .post, .recommended .post, section.post-lst .post').each((_, el) => {
      const title = this.extractText($(el).find('.entry-title').first());
      const image = this.extractImage($(el).find('img').first());
      const link = this.extractAttribute($(el).find('a.lnk-blk').first(), 'href');
      const year = this.extractText($(el).find('.year').first());

      if (!title || !link) return;

      const { id, type } = this.parseContentUrl(link);
      recommended.push({
        id,
        type: type || '',
        title,
        image: this.normalizeImageUrl(image),
        year: year || '',
      });
    });

    return recommended;
  }

  extractMetaContent($, property) {
    return this.extractAttribute($(`meta[property="${property}"]`).first(), 'content')
      || this.extractAttribute($(`meta[name="${property}"]`).first(), 'content');
  }

  async extract(html, url) {
    const $ = this.loadCheerio(html);

    // ── Title ──────────────────────────────────────────────────────────
    const title = this.extractText($('article.post.single h1').first())
      || this.extractText($('.bd h1').first())
      || this.extractText($('h1').first())
      || this.extractMetaContent($, 'og:title');

    // ── Posters + backdrop ─────────────────────────────────────────────
    let posterNode = $('article.post.single .bd > div[style*="text-align: center"] img').first();
    if (!posterNode.length) posterNode = $('article.post.single img').first();
    if (!posterNode.length) posterNode = $('.bd img').first();

    const image = this.extractImage(posterNode) || this.normalizeImageUrl(this.extractMetaContent($, 'og:image'));
    const imageUrl = this.normalizeImageUrl(image);

    let backgroundNode = $('.bghd img.TPostBg').first();
    if (!backgroundNode.length) backgroundNode = $('.bgft img.TPostBg').first();
    if (!backgroundNode.length) backgroundNode = $('.bghd img, .bgft img').first();
    const backgroundImage = this.extractImage(backgroundNode);

    // ── Facts: seasons, episodes, duration, year ───────────────────────
    const infoText = this.extractText($('#overview-text').parent().parent().prevAll().first())
      || this.extractText($('.bd').first());

    const seasonsMatch = infoText.match(/(\d{1,3})\s*Seasons?\b/i);
    const episodesMatch = infoText.match(/(\d{1,4})\s*Episodes?\b/i);
    const seasonsText = seasonsMatch ? seasonsMatch[1] : '';
    const episodesText = episodesMatch ? episodesMatch[1] : '';

    const durationMatch = infoText.match(/(\d{1,4}\s*(?:min|minutes|hr|hour)s?)\b/i);
    const duration = durationMatch ? durationMatch[1] : this.extractText($('.duration .overviewCss').first());

    const yearMatch = infoText.match(/\b(19\d{2}|20\d{2})\b/);
    const year = yearMatch ? yearMatch[1] : this.extractText($('.year .overviewCss').first());

    // ── Seasons ────────────────────────────────────────────────────────
    const seasonsList = [];
    let seasonNodes = $('.season-btn[data-season]');
    if (!seasonNodes.length) {
      seasonNodes = $('.aa-cnt.sub-menu a[data-season], .choose-season a[data-season], li.sel-temp a[data-season], .aa-drp .sub-menu a[data-season]');
    }

    seasonNodes.each((_, el) => {
      const seasonNum = parseInt(this.extractAttribute($(el), 'data-season'), 10);
      if (Number.isFinite(seasonNum) && !seasonsList.includes(seasonNum)) seasonsList.push(seasonNum);
    });

    if (!seasonsList.length) {
      const currentSeason = parseInt(this.extractText($('.n_s').first()), 10);
      if (Number.isFinite(currentSeason)) seasonsList.push(currentSeason);
    }
    if (!seasonsList.length && seasonsText) seasonsList.push(parseInt(seasonsText, 10));
    seasonsList.sort((a, b) => a - b);

    // ── Description + genres + languages ───────────────────────────────
    const description = this.extractText($('#overview-text p').first())
      || this.extractText($('.description').first())
      || this.extractMetaContent($, 'description');

    const genres = [];
    $('a[href*="/category/genre/"], .genres a').each((_, el) => {
      const genre = this.extractText($(el));
      if (genre && !genres.includes(genre)) genres.push(genre);
    });

    const languages = [];
    $('a[href*="/category/language/"], .loadactor a, .languages a').each((_, el) => {
      const language = this.extractText($(el));
      if (language && !languages.includes(language)) languages.push(language);
    });

    // ── Episodes ───────────────────────────────────────────────────────
    const episodes = [];
    let episodeNodes = $('#episode_by_temp article.post.episodes');
    if (!episodeNodes.length) episodeNodes = $('#episode_by_temp li');
    if (!episodeNodes.length) episodeNodes = $('article.post.episodes');

    episodeNodes.each((_, el) => {
      const node = $(el).is('article.post.episodes') ? $(el) : $(el).find('article.post.episodes').first();
      const target = node.length ? node : $(el);
      const episode = this.extractEpisode($, target, seasonsList[0] || seasonsText);
      if (episode.id || episode.title) episodes.push(episode);
    });

    // ── Type + post id ─────────────────────────────────────────────────
    let type = 'unknown';
    if (url.includes('/series/')) type = 'series';
    else if (url.includes('/movies/') || url.includes('/movie/')) type = 'movie';

    const bodyClass = $('body').attr('class') || '';
    const postIdMatch = bodyClass.match(/postid-(\d+)/);

    const result = {
      id: '',
      type,
      postId: postIdMatch ? postIdMatch[1] : '',
      title: title || '',
      image: imageUrl,
      background: backgroundImage || '',
      description: description || '',
      genres,
      languages,
      duration: duration || '',
      year: year || '',
      recommended: this.extractRecommended($),
    };

    if (type !== 'movie') {
      result.seasonsList = seasonsList.length ? seasonsList : (seasonsText ? [parseInt(seasonsText, 10)] : []);
      result.seasons = result.seasonsList;
      result.episodes = episodesText || String(episodes.length || '');
      result.episodesList = episodes;
    }

    return result;
  }

  async extractFromUrl(id) {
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
        const data = await this.extract(html, url);
        data.id = id;
        return data;
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError || new Error(`Failed to fetch details for ID: ${id}`);
  }
}

module.exports = { DetailsExtractor };
