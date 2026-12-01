/**
 * Embed proxy controller
 * Streams third-party player HTML through the API origin so browsers allow
 * embedding and upstream frame-ancestors / X-Frame-Options are stripped.
 * Educational use only.
 */

const cloudscraper = require('cloudscraper');

const ALLOWED_HOSTS = [
  'play.zephyrix.org',
  'synthnova.net',
  'watchanimeworld.top',
  'watchanimeworld.one',
  'watchanimeworld.net',
  'watchanimeworld.cc',
  'animesalt.link',
  'animesalt.cx',
  'ravok.buzz',
];

const AD_HOST_PATTERN = /(devestseiren|adsterra|propellerads|onclck|adservice|popads)/i;

// Player API + HLS/CDN hosts. Video segments live on rotating zn-grid*.top hosts.
const ALLOWED_HOST_PATTERN = /^(play\.zephyrix\.org|synthnova\.net|watchanimeworld\.(top|one|net|cc)|animesalt\.(link|cx)|(?:s\d+\.)?zn-grid\d+\.top|(?:[a-z0-9-]+\.)?ravok\.buzz|as-cdn\d+\.top)$/i;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isAllowedUrl(raw) {
  try {
    const u = new URL(raw);
    if (!['http:', 'https:'].includes(u.protocol)) return false;
    return ALLOWED_HOST_PATTERN.test(u.hostname);
  } catch {
    return false;
  }
}

function refererFor(raw) {
  const u = new URL(raw);
  const host = u.hostname.toLowerCase();
  if (host.includes('zephyrix') || host.includes('synthnova') || host.includes('watchanimeworld') || host.includes('zn-grid')) {
    return 'https://watchanimeworld.top/';
  }
  return `${u.protocol}//${host}/`;
}

function originFor(referer) {
  return new URL(referer).origin;
}

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function apiBaseFromRequest(req) {
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  return `${proto}://${req.get('host')}/api`;
}

function stripFrameHeaders(res) {
  const strip = [
    'content-security-policy',
    'content-security-policy-report-only',
    'x-frame-options',
    'cross-origin-embedder-policy',
    'cross-origin-opener-policy',
    'cross-origin-resource-policy',
    'origin-agent-cluster',
    'content-encoding',
    'content-length',
    'transfer-encoding',
    'etag',
  ];
  strip.forEach(h => res.removeHeader(h));
}

function stripAdScripts(html) {
  return html.replace(/<script[^>]+src=["'][^"']+["'][^>]*>\s*<\/script>/gi, (match) => {
    return AD_HOST_PATTERN.test(match) ? '' : match;
  });
}

// FirePlayer opens popunders via window.open(videoSettings.popurl) and creates
// download/ad links with target="_blank". Playback must stay inside the iframe,
// so neutralise every attempt to spawn a new tab from the proxied player.
function buildNoPopupPatch() {
  return `<script>(function(){
  window.open = function(){ return null; };
  document.addEventListener('click', function(e) {
    var el = e.target;
    while (el && el !== document) {
      if (el.tagName === 'A' && /_blank/i.test(el.getAttribute('target') || '')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      el = el.parentNode;
    }
  }, true);
})();</script>`;
}

function buildRequestPatch(apiBase) {
  const proxyBase = `${apiBase}/proxy/embed?url=`;
  const hostPattern = ALLOWED_HOST_PATTERN.source;
  return `<script>(function(){
var PROXY=${JSON.stringify(proxyBase)};
var HOST_RE=new RegExp(${JSON.stringify(hostPattern)},"i");
function proxied(u){
  try {
    var x = new URL(u, document.baseURI);
    if (HOST_RE.test(x.hostname)) {
      return PROXY + encodeURIComponent(x.href);
    }
  } catch (e) {}
  return u;
}
var origOpen = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function(method, url) {
  var args = Array.prototype.slice.call(arguments);
  args[1] = proxied(url);
  return origOpen.apply(this, args);
};
if (window.fetch) {
  var origFetch = window.fetch;
  window.fetch = function(input, init) {
    if (typeof input === 'string') input = proxied(input);
    return origFetch(input, init);
  };
}
// Poster/thumbnail hosts send Cross-Origin-Resource-Policy headers, so route
// their images through the proxy as well.
function patchImg(img) {
  if (!img || !img.getAttribute) return;
  var s = img.getAttribute('src');
  if (s) { var p = proxied(s); if (p !== s) img.setAttribute('src', p); }
}
function patchImgOrPoster(el) {
  if (!el || !el.getAttribute) return;
  patchImg(el);
  if (el.tagName === 'VIDEO') {
    var s = el.getAttribute('poster');
    if (s) { var p = proxied(s); if (p !== s) el.setAttribute('poster', p); }
  }
}
function patchImgs(root) {
  if (!root) return;
  if (root.tagName === 'IMG' || root.tagName === 'VIDEO') patchImgOrPoster(root);
  if (root.querySelectorAll) {
    Array.prototype.forEach.call(root.querySelectorAll('img,video[poster]'), patchImgOrPoster);
  }
}
patchImgs(document);
if (window.MutationObserver) {
  new MutationObserver(function(records) {
    records.forEach(function(r) {
      if (r.type === 'attributes') patchImgOrPoster(r.target);
      if (r.addedNodes) Array.prototype.forEach.call(r.addedNodes, patchImgs);
    });
  }).observe(document, {subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'poster']});
}
})();</script>`;
}

