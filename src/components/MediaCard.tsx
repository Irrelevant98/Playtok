import React, {useState} from 'react';
import {Heart, Pin, Play, Share2} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {MEDIA_PLATFORM_LABELS, type CuratedMediaItem} from '../types';
import {formatRelativeTime} from './MediaArtwork';

interface MediaCardProps {
  item: CuratedMediaItem;
  onPlay: (item: CuratedMediaItem) => void;
  onToggleFavorite: (mediaId: string) => void;
  onShare?: (item: CuratedMediaItem) => void;
  compact?: boolean;
}

const PLATFORM_FALLBACK_STYLE: Record<CuratedMediaItem['platform'], string> = {
  youtube: 'from-rose-600 to-orange-500',
  tiktok: 'from-slate-900 via-teal-800 to-cyan-700',
  vimeo: 'from-sky-700 to-indigo-700',
  dailymotion: 'from-blue-700 to-slate-800',
  local_upload: 'from-teal-700 to-slate-900',
  external_link: 'from-slate-700 to-slate-900',
};

export const MediaCard: React.FC<MediaCardProps> = ({
  item,
  onPlay,
  onToggleFavorite,
  onShare,
  compact = false,
}) => {
  const {mediaBlobUrls} = useApp();
  const [imgFailed, setImgFailed] = useState(false);
  const thumbUrl = mediaBlobUrls[item.mediaId]?.posterUrl || item.thumbnailUrl;
  const showImage = Boolean(thumbUrl) && !imgFailed;
  const platformName = MEDIA_PLATFORM_LABELS[item.platform];
  const isDirectUpload = item.sourceType === 'direct_upload';

  return (
    <article className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden flex flex-col hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
      <div className="relative aspect-[16/10] w-full bg-slate-900 overflow-hidden">
        <button
          type="button"
          onClick={() => onPlay(item)}
          className="absolute inset-0 w-full h-full text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-coral"
          aria-label={`Play ${item.title}`}
        >
          {showImage ? (
            <img
              src={thumbUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImgFailed(true)}
              className={`h-full w-full ${
                item.aspectRatio === '9:16' ? 'object-contain bg-slate-950' : 'object-cover'
              } group-hover:scale-[1.03] transition-transform duration-300`}
            />
          ) : (
            <div
              className={`h-full w-full bg-gradient-to-br ${PLATFORM_FALLBACK_STYLE[item.platform]} flex flex-col items-center justify-center p-4 text-center text-white`}
            >
              <Play className="h-8 w-8 opacity-90" />
              <span className="mt-2 text-xs font-medium opacity-90">{platformName}</span>
            </div>
          )}

          {/* Subtle gradient scrim for clean play affordance */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/15" />

          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-12 w-12 rounded-full bg-white/95 text-slate-900 shadow-md flex items-center justify-center group-hover:scale-110 transition-transform">
              <Play className="h-5 w-5 ml-0.5" fill="currentColor" />
            </div>
          </div>

          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-medium text-white/95">
            <span>
              {platformName}
              {item.aspectRatio === '9:16' ? ' · Vertical' : ''}
            </span>
            {item.pinned && (
              <span className="inline-flex items-center gap-1">
                <Pin className="h-3 w-3" />
                Pinned
              </span>
            )}
          </div>
        </button>
      </div>

      <div className={`${compact ? 'p-3.5' : 'p-4'} flex-1 flex flex-col justify-between gap-2.5`}>
        <div>
          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400 truncate">
            {item.category} · {item.authorName}
          </p>
          <button
            type="button"
            onClick={() => onPlay(item)}
            className="mt-1 text-left w-full cursor-pointer"
          >
            <h3
              className={`${
                compact ? 'text-sm' : 'text-base'
              } font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2 group-hover:text-coral transition-colors`}
            >
              {item.title}
            </h3>
          </button>
          {item.description && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
              {item.description}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Added {formatRelativeTime(item.createdAtMs)}
          </span>
          <div className="flex items-center gap-1">
            {onShare && !isDirectUpload && (
              <button
                type="button"
                onClick={() => onShare(item)}
                aria-label={`Share ${item.title} with friends`}
                className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onToggleFavorite(item.mediaId)}
              aria-label={item.favorite ? `Remove ${item.title} from favorites` : `Favorite ${item.title}`}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                item.favorite
                  ? 'text-coral bg-coral/10'
                  : 'text-slate-500 dark:text-slate-400 hover:text-coral hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Heart className="h-3.5 w-3.5" fill={item.favorite ? 'currentColor' : 'none'} />
              <span>{item.favorite ? 'Saved' : 'Save'}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
