import type {MediaPlatform} from '../types';

export interface ResolvedMediaResult {
  sourceUrl: string;
  platform: MediaPlatform;
  platformVideoId: string;
  embedUrl: string;
  embeddable: boolean;
  embedNote: string;
  title: string;
  authorName: string;
  thumbnailUrl: string;
  aspectRatio: '16:9' | '9:16';
  metadataFetched: boolean;
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const TIKTOK_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
]);

const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);
const DAILYMOTION_HOSTS = new Set(['dailymotion.com', 'www.dailymotion.com', 'dai.ly']);

const ALLOWED_EMBED_PREFIXES = [
  'https://www.youtube-nocookie.com/embed/',
  'https://www.tiktok.com/embed/v2/',
  'https://player.vimeo.com/video/',
  'https://www.dailymotion.com/embed/video/',
];

export const SUPPORTED_MEDIA_PLATFORMS_LABEL = 'YouTube, TikTok, Vimeo, and Dailymotion';

/**
 * Verifies that an embed iframe URL belongs strictly to an official allowlisted platform embed origin.
 * Never allows arbitrary URLs or redirects into the in-app child media player.
 */
export function isTrustedEmbedUrl(embedUrl: string): boolean {
  if (!embedUrl || typeof embedUrl !== 'string') return false;
  return ALLOWED_EMBED_PREFIXES.some((prefix) => embedUrl.startsWith(prefix));
}

/**
 * Enhances an allowlisted embed URL with safe player API & optional autoplay parameters
 * so the vertical feed can detect when a video finishes and smoothly advance to the next.
 */
export function buildPlayableEmbedUrl(
  embedUrl: string,
  platform: MediaPlatform,
  opts?: {autoplay?: boolean; enableApi?: boolean},
): string {
  if (!isTrustedEmbedUrl(embedUrl)) return '';
  try {
    const url = new URL(embedUrl);
    const enableApi = opts?.enableApi !== false;
    const autoplay = Boolean(opts?.autoplay);

    if (platform === 'youtube') {
      if (enableApi) {
        url.searchParams.set('enablejsapi', '1');
        if (typeof window !== 'undefined' && window.location?.origin) {
          url.searchParams.set('origin', window.location.origin);
        }
      }
      if (autoplay) url.searchParams.set('autoplay', '1');
      return url.toString();
    }

    if (platform === 'vimeo') {
      if (enableApi) url.searchParams.set('api', '1');
      if (autoplay) url.searchParams.set('autoplay', '1');
      return url.toString();
    }

    if (platform === 'dailymotion') {
      if (enableApi) url.searchParams.set('api', 'postMessage');
      if (autoplay) url.searchParams.set('autoplay', '1');
      return url.toString();
    }

    return embedUrl;
  } catch {
    return embedUrl;
  }
}

/**
 * Client-side quick platform detection for instant feedback as the adult pastes a link.
 */
export function detectMediaPlatform(rawUrl: string): MediaPlatform | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (YOUTUBE_HOSTS.has(host)) return 'youtube';
    if (TIKTOK_HOSTS.has(host)) return 'tiktok';
    if (VIMEO_HOSTS.has(host)) return 'vimeo';
    if (DAILYMOTION_HOSTS.has(host)) return 'dailymotion';
    return 'external_link';
  } catch {
    return null;
  }
}

function buildUnsupportedExternalOfflineResult(parsed: URL): ResolvedMediaResult {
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
    sourceUrl: parsed.toString().split('#')[0].slice(0, 500),
    platform: 'external_link',
    platformVideoId: '',
    embedUrl: '',
    embeddable: false,
    embedNote,
    title: `${host} Link (Cannot Embed)`,
    authorName: host.slice(0, 80),
    thumbnailUrl: '',
    aspectRatio: '16:9',
    metadataFetched: false,
  };
}

/**
 * Basic offline-only URL parser fallback when the resolver endpoint cannot be reached.
 * Never fabricates video titles or claims private/blocked links are guaranteed embeddable.
 */
