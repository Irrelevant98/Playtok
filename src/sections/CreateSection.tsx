import React, {useEffect, useRef, useState} from 'react';
import {
  Camera,
  Check,
  Eraser,
  Eye,
  Mic,
  Palette,
  Save,
  Send,
  Share2,
  Square,
  Type,
  Undo2,
  Upload,
  Video,
} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {AVATAR_COLORS, isFriendshipActive, normalizeApprovalStatus, type StoryFormat} from '../types';
import {ApprovalStatusBadge} from '../components/ApprovalStatusBadge';
import {ReadAloudButton} from '../components/ReadAloudButton';
import {VoiceDictationButton} from '../components/VoiceDictationButton';
import {getReadingCopy} from '../lib/readingCopy';

const BRUSH_COLORS = ['#182334', '#E85D3F', '#0D9488', '#2563EB', '#D97706', '#7C3AED', '#DB2777'];
const STORY_BG_COLORS = ['#182334', '#E85D3F', '#0D9488', '#2563EB', '#7C3AED', '#DB2777', '#FEF3C7', '#ECFDF5'];
const STORY_TEXT_COLORS = ['#FFFFFF', '#182334', '#FEF08A', '#FDE68A', '#CCFBF1', '#E0E7FF'];
const MAX_CLOUD_DATA_URL_BYTES = 450_000;

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function canvasToCompactDataUrl(canvas: HTMLCanvasElement): string {
  const maxWidth = 720;
  const scale = Math.min(1, maxWidth / canvas.width);
  const w = Math.round(canvas.width * scale);
  const h = Math.round(canvas.height * scale);
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(canvas, 0, 0, w, h);
  const jpeg = off.toDataURL('image/jpeg', 0.72);
  if (jpeg.length <= MAX_CLOUD_DATA_URL_BYTES) return jpeg;
  return off.toDataURL('image/jpeg', 0.5);
}

