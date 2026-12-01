/**
 * TMDB proxy controllers.
 * Metadata only. The TMDB key stays on the server.
 * Educational use only. Respect copyright laws.
 */

const tmdb = require('../services/tmdb.service');
const { logger } = require('../utils/logger');

class TmdbController {
  async proxy(req, res) {
    try {
      const rawPath = req.query.path;
      if (typeof rawPath !== 'string' || !rawPath.trim()) {
        return res.status(400).json({ error: 'Query parameter "path" is required' });
      }

      const query = { ...req.query };
      delete query.path;

      const data = await tmdb.get(rawPath, query);
      return res.status(200).json(data);
    } catch (error) {
      logger.warn(`TMDB proxy rejected: ${error.message}`);
      const status = error.status === 429 ? 429 : 400;
      return res.status(status).json({ error: error.message });
    }
  }

  async meta(req, res) {
    try {
      const { title, year, type, id, season } = req.query;
      const data = await tmdb.getMeta({
        title: typeof title === 'string' ? title : '',
        year: typeof year === 'string' ? year : '',
        type: typeof type === 'string' ? type : 'tv',
        id: typeof id === 'string' ? id : null,
        season: typeof season === 'string' ? season : null,
      });
      return res.status(200).json(data);
    } catch (error) {
      logger.warn(`TMDB meta lookup failed: ${error.message}`);
      return res.status(200).json({ available: false, reason: error.message });
    }
  }
}

module.exports = { TmdbController };
