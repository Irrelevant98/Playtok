import React, {useState} from 'react';
import {BookOpen, Film, Headphones, Palette} from 'lucide-react';
import type {MediaType} from '../types';

const THEME_PALETTES: Record<string, {bg: string; fg: string; shapeA: string; shapeB: string}> = {
  teal: {bg: '#E6F4F1', fg: '#0F766E', shapeA: '#0D9488', shapeB: '#38BDF8'},
  coral: {bg: '#FDECE8', fg: '#C9462B', shapeA: '#E85D3F', shapeB: '#F59E0B'},
  cobalt: {bg: '#EBF2FE', fg: '#1D4ED8', shapeA: '#2563EB', shapeB: '#38BDF8'},
  amber: {bg: '#FEF3E2', fg: '#B45309', shapeA: '#D97706', shapeB: '#E85D3F'},
  slate: {bg: '#EEF1F5', fg: '#334155', shapeA: '#182334', shapeB: '#0D9488'},
};

export const MediaArtwork: React.FC<{
  imageUrl?: string;
  alt: string;
  accentTheme?: string;
  mediaType?: MediaType;
  className?: string;
  aspectClass?: string;
}> = ({imageUrl, alt, accentTheme = 'teal', mediaType, className = '', aspectClass = 'aspect-[4/3]'}) => {
  const [failed, setFailed] = useState(false);
  const palette = THEME_PALETTES[accentTheme] || THEME_PALETTES.teal;

  if (imageUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 dark:bg-slate-800 ${aspectClass} ${className}`}>
        <img
          src={imageUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  const Icon =
    mediaType === 'audio'
      ? Headphones
      : mediaType === 'video'
        ? Film
        : mediaType === 'drawing'
          ? Palette
          : BookOpen;

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center ${aspectClass} ${className}`}
      style={{backgroundColor: palette.bg}}
    >
      <svg
        viewBox="0 0 320 240"
        className="absolute inset-0 h-full w-full opacity-25"
        aria-hidden="true"
      >
        <circle cx="52" cy="48" r="56" fill={palette.shapeA} />
        <rect x="200" y="130" width="110" height="110" rx="28" fill={palette.shapeB} />
        <path d="M0 190 Q90 120 180 185 T320 165 L320 240 L0 240 Z" fill={palette.shapeA} />
      </svg>
      <div className="relative flex flex-col items-center gap-2 px-4 text-center">
        <div
          className="h-12 w-12 rounded-2xl flex items-center justify-center bg-white/90 shadow-sm"
          style={{color: palette.fg}}
        >
          <Icon className="h-6 w-6" />
        </div>
        <span className="text-xs font-medium line-clamp-1 max-w-[200px]" style={{color: palette.fg}}>
          {alt}
        </span>
      </div>
    </div>
  );
};

export function formatRemainingTime(expiresAtMs: number, isKeepsake: boolean): string {
  if (isKeepsake) return 'Saved keepsake';
  const diffMs = expiresAtMs - Date.now();
  if (diffMs <= 0) return 'Expired';
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days >= 1) return `Expires in ${days}d ${hours}h`;
  const mins = Math.max(1, Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60)));
  if (totalHours >= 1) return `Expires in ${totalHours}h ${mins}m`;
  return `Expires in ${mins}m`;
}

export function formatRelativeTime(ms: number): string {
  const diff = Date.now() - ms;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