function parseMediaUrlOfflineFallback(rawUrl: string): ResolvedMediaResult {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Please paste a valid https:// media link.');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new Error('Only secure https:// links without credentials are allowed.');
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

  if (YOUTUBE_HOSTS.has(host)) {
    const parts = parsed.pathname.split('/').filter(Boolean);
    let videoId = '';
    let isShort = false;
    if (host === 'youtu.be') videoId = parts[0] || '';
    else if (parts[0] === 'shorts' && parts[1]) {
      videoId = parts[1];
      isShort = true;
    } else if ((parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
      videoId = parts[1];
    } else if (parts[0] === 'watch') {
      videoId = parsed.searchParams.get('v') || '';
    }
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return {
        sourceUrl: parsed.toString().split('#')[0].slice(0, 500),
        platform: 'youtube',
        platformVideoId: '',
        embedUrl: '',
        embeddable: false,
        embedNote:
          'Only individual YouTube video or Shorts links can be embedded inside PlayTok. Channel pages, playlists, and home feeds cannot be embedded safely and are kept paused.',
        title: 'YouTube Page (Not Embeddable)',
        authorName: 'YouTube',
        thumbnailUrl: '',
        aspectRatio: '16:9',
        metadataFetched: false,
      };
    }
    return {
      sourceUrl: isShort
        ? `https://www.youtube.com/shorts/${videoId}`
        : `https://www.youtube.com/watch?v=${videoId}`,
      platform: 'youtube',
      platformVideoId: videoId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&iv_load_policy=3&playsinline=1&enablejsapi=1`,
      embeddable: true,
      embedNote:
        'Added while offline. Playback uses YouTube privacy-enhanced embed when online; live metadata was not fetched.',
      title: isShort ? 'YouTube Short' : 'YouTube Video',
      authorName: 'YouTube Creator',
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      aspectRatio: isShort ? '9:16' : '16:9',
      metadataFetched: false,
    };
  }

  if (TIKTOK_HOSTS.has(host)) {
    const match =
      parsed.pathname.match(/\/video\/(\d{6,25})/) || parsed.pathname.match(/\/v\/(\d{6,25})/);
    const videoId = match ? match[1] : '';
    if (!videoId) {
      return {
        sourceUrl: trimmed.split('?')[0].slice(0, 500),
        platform: 'tiktok',
        platformVideoId: '',
        embedUrl: '',
        embeddable: false,
        embedNote:
          'Offline mode cannot expand short TikTok links or verify non-video posts. Paste the full https://www.tiktok.com/@user/video/... URL when online.',
        title: 'TikTok Link (Not Embeddable)',
        authorName: 'TikTok',
        thumbnailUrl: '',
        aspectRatio: '9:16',
        metadataFetched: false,
      };
    }
    return {
      sourceUrl: trimmed.split('?')[0].slice(0, 500),
      platform: 'tiktok',
      platformVideoId: videoId,
      embedUrl: `https://www.tiktok.com/embed/v2/${videoId}`,
      embeddable: true,
      embedNote:
        'Added while offline. Uses TikTok’s official embed player when online; external navigation is blocked by sandbox.',
      title: 'TikTok Video',
      authorName: 'TikTok Creator',
      thumbnailUrl: '',
      aspectRatio: '9:16',
      metadataFetched: false,
    };
  }

  if (VIMEO_HOSTS.has(host)) {
    const match = parsed.pathname.match(/\/(?:video\/)?(\d{5,15})(?:\/|$)/);
    if (!match) {
      return {
        sourceUrl: parsed.toString().split('#')[0].slice(0, 500),
        platform: 'vimeo',
        platformVideoId: '',
        embedUrl: '',
        embeddable: false,
        embedNote:
          'Only individual Vimeo video links (for example https://vimeo.com/123456789) can be embedded inside PlayTok. Creator profiles and showcases cannot be embedded.',
        title: 'Vimeo Page (Not Embeddable)',
        authorName: 'Vimeo',
        thumbnailUrl: '',
        aspectRatio: '16:9',
        metadataFetched: false,
      };
    }
    const videoId = match[1];
    return {
      sourceUrl: `https://vimeo.com/${videoId}`,
      platform: 'vimeo',
      platformVideoId: videoId,
      embedUrl: `https://player.vimeo.com/video/${videoId}?dnt=1&title=0&byline=0&portrait=0&api=1`,
      embeddable: true,
      embedNote: 'Added while offline. Uses Vimeo DNT embed player when online.',
      title: 'Vimeo Video',
      authorName: 'Vimeo Creator',
      thumbnailUrl: '',
      aspectRatio: '16:9',
      metadataFetched: false,
    };
  }

  if (DAILYMOTION_HOSTS.has(host)) {
    const match =
      host === 'dai.ly'
        ? parsed.pathname.match(/^\/([a-zA-Z0-9]{5,12})/)
        : parsed.pathname.match(/\/video\/([a-zA-Z0-9]{5,12})/);
    if (!match) {
      return {
        sourceUrl: parsed.toString().split('#')[0].slice(0, 500),
        platform: 'dailymotion',
        platformVideoId: '',
        embedUrl: '',
        embeddable: false,
        embedNote:
          'Only specific Dailymotion video URLs can be embedded inside PlayTok. Channels and playlists cannot be embedded safely.',
        title: 'Dailymotion Page (Not Embeddable)',
        authorName: 'Dailymotion',
        thumbnailUrl: '',
        aspectRatio: '16:9',
        metadataFetched: false,
      };
    }
    const videoId = match[1];
    return {
      sourceUrl: `https://www.dailymotion.com/video/${videoId}`,
      platform: 'dailymotion',
      platformVideoId: videoId,
      embedUrl: `https://www.dailymotion.com/embed/video/${videoId}?queue-enable=false&sharing-enable=false`,
      embeddable: true,
      embedNote: 'Added while offline. Uses Dailymotion official embed player when online.',
      title: 'Dailymotion Video',
      authorName: 'Dailymotion Creator',
      thumbnailUrl: '',
      aspectRatio: '16:9',
      metadataFetched: false,
    };
  }

  return buildUnsupportedExternalOfflineResult(parsed);
}