export const CreateSection: React.FC = () => {
  const {
    saveNewCreation,
    createFriendStory,
    editFriendStory,
    settings,
    activeChild,
    friendRequests,
    createInitialMode,
    setCreateInitialMode,
    editingStory,
    setEditingStory,
    getChildReviewHistoryForItem,
    setSection,
    showToast,
    readingLevel,
  } = useApp();

  const copy = getReadingCopy(readingLevel);

  const [mode, setMode] = useState<'creation' | 'story'>(() =>
    editingStory ? 'story' : createInitialMode,
  );
  const [normalizedTool, setNormalizedTool] = useState<StoryFormat>(() => {
    if (editingStory) return editingStory.format;
    return createInitialMode === 'story' ? 'text' : 'drawing';
  });

  const [title, setTitle] = useState(editingStory?.title || '');
  const [caption, setCaption] = useState(editingStory?.textContent || '');
  const [bgColor, setBgColor] = useState(editingStory?.bgColor || STORY_BG_COLORS[1]);
  const [textColor, setTextColor] = useState(editingStory?.textColor || '#FFFFFF');
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>(
    editingStory?.targetFriendRequestIds || [],
  );
  const [keepPrivateCopy, setKeepPrivateCopy] = useState(
    editingStory ? editingStory.keepPrivateCopy : true,
  );
  const [shareCopy, setShareCopy] = useState(false);
  const [previewStep, setPreviewStep] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sync mode when arriving via "+ Story" or "Edit Story"
  useEffect(() => {
    if (editingStory) {
      setMode('story');
      setNormalizedTool(editingStory.format);
      setTitle(editingStory.title);
      setCaption(editingStory.textContent);
      setBgColor(editingStory.bgColor || STORY_BG_COLORS[1]);
      setTextColor(editingStory.textColor || '#FFFFFF');
      setSelectedFriendIds(editingStory.targetFriendRequestIds);
      setKeepPrivateCopy(editingStory.keepPrivateCopy);
      setPreviewStep(false);
    } else if (createInitialMode === 'story') {
      setMode('story');
      setCreateInitialMode('creation');
    }
  }, [editingStory, createInitialMode, setCreateInitialMode]);

  // Drawing canvas state (reused for both local creations and Sketch stories!)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const historyRef = useRef<ImageData[]>([]);
  const [brushColor, setBrushColor] = useState(BRUSH_COLORS[0]);
  const [brushSize, setBrushSize] = useState(6);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [sketchPreviewUrl, setSketchPreviewUrl] = useState<string | null>(null);

  // MediaRecorder & Upload state (reused for both local creations and Video/Audio stories!)
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordSec, setRecordSec] = useState(0);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const approvedFriends = friendRequests.filter((f) => isFriendshipActive(f));
  const getFriendName = (fr: (typeof approvedFriends)[number]) =>
    fr.requesterChildName === activeChild.displayName
      ? fr.recipientChildName
      : fr.requesterChildName;

  // Initialize blank white drawing canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || normalizedTool !== 'drawing') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!hasDrawn) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }, [normalizedTool, hasDrawn]);

  // Recording timer
  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopMediaStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / rect.width;
    const scaleY = e.currentTarget.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    historyRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (historyRef.current.length > 20) historyRef.current.shift();

    drawingRef.current = true;
    const {x, y} = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushSize;
    e.currentTarget.setPointerCapture(e.pointerId);
    setHasDrawn(true);
  };

  const moveStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const {x, y} = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endStroke = () => {
    drawingRef.current = false;
  };

  const undoStroke = () => {
    const canvas = canvasRef.current;
    if (!canvas || historyRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const prev = historyRef.current.pop();
    if (prev) ctx.putImageData(prev, 0, 0);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    historyRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    setSketchPreviewUrl(null);
  };

  const startRecording = async (kind: 'video' | 'audio') => {
    setMediaError(null);
    if (!settings.allowCameraRecording && kind === 'video') {
      setMediaError('Camera recording is currently turned off in Settings.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMediaError(
        `Your browser does not support ${kind} recording in this context. You can upload a clip or create a sketch or text story instead.`,
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        kind === 'video' ? {video: {facingMode: 'user'}, audio: true} : {audio: true},
      );
      mediaStreamRef.current = stream;
      if (kind === 'video' && videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
        videoPreviewRef.current.play().catch(() => undefined);
      }
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const mime = kind === 'video' ? 'video/webm' : 'audio/webm';
        const blob = new Blob(chunksRef.current, {type: mime});
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedBlob(blob);
        setRecordedUrl(URL.createObjectURL(blob));
        stopMediaStream();
      };
      setRecordedBlob(null);
      setRecordSec(0);
      recorder.start();
      setRecording(true);
    } catch {
      setMediaError(
        `Permission to use the ${kind === 'video' ? 'camera/microphone' : 'microphone'} was declined or unavailable.`,
      );
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, kind: 'video' | 'audio') => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaError(null);
    if (!file.type.startsWith(`${kind}/`)) {
      setMediaError(`Please pick a ${kind} file.`);
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setMediaError('Please pick a clip smaller than 25 MB.');
      return;
    }
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedBlob(file);
    setRecordedUrl(URL.createObjectURL(file));
    setRecordSec(0);
  };

  const toggleFriendSelection = (requestId: string) => {
    setSelectedFriendIds((prev) =>
      prev.includes(requestId) ? prev.filter((id) => id !== requestId) : [...prev, requestId],
    );
  };

  const handleOpenPreview = () => {
    if (normalizedTool === 'text' && !caption.trim()) {
      showToast('Write a short message for your story first.', 'warning');
      return;
    }
    if (normalizedTool === 'drawing' && canvasRef.current) {
      setSketchPreviewUrl(canvasToCompactDataUrl(canvasRef.current));
    }
    if ((normalizedTool === 'video' || normalizedTool === 'audio') && !recordedBlob && !editingStory) {
      showToast(`Record or upload a ${normalizedTool} clip first.`, 'warning');
      return;
    }
    if (selectedFriendIds.length === 0) {
      showToast('Pick at least one approved friend to share your story with.', 'warning');
      return;
    }
    setPreviewStep(true);
  };

  const handleSubmitStory = async () => {
    setSaving(true);
    try {
      let blob: Blob | undefined = recordedBlob || undefined;
      let mimeType: string | undefined = recordedBlob?.type;
      let mediaDataUrl = '';

      if (normalizedTool === 'drawing' && canvasRef.current) {
        mediaDataUrl = canvasToCompactDataUrl(canvasRef.current);
        blob = await new Promise<Blob | undefined>((resolve) =>
          canvasRef.current!.toBlob((b) => resolve(b || undefined), 'image/png'),
        );
        mimeType = 'image/png';
      } else if (recordedBlob && recordedBlob.size <= 320_000) {
        try {
          const encoded = await blobToDataUrl(recordedBlob);
          if (encoded.length <= MAX_CLOUD_DATA_URL_BYTES) {
            mediaDataUrl = encoded;
          }
        } catch {
          mediaDataUrl = '';
        }
      }

      if (editingStory) {
        const ok = await editFriendStory(editingStory.storyId, {
          title: title.trim() || editingStory.title,
          textContent: caption.trim(),
          bgColor,
          textColor,
          blob,
          mediaDataUrl: mediaDataUrl || undefined,
          mimeType,
          durationSec: recordSec || editingStory.durationSec,
          targetFriendRequestIds: selectedFriendIds,
          keepPrivateCopy,
        });
        if (ok) {
          setEditingStory(null);
          setPreviewStep(false);
          setSection('my-space');
        }
        return;
      }

      const created = await createFriendStory({
        format: normalizedTool,
        title:
          title.trim() ||
          `${
            normalizedTool === 'text'
              ? 'Note'
              : normalizedTool === 'drawing'
                ? 'Sketch'
                : normalizedTool === 'video'
                  ? 'Video Story'
                  : 'Voice Story'
          } by ${activeChild.displayName.split(' ')[0]}`,
        textContent: caption.trim(),
        bgColor,
        textColor,
        blob,
        mediaDataUrl,
        mimeType,
        durationSec: normalizedTool === 'video' || normalizedTool === 'audio' ? recordSec : 0,
        targetFriendRequestIds: selectedFriendIds,
        keepPrivateCopy,
      });

      if (created) {
        setTitle('');
        setCaption('');
        setSelectedFriendIds([]);
        setPreviewStep(false);
        setRecordedBlob(null);
        setSketchPreviewUrl(null);
        if (recordedUrl) {
          URL.revokeObjectURL(recordedUrl);
          setRecordedUrl(null);
        }
        if (normalizedTool === 'drawing') clearCanvas();
        setSection('friends');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'story') {
      if (previewStep) {
        await handleSubmitStory();
      } else {
        handleOpenPreview();
      }
      return;
    }

    setSaving(true);
    try {
      let blob: Blob | undefined;
      let mimeType: string | undefined;

      if (normalizedTool === 'drawing' && canvasRef.current) {
        blob = await new Promise<Blob | undefined>((resolve) =>
          canvasRef.current!.toBlob((b) => resolve(b || undefined), 'image/png'),
        );
        mimeType = 'image/png';
      } else if (recordedBlob) {
        blob = recordedBlob;
        mimeType = recordedBlob.type;
      }

      if (normalizedTool === 'text' && !caption.trim()) {
        showToast('Write a short story or message before saving.', 'warning');
        setSaving(false);
        return;
      }

      if (
        (normalizedTool === 'video' || normalizedTool === 'audio') &&
        !blob &&
        !caption.trim()
      ) {
        showToast('Record a clip, upload a file, or add a note before saving.', 'warning');
        setSaving(false);
        return;
      }

      await saveNewCreation({
        title:
          title.trim() ||
          `${
            normalizedTool === 'drawing'
              ? 'Sketch'
              : normalizedTool === 'video'
                ? 'Video Clip'
                : normalizedTool === 'audio'
                  ? 'Voice Story'
                  : 'Text Story'
          } by ${activeChild.displayName}`,
        caption: caption.trim(),
        mediaType: normalizedTool === 'text' ? 'story' : normalizedTool,
        blob,
        mimeType,
        durationSec: normalizedTool === 'video' || normalizedTool === 'audio' ? recordSec : undefined,
        accentTheme:
          normalizedTool === 'drawing'
            ? 'coral'
            : normalizedTool === 'video'
              ? 'teal'
              : 'cobalt',
        shareImmediately: shareCopy && activeChild.sharingEnabled,
        textContent: normalizedTool === 'text' ? caption.trim() : undefined,
        bgColor: normalizedTool === 'text' ? bgColor : undefined,
        textColor: normalizedTool === 'text' ? textColor : undefined,
      });

      setTitle('');
      setCaption('');
      setShareCopy(false);
      setRecordedBlob(null);
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(null);
      }
      if (normalizedTool === 'drawing') clearCanvas();
    } finally {
      setSaving(false);
    }
  };

  const defaultDays = activeChild.defaultExpirationDays || settings.defaultExpirationDays;
  const isLargeClip = Boolean(recordedBlob && recordedBlob.size > 320_000);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">
            {editingStory
              ? copy.create.editStoryTitle
              : mode === 'story'
                ? copy.create.storyTitle
                : copy.create.studioTitle}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {mode === 'story' ? copy.create.storySubtitle : copy.create.studioSubtitle}
            </p>
            <ReadAloudButton
              text={`${mode === 'story' ? copy.create.storySubtitle : copy.create.studioSubtitle} ${copy.create.approvalHint}`}
              label="Listen"
              compact
            />
          </div>
          <p className="mt-1 text-xs text-teal-700 dark:text-teal-400">
            {copy.create.approvalHint}
          </p>
        </div>

        {!editingStory && (
          <div className="flex items-center gap-1 p-1 rounded-full bg-slate-200/70 dark:bg-slate-800 self-start">
            <button
              type="button"
              onClick={() => {
                setMode('creation');
                setPreviewStep(false);
              }}
              className={`min-h-[36px] px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'creation'
                  ? 'bg-white dark:bg-surface-dark text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              My Space
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('story');
                setPreviewStep(false);
              }}
              className={`min-h-[36px] px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'story'
                  ? 'bg-coral text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              24h Story
            </button>
          </div>
        )}
      </div>

      {editingStory &&
        (normalizeApprovalStatus(editingStory.creatorApprovalStatus) === 'changes_requested' ||
          normalizeApprovalStatus(editingStory.creatorApprovalStatus) === 'rejected' ||
          normalizeApprovalStatus(editingStory.creatorApprovalStatus) === 'revoked') && (
          <ApprovalStatusBadge
            status={editingStory.creatorApprovalStatus}
            note={editingStory.reviewerNote}
            reasonCategory={editingStory.reviewReasonCategory}
            reviewerName={editingStory.reviewedByAdultName}
            reviewedAtMs={editingStory.reviewedAtMs}
            history={getChildReviewHistoryForItem(editingStory.storyId)}
          />
        )}

      {/* 4 Format Tabs (Text, Sketch, Video, Audio — reusing existing tools!) */}
      {!editingStory && (
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 w-fit max-w-full overflow-x-auto scrollbar-none">
          {[
            {id: 'text' as const, label: 'Text', Icon: Type},
            {id: 'drawing' as const, label: 'Sketch', Icon: Palette},
            {id: 'video' as const, label: 'Video', Icon: Video},
            {id: 'audio' as const, label: 'Audio', Icon: Mic},
          ].map(({id, label, Icon}) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                stopMediaStream();
                setRecording(false);
                setMediaError(null);
                setPreviewStep(false);
                setNormalizedTool(id);
              }}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                normalizedTool === id
                  ? 'bg-white dark:bg-surface-dark text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      {previewStep && mode === 'story' ? (
        <div className="max-w-xl mx-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Preview your story
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sharing with {selectedFriendIds.length}{' '}
                {selectedFriendIds.length === 1 ? 'friend' : 'friends'} for 24 hours
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewStep(false)}
              className="min-h-[36px] px-3 rounded-full border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Back to edit
            </button>
          </div>

          {normalizedTool === 'text' && (
            <div
              className="w-full min-h-[260px] rounded-2xl p-6 flex items-center justify-center text-center"
              style={{backgroundColor: bgColor, color: textColor}}
            >
              <p className="font-display text-2xl font-semibold leading-snug whitespace-pre-wrap break-words">
                {caption}
              </p>
            </div>
          )}

          {normalizedTool === 'drawing' && sketchPreviewUrl && (
            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white">
              <img src={sketchPreviewUrl} alt="Sketch preview" className="w-full h-auto block" />
            </div>
          )}

          {normalizedTool === 'video' && recordedUrl && (
            <div className="rounded-2xl overflow-hidden bg-slate-950 aspect-video">
              <video src={recordedUrl} controls className="w-full h-full object-contain" />
            </div>
          )}

          {normalizedTool === 'audio' && recordedUrl && (
            <div className="rounded-2xl bg-slate-100 dark:bg-slate-900 p-6 text-center space-y-3">
              <Mic className="h-10 w-10 mx-auto text-cobalt dark:text-sky-400" />
              <audio src={recordedUrl} controls className="w-full max-w-sm mx-auto" />
            </div>
          )}

          <div className="space-y-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {title.trim() || `${activeChild.displayName.split(' ')[0]}'s Story`}
            </h3>
            {normalizedTool !== 'text' && caption.trim() && (
              <p className="text-xs text-slate-600 dark:text-slate-300">{caption}</p>
            )}
          </div>

          {isLargeClip && (
            <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3">
              Heads up: clips over ~300 KB play on this device only. Shorter clips sync to friends’ separate devices automatically.
            </p>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={handleSubmitStory}
            className="w-full min-h-[46px] rounded-full bg-coral text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-coral-hover disabled:opacity-60 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span>
              {saving
                ? 'Sending…'
                : editingStory
                  ? 'Resubmit for Approval'
                  : 'Submit Story for Approval'}
            </span>
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSaveLocal}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* Main Studio Workspace */}
          <div className="lg:col-span-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5 sm:p-6 space-y-4">
            {normalizedTool === 'text' && (
              <div className="space-y-4">
                <div
                  className="rounded-2xl min-h-[280px] p-6 flex items-center justify-center transition-colors"
                  style={{backgroundColor: bgColor, color: textColor}}
                >
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    maxLength={600}
                    rows={5}
                    placeholder="Write a short message, joke, or story for your friends…"
                    aria-label="Story message"
                    style={{color: textColor}}
                    className="w-full bg-transparent text-center font-display text-2xl font-semibold placeholder:opacity-60 focus:outline-none resize-none leading-snug"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.create.voiceTip}
                  </span>
                  <div className="flex items-center gap-2">
                    <VoiceDictationButton
                      label="Speak story"
                      onTranscript={(spoken) =>
                        setCaption((prev) => (prev ? `${prev} ${spoken}` : spoken))
                      }
                    />
                    {caption.trim() && (
                      <ReadAloudButton text={caption} label="Read back" compact />
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Background
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {STORY_BG_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Background ${c}`}
                          onClick={() => setBgColor(c)}
                          className={`h-7 w-7 rounded-full border border-slate-300 dark:border-slate-600 cursor-pointer transition-transform ${
                            bgColor === c ? 'ring-2 ring-offset-2 ring-coral scale-110' : ''
                          }`}
                          style={{backgroundColor: c}}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Text Color
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {STORY_TEXT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Text color ${c}`}
                          onClick={() => setTextColor(c)}
                          className={`h-7 w-7 rounded-full border border-slate-300 dark:border-slate-600 cursor-pointer transition-transform ${
                            textColor === c ? 'ring-2 ring-offset-2 ring-coral scale-110' : ''
                          }`}
                          style={{backgroundColor: c}}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {normalizedTool === 'drawing' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    {BRUSH_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Color ${c}`}
                        onClick={() => setBrushColor(c)}
                        className={`h-8 w-8 rounded-full transition-transform cursor-pointer ${
                          brushColor === c
                            ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110'
                            : ''
                        }`}
                        style={{backgroundColor: c}}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      aria-label="Brush size"
                      min={2}
                      max={24}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-20 accent-coral cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={undoStroke}
                      className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      onClick={clearCanvas}
                      className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      <span>Clear</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white">
                  <canvas
                    ref={canvasRef}
                    width={900}
                    height={520}
                    onPointerDown={startStroke}
                    onPointerMove={moveStroke}
                    onPointerUp={endStroke}
                    onPointerCancel={endStroke}
                    className="w-full h-auto touch-none cursor-crosshair block"
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Draw with finger, stylus, or mouse.
                </p>
              </>
            )}

            {normalizedTool === 'video' && (
              <div className="space-y-4">
                <div className="rounded-2xl overflow-hidden bg-slate-900 aspect-video flex items-center justify-center relative">
                  {recordedUrl ? (
                    <video src={recordedUrl} controls className="h-full w-full object-contain" />
                  ) : recording ? (
                    <video
                      ref={videoPreviewRef}
                      muted
                      playsInline
                      className="h-full w-full object-cover scale-x-[-1]"
                    />
                  ) : (
                    <div className="text-center p-6 text-slate-300">
                      <Camera className="h-10 w-10 mx-auto text-slate-400" />
                      <p className="mt-3 text-sm font-medium text-white">
                        Record or upload a short video
                      </p>
                      <p className="mt-1 text-xs text-slate-400 max-w-xs mx-auto">
                        Show off a craft, toy, or fun moment!
                      </p>
                    </div>
                  )}
                </div>

                {mediaError && (
                  <p className="text-xs text-coral bg-coral/10 border border-coral/20 rounded-xl p-3">
                    {mediaError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  {!recording ? (
                    <>
                      <button
                        type="button"
                        onClick={() => startRecording('video')}
                        className="min-h-[44px] px-5 rounded-xl bg-coral text-white text-sm font-medium flex items-center gap-2 hover:bg-coral-hover cursor-pointer"
                      >
                        <Video className="h-4 w-4" />
                        <span>{recordedUrl ? 'Record Again' : 'Start Recording'}</span>
                      </button>
                      <label className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                        <Upload className="h-4 w-4" />
                        <span>Upload Video</span>
                        <input
                          type="file"
                          accept="video/*"
                          onChange={(e) => handleFileUpload(e, 'video')}
                          className="sr-only"
                        />
                      </label>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-sm font-medium flex items-center gap-2 cursor-pointer"
                    >
                      <Square className="h-4 w-4" fill="currentColor" />
                      <span>Stop ({recordSec}s)</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {normalizedTool === 'audio' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-8 text-center">
                  <Mic
                    className={`h-12 w-12 mx-auto ${
                      recording ? 'text-coral' : 'text-cobalt dark:text-sky-400'
                    }`}
                  />
                  <h3 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
                    {recording
                      ? `Recording voice clip… ${recordSec}s`
                      : recordedUrl
                        ? 'Voice clip ready'
                        : 'Record or upload a voice note'}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Tell friends something exciting or share a fun sound idea!
                  </p>
                  {recordedUrl && (
                    <audio src={recordedUrl} controls className="mt-5 mx-auto w-full max-w-sm" />
                  )}
                </div>

                {mediaError && (
                  <p className="text-xs text-coral bg-coral/10 border border-coral/20 rounded-xl p-3">
                    {mediaError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  {!recording ? (
                    <>
                      <button
                        type="button"
                        onClick={() => startRecording('audio')}
                        className="min-h-[44px] px-5 rounded-xl bg-cobalt text-white text-sm font-medium flex items-center gap-2 hover:opacity-90 cursor-pointer"
                      >
                        <Mic className="h-4 w-4" />
                        <span>{recordedUrl ? 'Record Again' : 'Start Recording'}</span>
                      </button>
                      <label className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                        <Upload className="h-4 w-4" />
                        <span>Upload Audio</span>
                        <input
                          type="file"
                          accept="audio/*"
                          onChange={(e) => handleFileUpload(e, 'audio')}
                          className="sr-only"
                        />
                      </label>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-sm font-medium flex items-center gap-2 cursor-pointer"
                    >
                      <Square className="h-4 w-4" fill="currentColor" />
                      <span>Stop ({recordSec}s)</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: Details & Friend Picker */}
          <div className="lg:col-span-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {mode === 'story' ? 'Story Details' : 'Save Details'}
            </h2>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Title
                </label>
                <VoiceDictationButton
                  compact
                  label="Speak title"
                  onTranscript={(spoken) =>
                    setTitle((prev) => (prev ? `${prev} ${spoken}` : spoken))
                  }
                />
              </div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="My cool idea"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>

            {normalizedTool !== 'text' && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Caption
                  </label>
                  <VoiceDictationButton
                    compact
                    label="Speak caption"
                    onTranscript={(spoken) =>
                      setCaption((prev) => (prev ? `${prev} ${spoken}` : spoken))
                    }
                  />
                </div>
                <textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Tell friends about what you made…"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}

            {mode === 'story' ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Send to friends
                    </span>
                    {approvedFriends.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedFriendIds(
                            selectedFriendIds.length === approvedFriends.length
                              ? []
                              : approvedFriends.map((f) => f.requestId),
                          )
                        }
                        className="text-[11px] font-semibold text-coral cursor-pointer"
                      >
                        {selectedFriendIds.length === approvedFriends.length
                          ? 'Clear'
                          : 'All'}
                      </button>
                    )}
                  </div>

                  {approvedFriends.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-900 p-3">
                      Add a friend in the Friends tab first to share a story.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {approvedFriends.map((fr, idx) => {
                        const name = getFriendName(fr).split(' ')[0];
                        const selected = selectedFriendIds.includes(fr.requestId);
                        return (
                          <button
                            key={fr.requestId}
                            type="button"
                            onClick={() => toggleFriendSelection(fr.requestId)}
                            className={`min-h-[38px] pl-1.5 pr-3 rounded-full border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                              selected
                                ? 'border-coral bg-coral/10 text-coral'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <span
                              className="h-6 w-6 rounded-full text-white text-[10px] font-bold flex items-center justify-center"
                              style={{
                                backgroundColor: AVATAR_COLORS[(idx + 1) % AVATAR_COLORS.length],
                              }}
                            >
                              {selected ? <Check className="h-3 w-3" /> : name[0]?.toUpperCase()}
                            </span>
                            <span>{name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepPrivateCopy}
                    onChange={(e) => setKeepPrivateCopy(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-coral rounded"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Keep a private copy in My Space after this story ends in 24 hours.
                  </span>
                </label>

                <div className="flex gap-2">
                  {editingStory && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStory(null);
                        setPreviewStep(false);
                      }}
                      className="min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving || approvedFriends.length === 0}
                    className="flex-1 min-h-[46px] rounded-xl bg-coral text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-coral-hover transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Eye className="h-4 w-4" />
                    <span>Preview Story</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <label className="flex items-start gap-3 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareCopy}
                    disabled={!activeChild.sharingEnabled}
                    onChange={(e) => setShareCopy(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-coral rounded"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong className="text-slate-900 dark:text-white">
                      Also share a temporary {defaultDays}-day copy
                    </strong>{' '}
                    to your family feed.
                    <br />
                    Your original creation stays permanently safe in My Space.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full min-h-[46px] rounded-xl bg-coral text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-coral-hover transition-colors cursor-pointer disabled:opacity-60"
                >
                  {shareCopy ? <Share2 className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                  <span>
                    {saving
                      ? 'Saving…'
                      : shareCopy
                        ? 'Save & Submit for Approval'
                        : 'Save Privately in My Space'}
                  </span>
                </button>
              </>
            )}

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {mode === 'story'
                ? 'All stories and edits wait for grown-up approval before friends can see them, and expire after 24 hours. Short clips sync automatically; larger files stay local to this device.'
                : 'Creations stay private until submitted and approved by a grown-up. Originals always remain safe in My Space.'}
            </p>
          </div>
        </form>
      )}

    </div>
  );
};
