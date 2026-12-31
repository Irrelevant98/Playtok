import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type MediaPlatform =
  | 'youtube'
  | 'tiktok'
  | 'vimeo'
  | 'dailymotion'
  | 'external_link';

interface ParsedMediaTarget {
  platform: MediaPlatform;
  videoId: string;
  canonicalUrl: string;
  embedUrl: string;
  embeddable: boolean;
  embedNote: string;
  fallbackTitle: string;
  fallbackAuthor: string;
  fallbackThumbnail: string;
  aspectRatio: '16:9' | '9:16';
  oembedUrl: string;
}

const MAX_URL_LENGTH = 500;
const REQUEST_TIMEOUT_MS = 6500;

const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const ALLOWED_TIKTOK_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
]);

const ALLOWED_VIMEO_HOSTS = new Set([
  'vimeo.com',
  'www.vimeo.com',
  'player.vimeo.com',
]);

const ALLOWED_DAILYMOTION_HOSTS = new Set([
  'dailymotion.com',
  'www.dailymotion.com',
  'dai.ly',
]);

const ALLOWED_THUMB_SUFFIXES = [
  '.ytimg.com',
  '.youtube.com',
  '.ggpht.com',
  '.tiktokcdn.com',
  '.tiktokcdn-us.com',
  '.tiktokcdn-eu.com',
  '.ibyteimg.com',
  '.vimeocdn.com',
  '.dmcdn.net',
  '.dailymotion.com',
];

function isSafeThumbnailUrl(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 500) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return '';
    const host = parsed.hostname.toLowerCase();
    const ok = ALLOWED_THUMB_SUFFIXES.some((suffix) => host === suffix.slice(1) || host.endsWith(suffix));
    return ok ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function validateAndParseInputUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) {
    throw new Error('Please paste a valid media URL under 500 characters.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('That does not look like a valid web address. Include https:// at the start.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Only secure https:// media links are allowed.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Media links cannot include login credentials.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Non-standard URL ports are not allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
    host.includes(':')
  ) {
    throw new Error('Private or IP-based addresses are not supported.');
  }
  return parsed;
}

function parseYouTube(parsed: URL): ParsedMediaTarget {
  const host = parsed.hostname.toLowerCase();
  const pathParts = parsed.pathname.split('/').filter(Boolean);
  let videoId = '';
  let isShort = false;

  if (host === 'youtu.be') {
    videoId = pathParts[0] || '';
  } else if (pathParts[0] === 'shorts' && pathParts[1]) {
    videoId = pathParts[1];
    isShort = true;
  } else if (pathParts[0] === 'embed' && pathParts[1]) {
    videoId = pathParts[1];
  } else if (pathParts[0] === 'live' && pathParts[1]) {
    videoId = pathParts[1];
  } else if (pathParts[0] === 'watch') {
    videoId = parsed.searchParams.get('v') || '';
  }

  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return {
      platform: 'youtube',
      videoId: '',
      canonicalUrl: parsed.toString().split('#')[0].slice(0, MAX_URL_LENGTH),
      embedUrl: '',
      embeddable: false,
      embedNote:
        'Only individual YouTube video or Shorts links can be embedded inside PlayTok. Channel pages, playlists, and home feeds cannot be embedded safely and are kept paused.',
      fallbackTitle: 'YouTube Page (Not Embeddable)',
      fallbackAuthor: 'YouTube',
      fallbackThumbnail: '',
      aspectRatio: '16:9',
      oembedUrl: '',
    };
  }

  const canonicalUrl = isShort
    ? `https://www.youtube.com/shorts/${videoId}`
    : `https://www.youtube.com/watch?v=${videoId}`;

  return {
    platform: 'youtube',
    videoId,
    canonicalUrl,
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&iv_load_policy=3&playsinline=1&enablejsapi=1`,
    embeddable: true,
    embedNote:
      'Uses YouTube privacy-enhanced embed player. Some YouTube logo links cannot be completely removed inside the iframe, so top-level navigation and new tabs are blocked by the app sandbox.',
    fallbackTitle: isShort ? 'YouTube Short' : 'YouTube Video',
    fallbackAuthor: 'YouTube Creator',
    fallbackThumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    aspectRatio: isShort ? '9:16' : '16:9',
    oembedUrl: `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
  };
}