/**
 * Resolves a pasted media URL via the server-side allowlisted oEmbed proxy route (/api/media/resolve).
 */
export async function resolveMediaUrl(rawUrl: string): Promise<ResolvedMediaResult> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Paste a secure https:// link from YouTube, TikTok, Vimeo, or Dailymotion.');
  }

  try {
    const resp = await fetch('/api/media/resolve', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({url: trimmed}),
    });

    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return parseMediaUrlOfflineFallback(trimmed);
    }

    const payload = (await resp.json()) as ResolvedMediaResult & {error?: string};
    if (!resp.ok) {
      throw new Error(payload.error || 'Could not validate this media link.');
    }

    // Double-check embed origin client-side as defense in depth
    if (payload.embeddable && !isTrustedEmbedUrl(payload.embedUrl)) {
      return {
        ...payload,
        embedUrl: '',
        embeddable: false,
        embedNote: 'The returned embed URL did not match an approved platform origin.',
      };
    }

    return payload;
  } catch (err) {
    // Only fall back on genuine network failure (TypeError: Failed to fetch)
    if (err instanceof TypeError) {
      return parseMediaUrlOfflineFallback(trimmed);
    }
    throw err;
  }
}

// ---- Direct Video Upload Helpers (MP4 & WebM) ----
export const MAX_DIRECT_VIDEO_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB per video
export const SUPPORTED_DIRECT_VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/webm']);

export function cleanVideoFileNameTitle(fileName: string): string {
  const base = fileName.replace(/\.(mp4|webm)$/i, '').replace(/[_-]+/g, ' ').trim();
  if (!base) return 'Uploaded Video';
  return base.slice(0, 140);
}

export function normalizeDirectVideoMimeType(file: File): 'video/mp4' | 'video/webm' | null {
  const rawType = (file.type || '').toLowerCase().split(';')[0].trim();
  if (rawType === 'video/mp4') return 'video/mp4';
  if (rawType === 'video/webm') return 'video/webm';
  const lowerName = (file.name || '').toLowerCase();
  if (!rawType && lowerName.endsWith('.mp4')) return 'video/mp4';
  if (!rawType && lowerName.endsWith('.webm')) return 'video/webm';
  return null;
}

