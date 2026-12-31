import React, {useEffect, useMemo, useState} from 'react';
import {Clock, Mic, Palette, Type, Video, X} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {formatRemainingTime} from './MediaArtwork';
import {HighlightedReadText, ReadAloudButton} from './ReadAloudButton';
import type {FriendStory} from '../types';

export const StoryContentPreview: React.FC<{
  story: FriendStory;
  localBlobUrl?: string | null;
  compact?: boolean;
  activeWordIndex?: number;
}> = ({story, localBlobUrl, compact = false, activeWordIndex = -1}) => {
  const mediaSrc = localBlobUrl || story.mediaDataUrl || '';

  if (story.format === 'text') {
    return (
      <div
        className={`w-full rounded-2xl flex flex-col items-center justify-center text-center p-6 sm:p-8 select-none ${
          compact ? 'min-h-[200px]' : 'min-h-[340px]'
        }`}
        style={{
          backgroundColor: story.bgColor || '#182334',
          color: story.textColor || '#FFFFFF',
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <p className={`${compact ? 'text-lg' : 'text-2xl sm:text-3xl'} font-display font-semibold leading-snug break-words whitespace-pre-wrap max-w-md`}>
          <HighlightedReadText
            text={story.textContent || story.title}
            activeWordIndex={activeWordIndex}
          />
        </p>
      </div>
    );
  }

  if (story.format === 'drawing') {
    return (
      <div
        className={`w-full rounded-2xl bg-white overflow-hidden border border-slate-200 dark:border-slate-700 flex items-center justify-center ${
          compact ? 'max-h-[260px]' : 'max-h-[60dvh]'
        }`}
        onContextMenu={(e) => e.preventDefault()}
      >
        {mediaSrc ? (
          <img
            src={mediaSrc}
            alt={story.title}
            draggable={false}
            className="w-full h-full object-contain select-none"
          />
        ) : (
          <div className="py-12 px-6 text-center text-slate-500">
            <Palette className="h-8 w-8 mx-auto mb-2 text-slate-400" />
            <p className="text-xs">Sketch preview is stored on the creator’s device.</p>
          </div>
        )}
      </div>
    );
  }

  if (story.format === 'video') {
    return (
      <div
        className={`w-full rounded-2xl bg-slate-950 overflow-hidden flex items-center justify-center ${
          compact ? 'aspect-video' : 'aspect-video max-h-[60dvh]'
        }`}
        onContextMenu={(e) => e.preventDefault()}
      >
        {mediaSrc ? (
          <video
            src={mediaSrc}
            controls
            playsInline
            controlsList="nodownload noplaybackrate"
            disablePictureInPicture
            onContextMenu={(e) => e.preventDefault()}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="py-10 px-6 text-center text-slate-300 space-y-1.5">
            <Video className="h-8 w-8 mx-auto text-slate-400" />
            <p className="text-xs font-medium text-white">Video clip is stored locally on the creator’s device</p>
            <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
              Clips larger than ~300 KB cannot sync directly through Firestore without cloud object storage.
            </p>
          </div>
        )}
      </div>
    );
  }

  // Audio format
  return (
    <div
      className="w-full rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 sm:p-8 flex flex-col items-center justify-center gap-4 text-center"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="h-16 w-16 rounded-full bg-cobalt/15 text-cobalt dark:text-sky-400 flex items-center justify-center">
        <Mic className="h-8 w-8" />
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{story.title}</p>
        {story.durationSec > 0 && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {story.durationSec}s voice clip
          </p>
        )}
      </div>
      {mediaSrc ? (
        <audio
          src={mediaSrc}
          controls
          controlsList="nodownload"
          onContextMenu={(e) => e.preventDefault()}
          className="w-full max-w-sm"
        />
      ) : (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs">
          Audio clip is stored locally on the creator’s device (clips larger than ~300 KB require cloud object storage to stream across separate devices).
        </p>
      )}
    </div>
  );
};

export const StoryViewerModal: React.FC = () => {
  const {activeViewerStory, setActiveViewerStory, creations} = useApp();
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [spokenWordIdx, setSpokenWordIdx] = useState<number>(-1);

  const story = activeViewerStory?.story || null;
  const isAdultPreview = Boolean(activeViewerStory?.isAdultPreview);

  const linkedCreation = useMemo(() => {
    if (!story?.localMediaCreationId) return null;
    return creations.find((c) => c.id === story.localMediaCreationId) || null;
  }, [story?.localMediaCreationId, creations]);

  useEffect(() => {
    if (!linkedCreation?.blob) {
      setBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(linkedCreation.blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [linkedCreation?.blob]);

  useEffect(() => {
    setSpokenWordIdx(-1);
    if (!story) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveViewerStory(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [story, setActiveViewerStory]);

  if (!story) return null;

  const FormatIcon =
    story.format === 'text'
      ? Type
      : story.format === 'drawing'
        ? Palette
        : story.format === 'video'
          ? Video
          : Mic;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Story: ${story.title}`}
      onClick={() => setActiveViewerStory(null)}
    >
      <div
        className="w-full max-w-xl rounded-3xl bg-white dark:bg-surface-dark border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="h-10 w-10 rounded-full text-white text-sm font-bold flex items-center justify-center shrink-0"
              style={{backgroundColor: story.creatorAvatarColor || '#0D9488'}}
            >
              {story.creatorChildNickname[0]?.toUpperCase() || '?'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {story.creatorChildNickname}
                </p>
                {isAdultPreview && (
                  <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    Preview
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 tabular-nums">
                <FormatIcon className="h-3 w-3" />
                <span className="capitalize">{story.format} story</span>
                <span aria-hidden="true">·</span>
                <Clock className="h-3 w-3" />
                <span>{formatRemainingTime(story.expiresAtMs, false)}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveViewerStory(null)}
            aria-label="Close story"
            className="min-h-[38px] min-w-[38px] rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <StoryContentPreview
            story={story}
            localBlobUrl={blobUrl}
            activeWordIndex={story.format === 'text' ? spokenWordIdx : -1}
          />

          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">{story.title}</h2>
              {story.format !== 'text' && story.textContent && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  <HighlightedReadText
                    text={story.textContent}
                    activeWordIndex={spokenWordIdx}
                  />
                </p>
              )}
            </div>
            <ReadAloudButton
              text={
                story.format === 'text'
                  ? story.textContent || story.title
                  : story.textContent || story.title
              }
              label="Read story"
              onWordChange={setSpokenWordIdx}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