async function resolveTikTokShortRedirect(startUrl: URL): Promise<URL> {
  let current = startUrl;
  for (let hop = 0; hop < 3; hop += 1) {
    const host = current.hostname.toLowerCase();
    if (host !== 'vm.tiktok.com' && host !== 'vt.tiktok.com') {
      return current;
    }
    const resp = await fetch(current.toString(), {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        'User-Agent': 'KidsPlaygroundMediaResolver/1.0',
      },
    });
    const location = resp.headers.get('location');
    if (!location) break;
    const next = validateAndParseInputUrl(new URL(location, current.toString()).toString());
    if (!ALLOWED_TIKTOK_HOSTS.has(next.hostname.toLowerCase())) {
      throw new Error('TikTok short link redirected to an unsupported domain.');
    }
    current = next;
  }
  return current;
}

async function parseTikTok(parsed: URL): Promise<ParsedMediaTarget> {
  let resolved = parsed;
  const host = parsed.hostname.toLowerCase();
  if (host === 'vm.tiktok.com' || host === 'vt.tiktok.com') {
    try {
      resolved = await resolveTikTokShortRedirect(parsed);
    } catch {
      return {
        platform: 'tiktok',
        videoId: '',
        canonicalUrl: parsed.toString(),
        embedUrl: '',
        embeddable: false,
        embedNote:
          'Could not safely expand this TikTok short link to a video ID. Paste the full https://www.tiktok.com/@creator/video/... link instead.',
        fallbackTitle: 'TikTok Video',
        fallbackAuthor: 'TikTok Creator',
        fallbackThumbnail: '',
        aspectRatio: '9:16',
        oembedUrl: '',
      };
    }
  }

  const videoMatch = resolved.pathname.match(/\/video\/(\d{6,25})/) || resolved.pathname.match(/\/v\/(\d{6,25})/);
  const videoId = videoMatch ? videoMatch[1] : '';
  const canonicalUrl = resolved.toString().split('?')[0];

  if (!videoId) {
    return {
      platform: 'tiktok',
      videoId: '',
      canonicalUrl,
      embedUrl: '',
      embeddable: false,
      embedNote:
        'This TikTok link does not point to an embeddable video post (profiles and photo slideshows cannot be embedded safely inside the app).',
      fallbackTitle: 'TikTok Link (Not Embeddable)',
      fallbackAuthor: 'TikTok',
      fallbackThumbnail: '',
      aspectRatio: '9:16',
      oembedUrl: `https://www.tiktok.com/oembed?url=${encodeURIComponent(canonicalUrl)}`,
    };
  }

  return {
    platform: 'tiktok',
    videoId,
    canonicalUrl,
    embedUrl: `https://www.tiktok.com/embed/v2/${videoId}`,
    embeddable: true,
    embedNote:
      'Uses TikTok’s official embedded player. External pop-ups and page redirects are blocked by the app sandbox; platform branding inside TikTok’s frame cannot be hidden.',
    fallbackTitle: 'TikTok Video',
    fallbackAuthor: 'TikTok Creator',
    fallbackThumbnail: '',
    aspectRatio: '9:16',
    oembedUrl: `https://www.tiktok.com/oembed?url=${encodeURIComponent(canonicalUrl)}`,
  };
}

function parseVimeo(parsed: URL): ParsedMediaTarget {
  const match = parsed.pathname.match(/\/(?:video\/)?(\d{5,15})(?:\/|$)/);
  if (!match) {
    return {
      platform: 'vimeo',
      videoId: '',
      canonicalUrl: parsed.toString().split('#')[0].slice(0, MAX_URL_LENGTH),
      embedUrl: '',
      embeddable: false,
      embedNote:
        'Only individual Vimeo video links (for example https://vimeo.com/123456789) can be embedded inside PlayTok. Creator profiles and showcases cannot be embedded.',
      fallbackTitle: 'Vimeo Page (Not Embeddable)',
      fallbackAuthor: 'Vimeo',
      fallbackThumbnail: '',
      aspectRatio: '16:9',
      oembedUrl: '',
    };
  }
  const videoId = match[1];
  const canonicalUrl = `https://vimeo.com/${videoId}`;
  return {
    platform: 'vimeo',
    videoId,
    canonicalUrl,
    embedUrl: `https://player.vimeo.com/video/${videoId}?dnt=1&title=0&byline=0&portrait=0&api=1`,
    embeddable: true,
    embedNote:
      'Uses Vimeo’s Do-Not-Track embedded player with title and byline chrome hidden where permitted.',
    fallbackTitle: 'Vimeo Video',
    fallbackAuthor: 'Vimeo Creator',
    fallbackThumbnail: '',
    aspectRatio: '16:9',
    oembedUrl: `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(canonicalUrl)}`,
  };
}