function rewritePlaylist(text, finalUrl, req) {
  const apiBase = apiBaseFromRequest(req);
  const toProxy = (absoluteUrl) => `${apiBase}/proxy/embed?url=${encodeURIComponent(absoluteUrl)}`;
  return text.split('\n').map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;

    if (trimmed.startsWith('#')) {
      // Audio renditions keep relative URIs inside EXT-X-MEDIA attributes.
      return line.replace(/URI="([^"]+)"/g, (match, uri) => {
        try {
          return `URI="${toProxy(new URL(uri, finalUrl).href)}"`;
        } catch {
          return match;
        }
      });
    }

    try {
      return toProxy(new URL(trimmed, finalUrl).href);
    } catch {
      return line;
    }
  }).join('\n');
}

function rewriteHtml(html, finalUrl, req) {
  const apiBase = apiBaseFromRequest(req);
  const finalOrigin = new URL(finalUrl).origin;
  const proxyOriginBase = `${apiBase}/proxy/embed?url=${encodeURIComponent(finalOrigin)}`;

  let out = stripAdScripts(html);

  // Static link targets are rewritten before any player script can use them.
  out = out.replace(/\s+target=["']_blank["']/gi, '');

  // Point the player's internal asset base at the proxy so relative scripts load.
  out = out.replace(
    /(var\s+player_base_url\s*=\s*)["']https?:\/\/[^"']+["']/i,
    (_match, prefix) => `${prefix}"${proxyOriginBase}"`
  );

  const baseTag = `<base href="${escapeAttr(finalUrl)}">`;
  const injected = buildNoPopupPatch() + baseTag + buildRequestPatch(apiBase);

  if (/<head[^>]*>/i.test(out)) {
    out = out.replace(/<head([^>]*)>/i, (match, attrs) => `<head${attrs}>${injected}`);
  } else {
    out = injected + out;
  }

  return out;
}

class ProxyController {
  async embed(req, res, next) {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';

    if (!rawUrl || !isAllowedUrl(rawUrl)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid or disallowed proxy URL',
      });
    }

    try {
      const referer = refererFor(rawUrl);
      const isPost = req.method === 'POST';
      const data = isPost ? { ...(req.body || {}), r: referer } : undefined;
      const headers = {
        'User-Agent': UA,
        // Explicit text/html makes the HLS CDN reply "security error".
        Accept: '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: referer,
        // Some CDN hosts reject requests carrying an Origin header.
      };

      if (isPost) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
        // The upstream player only returns JSON when it sees jQuery's AJAX marker.
        headers['X-Requested-With'] = 'XMLHttpRequest';
      }

      const upstreamResult = await new Promise((resolve, reject) => {
        const options = {
          uri: rawUrl,
          method: isPost ? 'POST' : 'GET',
          headers,
          encoding: null,
          timeout: 30000,
          simple: false,
          followRedirect: true,
        };
        if (isPost) {
          const params = new URLSearchParams(data || {});
          options.body = params.toString();
        }
        cloudscraper(options, (error, response, body) => {
          if (error) return reject(error);
          resolve({ response, body: Buffer.isBuffer(body) ? body : Buffer.from(body || '') });
        });
      });

      const upstream = upstreamResult.response;
      const bodyBuffer = upstreamResult.body;
      const finalUrl = (upstream.request && upstream.request.uri && upstream.request.uri.href) || upstream.headers.location || rawUrl;

      if (!isAllowedUrl(finalUrl)) {
        return res.status(400).json({
          success: false,
          error: 'Redirected to a disallowed URL',
        });
      }

      // Normalize for downstream code that expects upstream.status and upstream.headers
      upstream.status = upstream.statusCode;
      upstream.data = bodyBuffer;

      stripFrameHeaders(res);
      res.status(upstream.status || 200);
      res.setHeader('Content-Type', String(upstream.headers['content-type'] || 'text/html; charset=utf-8'));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
res.setHeader('Access-Control-Allow-Origin', '*');

      const contentType = String(upstream.headers['content-type'] || '').toLowerCase();

      // Keep the raw bytes: video segments are often served as application/javascript.
      // Decoding them as UTF-8 would corrupt the media and break HLS fragments.
      const body = Buffer.isBuffer(upstream.data) ? upstream.data : Buffer.from(upstream.data || '');
      const prefix = body.subarray(0, 4096).toString('utf8');

      // The upstream getVideo endpoint returns JSON but labels it text/html.
      // Pass it through untouched so the player's isJSON() string check works.
      if (/^\s*[\[{]/.test(prefix)) {
        res.end(body);
        return;
      }

      // HLS playlists use relative URIs and are sometimes served as text/html.
      // Make every URI absolute so hls.js can request it through the proxy.
      if (/^\s*#EXTM3U/.test(prefix)) {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.end(rewritePlaylist(body.toString('utf8'), finalUrl, req));
        return;
      }

      if (contentType.includes('html') || /^\s*<!doctype html/i.test(prefix)) {
        res.end(rewriteHtml(body.toString('utf8'), finalUrl, req));
        return;
      }

      res.end(body);
    } catch (error) {
      const status = error.response?.status || 502;
      const message = error.response?.statusText || error.message || 'Failed to proxy embed';
      if (!res.headersSent) {
        res.status(status).json({
          success: false,
          error: `Embed proxy failed: ${message}`,
        });
      }
    }
  }
}

module.exports = { ProxyController };