export function validateDirectVideoFile(file: File): 'video/mp4' | 'video/webm' {
  if (!file || typeof file.size !== 'number') {
    throw new Error('Please choose a valid MP4 or WebM video file.');
  }
  if (file.size <= 0) {
    throw new Error('That video file appears to be empty (0 bytes).');
  }
  if (file.size > MAX_DIRECT_VIDEO_SIZE_BYTES) {
    const mb = Math.round((file.size / (1024 * 1024)) * 10) / 10;
    throw new Error(
      `This video is ${mb} MB, which exceeds the 100 MB local storage limit per video.`,
    );
  }
  const mime = normalizeDirectVideoMimeType(file);
  if (!mime) {
    throw new Error(
      'Unsupported file format. PlayTok supports MP4 (.mp4) and WebM (.webm) video uploads.',
    );
  }
  return mime;
}

export interface ExtractedVideoFileMetadata {
  mimeType: 'video/mp4' | 'video/webm';
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
  posterDataUrl: string;
  cleanTitle: string;
}

export async function extractVideoFileMetadata(
  file: File,
  onProgress?: (percent: number, stage: string) => void,
): Promise<ExtractedVideoFileMetadata> {
  const mimeType = validateDirectVideoFile(file);
  onProgress?.(18, 'Checking video format and playability...');

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;

  try {
    const metadata = await new Promise<{
      width: number;
      height: number;
      durationSec: number;
    }>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        reject(
          new Error(
            'Could not read video metadata in time. Make sure the file is a valid MP4 or WebM video.',
          ),
        );
      }, 12000);

      video.onloadedmetadata = () => {
        window.clearTimeout(timeoutId);
        const width = Number(video.videoWidth || 0);
        const height = Number(video.videoHeight || 0);
        const durationSec = Number.isFinite(video.duration) ? Math.max(0, Math.round(video.duration)) : 0;
        if (width <= 0 || height <= 0) {
          reject(
            new Error(
              'This file has no playable video track (it may be audio-only or an unsupported codec).',
            ),
          );
          return;
        }
        resolve({width, height, durationSec});
      };

      video.onerror = () => {
        window.clearTimeout(timeoutId);
        reject(
          new Error(
            'Your browser could not decode this MP4/WebM file. Try exporting as standard H.264 MP4 or VP9 WebM.',
          ),
        );
      };

      video.src = objectUrl;
      video.load();
    });

    onProgress?.(48, 'Generating thumbnail preview...');

    let posterDataUrl = '';
    try {
      await new Promise<void>((resolveSeek) => {
        const seekTimeout = window.setTimeout(() => resolveSeek(), 3000);
        video.onseeked = () => {
          window.clearTimeout(seekTimeout);
          resolveSeek();
        };
        const targetSec =
          metadata.durationSec > 1.2
            ? Math.min(1, metadata.durationSec * 0.15)
            : metadata.durationSec > 0.2
              ? 0.1
              : 0;
        try {
          video.currentTime = targetSec;
        } catch {
          window.clearTimeout(seekTimeout);
          resolveSeek();
        }
      });

      const maxDim = 480;
      const scale = Math.min(1, maxDim / Math.max(metadata.width, metadata.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(metadata.width * scale));
      canvas.height = Math.max(1, Math.round(metadata.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        posterDataUrl = canvas.toDataURL('image/jpeg', 0.78);
      }
    } catch {
      posterDataUrl = '';
    }

    onProgress?.(72, 'Saving video to device storage...');

    const aspectRatio: '16:9' | '9:16' = metadata.height > metadata.width ? '9:16' : '16:9';
    return {
      mimeType,
      aspectRatio,
      durationSec: metadata.durationSec,
      posterDataUrl,
      cleanTitle: cleanVideoFileNameTitle(file.name),
    };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