function parseDailymotion(parsed: URL): ParsedMediaTarget {
  const host = parsed.hostname.toLowerCase();
  let match: RegExpMatchArray | null = null;
  if (host === 'dai.ly') {
    match = parsed.pathname.match(/^\/([a-zA-Z0-9]{5,12})/);
  } else {
    match = parsed.pathname.match(/\/video\/([a-zA-Z0-9]{5,12})/);
  }
  if (!match) {
    return {
      platform: 'dailymotion',
      videoId: '',
      canonicalUrl: parsed.toString().split('#')[0].slice(0, MAX_URL_LENGTH),
      embedUrl: '',
      embeddable: false,
      embedNote:
        'Only specific Dailymotion video URLs can be embedded inside PlayTok. Channels and playlists cannot be embedded safely.',
      fallbackTitle: 'Dailymotion Page (Not Embeddable)',
      fallbackAuthor: 'Dailymotion',
      fallbackThumbnail: '',
      aspectRatio: '16:9',
      oembedUrl: '',
    };
  }
  const videoId = match[1];
  const canonicalUrl = `https://www.dailymotion.com/video/${videoId}`;
  return {
    platform: 'dailymotion',
    videoId,
    canonicalUrl,
    embedUrl: `https://www.dailymotion.com/embed/video/${videoId}?queue-enable=false&sharing-enable=false`,
    embeddable: true,
    embedNote:
      'Uses Dailymotion’s official embedded player with sharing and suggested queue disabled.',
    fallbackTitle: 'Dailymotion Video',
    fallbackAuthor: 'Dailymotion Creator',
    fallbackThumbnail: '',
    aspectRatio: '16:9',
    oembedUrl: `https://www.dailymotion.com/services/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
  };
}

function buildUnsupportedExternalTarget(parsed: URL): ParsedMediaTarget {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  let embedNote =
    `Links from ${host} cannot be embedded safely inside PlayTok. PlayTok never redirects children to external sites or bypasses platform restrictions — try YouTube, TikTok, Vimeo, Dailymotion, or upload an MP4/WebM file instead.`;

  if (host === 'instagram.com' || host.endsWith('.instagram.com') || host === 'instagr.am') {
    embedNote =
      'Instagram Reels and posts restrict third-party sandboxed playback and require external social scripts. PlayTok keeps children inside the app rather than redirecting to Instagram. Use Direct Video Upload (MP4/WebM) for videos you own.';
  } else if (host === 'facebook.com' || host.endsWith('.facebook.com') || host === 'fb.watch') {
    embedNote =
      'Facebook videos cannot be embedded safely without external tracking or redirects back to Facebook. PlayTok keeps playback in-app and does not redirect children to external social media.';
  } else if (host === 'x.com' || host === 'twitter.com' || host.endsWith('.twitter.com')) {
    embedNote =
      'X / Twitter video links do not support sandboxed kid-safe in-app iframe playback without external redirects. PlayTok never redirects children off-platform.';
  } else if (host === 'twitch.tv' || host.endsWith('.twitch.tv')) {
    embedNote =
      'Twitch embeds require interactive live-chat/parent domain scripts and unmoderated streams. PlayTok keeps external social/live platforms blocked from child feeds.';
  } else if (host === 'reddit.com' || host.endsWith('.reddit.com') || host === 'redd.it') {
    embedNote =
      'Reddit media links cannot be cleanly sandboxed inside PlayTok without external redirects. Only approved in-app embeds (YouTube, TikTok, Vimeo, Dailymotion) or uploaded MP4/WebM files are playable for children.';
  }

  return {
    platform: 'external_link',
    videoId: '',
    canonicalUrl: parsed.toString().split('#')[0].slice(0, MAX_URL_LENGTH),
    embedUrl: '',
    embeddable: false,
    embedNote,
    fallbackTitle: `${host} Link (Cannot Embed)`,
    fallbackAuthor: host.slice(0, 80),
    fallbackThumbnail: '',
    aspectRatio: '16:9',
    oembedUrl: '',
  };
}

async function fetchOembedMetadata(oembedUrl: string): Promise<{
  ok: boolean;
  status: number;
  title?: string;
  authorName?: string;
  thumbnailUrl?: string;
}> {
  if (!oembedUrl) return {ok: false, status: 0};
  try {
    const resp = await fetch(oembedUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        'User-Agent': 'KidsPlaygroundMediaResolver/1.0',
      },
    });
    if (!resp.ok) {
      return {ok: false, status: resp.status};
    }
    const data = (await resp.json()) as Record<string, unknown>;
    return {
      ok: true,
      status: resp.status,
      title: typeof data.title === 'string' ? data.title.trim().slice(0, 140) : undefined,
      authorName: typeof data.author_name === 'string' ? data.author_name.trim().slice(0, 80) : undefined,
      thumbnailUrl: isSafeThumbnailUrl(data.thumbnail_url),
    };
  } catch {
    return {ok: false, status: 0};
  }
}

interface RateLimitBucket {
  timestamps: number[];
}

function createRateLimiter(windowMs: number, maxRequests: number) {
  const buckets = new Map<string, RateLimitBucket>();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    let bucket = buckets.get(ip);
    if (!bucket) {
      bucket = {timestamps: []};
      buckets.set(ip, bucket);
    }
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);
    if (bucket.timestamps.length >= maxRequests) {
      const oldest = bucket.timestamps[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests right now. Please wait a moment and try again.',
      });
      return;
    }
    bucket.timestamps.push(now);

    if (buckets.size > 2000) {
      for (const [key, b] of buckets.entries()) {
        if (b.timestamps.every((ts) => ts <= cutoff)) {
          buckets.delete(key);
        }
      }
    }
    next();
  };
}

function getExpectedHost(req: express.Request): string {
  const forwardedHost = req.headers['x-forwarded-host'];
  const raw =
    typeof forwardedHost === 'string' && forwardedHost.trim()
      ? forwardedHost.split(',')[0].trim()
      : req.headers.host || '';
  return raw.toLowerCase();
}

function verifySameOriginPost(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (req.method !== 'POST') {
    next();
    return;
  }
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;
  const expectedHost = getExpectedHost(req);

  if (originHeader && expectedHost) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      if (originHost !== expectedHost) {
        res.status(403).json({error: 'Cross-origin requests are not allowed.'});
        return;
      }
    } catch {
      res.status(403).json({error: 'Invalid request origin.'});
      return;
    }
  } else if (refererHeader && expectedHost) {
    try {
      const refererHost = new URL(refererHeader).host.toLowerCase();
      if (refererHost !== expectedHost) {
        res.status(403).json({error: 'Cross-origin requests are not allowed.'});
        return;
      }
    } catch {
      res.status(403).json({error: 'Invalid request referer.'});
      return;
    }
  }
  next();
}

function createApp() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({limit: '32kb'}));

  const cspDirectives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    isProd
      ? "script-src 'self' https://apis.google.com"
      : "script-src 'self' 'unsafe-inline' https://apis.google.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.ytimg.com https://*.youtube.com https://*.ggpht.com https://*.tiktokcdn.com https://*.tiktokcdn-us.com https://*.tiktokcdn-eu.com https://*.ibyteimg.com https://*.vimeocdn.com https://*.dmcdn.net https://*.dailymotion.com https://*.googleusercontent.com",
    "media-src 'self' blob: data:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.cloudfunctions.net https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebaseinstallations.googleapis.com wss://*.firebaseio.com",
    "frame-src 'self' https:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ].join('; ');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'geolocation=(), payment=(), usb=(), camera=(self), microphone=(self)',
    );
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.setHeader('Content-Security-Policy', cspDirectives);
    next();
  });

  const mediaResolveLimiter = createRateLimiter(60_000, 25);
  const moderationCheckLimiter = createRateLimiter(60_000, 90);

  app.use('/api', verifySameOriginPost);

  app.post('/api/media/resolve', mediaResolveLimiter, async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    let parsed: URL;
    try {
      parsed = validateAndParseInputUrl(rawUrl);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid media URL.',
      });
      return;
    }

    const host = parsed.hostname.toLowerCase();
    let target: ParsedMediaTarget;
    try {
      if (ALLOWED_YOUTUBE_HOSTS.has(host)) {
        target = parseYouTube(parsed);
      } else if (ALLOWED_TIKTOK_HOSTS.has(host)) {
        target = await parseTikTok(parsed);
      } else if (ALLOWED_VIMEO_HOSTS.has(host)) {
        target = parseVimeo(parsed);
      } else if (ALLOWED_DAILYMOTION_HOSTS.has(host)) {
        target = parseDailymotion(parsed);
      } else {
        target = buildUnsupportedExternalTarget(parsed);
      }
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unsupported media URL.',
      });
      return;
    }

    const oembed = await fetchOembedMetadata(target.oembedUrl);

    let embeddable = target.embeddable;
    let embedNote = target.embedNote;
    let embedUrl = target.embedUrl;

    // Respect explicit oEmbed unauthorized/forbidden responses (private or embedding disabled)
    if (embeddable && (oembed.status === 401 || oembed.status === 403)) {
      embeddable = false;
      embedUrl = '';
      embedNote =
        'This video owner has disabled embedding or marked the video private. Kids Playground will not pretend it can play inside the app.';
    } else if (embeddable && !oembed.ok) {
      embedNote = `${target.embedNote} Live title/author metadata could not be retrieved right now, so a clean default card was generated.`;
    }

    res.status(200).json({
      sourceUrl: target.canonicalUrl.slice(0, MAX_URL_LENGTH),
      platform: target.platform,
      platformVideoId: target.videoId,
      embedUrl,
      embeddable,
      embedNote: embedNote.slice(0, 320),
      title: (oembed.title || target.fallbackTitle).slice(0, 140),
      authorName: (oembed.authorName || target.fallbackAuthor).slice(0, 80),
      thumbnailUrl: oembed.thumbnailUrl || target.fallbackThumbnail,
      aspectRatio: target.aspectRatio,
      metadataFetched: oembed.ok,
    });
  });

  app.post('/api/moderation/check', moderationCheckLimiter, (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const rawPolicy = (req.body?.policy && typeof req.body.policy === 'object'
      ? req.body.policy
      : {}) as Record<string, unknown>;

    // Browser-supplied policy is untrusted. The client may tighten these
    // baseline safeguards, but it must never be able to disable them.
    const requestedMaxLength =
      typeof rawPolicy.maxCommentLength === 'number' && Number.isFinite(rawPolicy.maxCommentLength)
        ? Math.floor(rawPolicy.maxCommentLength)
        : 280;
    const maxCommentLength = Math.min(280, Math.max(40, requestedMaxLength));
    const blockInsults = true;
    const blockThreats = true;
    const blockPersonalInfo = true;
    const useCustomDictionary = rawPolicy.useCustomDictionary !== false;
    const autoAction = rawPolicy.autoAction === 'block' ? 'block' : 'hold';
    const customWords = Array.isArray(rawPolicy.customRestrictedWords)
      ? rawPolicy.customRestrictedWords
          .filter((w): w is string => typeof w === 'string')
          .map((w) => w.trim().toLowerCase())
          .filter((w) => w.length >= 2 && w.length <= 60)
          .slice(0, 200)
      : [];

    if (!rawText) {
      res.status(200).json({
        status: 'blocked',
        flags: ['empty'],
        reason: 'Comment cannot be empty.',
        childMessage: 'Write a friendly thought first before sending!',
        matchedTerms: [],
      });
      return;
    }

    if (rawText.length > maxCommentLength) {
      res.status(200).json({
        status: 'blocked',
        flags: ['length'],
        reason: `Exceeded maximum comment length (${maxCommentLength} characters).`,
        childMessage: `That note is a little too long. Try keeping it under ${maxCommentLength} characters!`,
        matchedTerms: [],
      });
      return;
    }

    const normalized = rawText
      .toLowerCase()
      .replace(/[@4]/g, 'a')
      .replace(/[3]/g, 'e')
      .replace(/[1!|]/g, 'i')
      .replace(/[0]/g, 'o')
      .replace(/[$5]/g, 's')
      .replace(/([a-z])\1{2,}/g, '$1$1')
      .replace(/\s+/g, ' ')
      .trim();

    const flags: string[] = [];
    const matchedTerms: string[] = [];

    if (blockPersonalInfo) {
      const piiRules: Array<{label: string; regex: RegExp}> = [
        {label: 'email address', regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/i},
        {
          label: 'phone number',
          regex: /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/,
        },
        {
          label: 'street address',
          regex:
            /\b\d{1,5}\s+[a-zA-Z0-9.\s]{2,24}\s+(street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|court|ct|way|place|pl)\b\.?/i,
        },
        {
          label: 'personal location or school detail',
          regex:
            /\b(my address is|i live at|my phone number is|call me at|my school is|my password is|my real name is|my last name is|meet me at)\b/i,
        },
        {label: 'private link', regex: /https?:\/\/|www\./i},
        {label: 'number sequence', regex: /\b\d{3}-\d{2}-\d{4}\b|\b\d{9,}\b/},
      ];
      for (const rule of piiRules) {
        if (rule.regex.test(rawText)) {
          flags.push('personal_info');
          matchedTerms.push(rule.label);
        }
      }
    }

    if (blockThreats) {
      const threatRules = [
        /\b(kill|hurt|stab|shoot|punch|hit|beat)\s+(you|him|her|them|everyone|u)\b/i,
        /\bi('?ll| will| am going to| gonna)\s+(hurt|find|beat|destroy|wreck|attack)\b/i,
        /\b(find|come to)\s+(your|ur)\s+(house|home|school|address)\b/i,
        /\b(die|kys|go die)\b/i,
      ];
      for (const rx of threatRules) {
        const match = rawText.match(rx) || normalized.match(rx);
        if (match) {
          flags.push('threat');
          matchedTerms.push(match[0]);
        }
      }
    }

    if (blockInsults) {
      const insultRules = [
        /\byou('?re| are)\s+(so\s+)?(stupid|dumb|ugly|worthless|pathetic|an idiot|a loser|a freak|a jerk)\b/i,
        /\b(shut up|stfu|hate you|nobody likes you|drop dead)\b/i,
        /\b(stupid|idiot|moron|loser|jerk|bully|weirdo|creep)\b/i,
      ];
      for (const rx of insultRules) {
        const match = rawText.match(rx) || normalized.match(rx);
        if (match) {
          flags.push('insult_harassment');
          matchedTerms.push(match[0]);
        }
      }
    }

    if (useCustomDictionary && customWords.length > 0) {
      for (const word of customWords) {
        const normWord = word
          .replace(/[@4]/g, 'a')
          .replace(/[3]/g, 'e')
          .replace(/[1!|]/g, 'i')
          .replace(/[0]/g, 'o')
          .replace(/[$5]/g, 's')
          .replace(/([a-z])\1{2,}/g, '$1$1');
        const escaped = normWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const rx = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
        if (rx.test(normalized) || rx.test(rawText.toLowerCase())) {
          flags.push('restricted_term');
          matchedTerms.push(word);
        }
      }
    }

    const uniqueFlags = Array.from(new Set(flags));
    const uniqueTerms = Array.from(new Set(matchedTerms)).slice(0, 8);

    if (uniqueFlags.length === 0) {
      res.status(200).json({
        status: 'published',
        flags: [],
        reason: 'Passed automatic safety checks.',
        childMessage: '',
        matchedTerms: [],
      });
      return;
    }

    const isSerious = uniqueFlags.includes('personal_info') || uniqueFlags.includes('threat');
    const status = autoAction === 'block' || isSerious ? 'blocked' : 'held';
    let childMessage =
      'Your grown-up is taking a quick look at this message before it appears for friends.';
    let reason = `Flagged by moderation (${uniqueFlags.join(', ')}).`;

    if (uniqueFlags.includes('personal_info')) {
      childMessage =
        'Whoa, good catch! It looks like your message shares private details like an email, phone number, address, school, or link. Keep those private to stay safe!';
      reason = 'Blocked possible personal information (PII) or external link.';
    } else if (uniqueFlags.includes('threat')) {
      childMessage =
        'Kids Playground is a safe space for everyone. That message sounded scary or hurtful, so it was not posted. Your grown-up was notified.';
      reason = 'Detected threatening or violent language.';
    } else if (uniqueFlags.includes('insult_harassment') || uniqueFlags.includes('restricted_term')) {
      childMessage =
        status === 'blocked'
          ? 'Let’s keep comments kind! Some words in your message aren’t allowed here, so it wasn’t posted. Try saying it in a friendlier way!'
          : 'Hmm, one of the words in your note might be unkind or on your family’s pause list. We saved it for your grown-up to review first!';
      reason =
        status === 'blocked'
          ? 'Blocked insult, harassment, or restricted phrase.'
          : 'Held for adult review due to restricted wording.';
    }

    res.status(200).json({
      status,
      flags: uniqueFlags,
      reason,
      childMessage,
      matchedTerms: uniqueTerms,
    });
  });

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ok: true});
  });

  return app;
}

async function start() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    // HMR is disabled in this proxy environment; intercept /@vite/client so CSS
    // style injection and module helpers work cleanly without opening a failing WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheets = new Map();
export function updateStyle(id, content) {
  let style = sheets.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheets.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheets.get(id);
  if (style) {
    document.head.removeChild(style);
    sheets.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false, ws: false},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({error: 'Not found'});
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Kids Playground server running on http://0.0.0.0:${port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
