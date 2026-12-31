import React, {useEffect, useRef, useState} from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {Camera, Check, CheckCircle2, Copy, ImageUp, Keyboard, X} from 'lucide-react';
import type {QrInvitation} from '../types';
import {useApp} from '../hooks/useAppContext';
import {getReadingCopy} from '../lib/readingCopy';
import {ReadAloudButton} from './ReadAloudButton';

export const QrCodeCard: React.FC<{invitation: QrInvitation}> = ({invitation}) => {
  const {showToast, readingLevel} = useApp();
  const copy = getReadingCopy(readingLevel);
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const isDevicePair = invitation.inviteType === 'adult_to_child';
  const pairingUrl =
    isDevicePair && typeof window !== 'undefined'
      ? `${window.location.origin}/?pair=${encodeURIComponent(invitation.inviteId)}&code=${encodeURIComponent(invitation.shortCode)}&child=${encodeURIComponent(invitation.label)}`
      : '';

  const payload = isDevicePair
    ? pairingUrl
    : JSON.stringify({
        t: 'kp_invite',
        id: invitation.inviteId,
        c: invitation.shortCode,
        k: invitation.inviteType,
        ch: invitation.label,
      });

  useEffect(() => {
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      color: {dark: '#182334', light: '#FFFFFF'},
    })
      .then(setDataUrl)
      .catch(() => setDataUrl(''));
  }, [payload]);

  const handleCopyLink = async () => {
    if (!pairingUrl) return;
    try {
      await navigator.clipboard.writeText(pairingUrl);
      setCopied(true);
      showToast('Pairing link copied!', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Copy the short code below and enter it on the child device.', 'warning');
    }
  };

  const hoursLeft = Math.max(0, Math.round((invitation.expiresAtMs - Date.now()) / 3600000));
  const typeLabel =
    invitation.inviteType === 'adult_to_child'
      ? 'Child device pairing'
      : invitation.inviteType === 'adult_to_adult'
        ? 'Adult-to-adult invite'
        : 'Child friend request';

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-surface-dark p-5 flex flex-col sm:flex-row items-center gap-5">
      <div className="h-36 w-36 shrink-0 rounded-xl bg-white border border-slate-200 p-2 flex items-center justify-center">
        {dataUrl ? (
          <img src={dataUrl} alt={`QR invite ${invitation.shortCode}`} className="h-full w-full" />
        ) : (
          <span className="text-xs text-slate-400">Generating…</span>
        )}
      </div>
      <div className="flex-1 min-w-0 text-center sm:text-left">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{typeLabel}</p>
        <h4 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white truncate">
          {invitation.label}
        </h4>
        <div className="mt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
            {invitation.shortCode}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {invitation.used
              ? 'Used (single-use)'
              : hoursLeft > 0
                ? `Expires in ${hoursLeft}h`
                : 'Expired'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{invitation.isCloudSynced ? 'Cloud verified' : 'Local device only'}</span>
        </div>
        {isDevicePair && pairingUrl && !invitation.used && (
          <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="min-h-[34px] px-3 rounded-lg bg-ink text-white dark:bg-coral text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied Link' : 'Copy Pairing Link'}</span>
            </button>
          </div>
        )}
        <div className="mt-2.5 flex items-start gap-2">
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed flex-1">
            {isDevicePair ? copy.qr.pairNote : copy.qr.cardSafetyNote}
          </p>
          <ReadAloudButton
            text={isDevicePair ? copy.qr.pairNote : copy.qr.cardSafetyNote}
            label="Listen"
            compact
          />
        </div>
      </div>
    </div>
  );
};

export const QrScannerModal: React.FC = () => {
  const {openQrScannerModal, setOpenQrScannerModal, redeemQrCode, showToast, readingLevel} = useApp();
  const copy = getReadingCopy(readingLevel);
  const [tab, setTab] = useState<'camera' | 'upload' | 'code'>('camera');
  const [codeInput, setCodeInput] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!openQrScannerModal || tab !== 'camera') {
      stopCamera();
      return;
    }
    let cancelled = false;
    setCamError(null);
    navigator.mediaDevices
      ?.getUserMedia({video: {facingMode: 'environment'}})
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
        const scanFrame = () => {
          if (cancelled || !videoRef.current || !canvasRef.current) return;
          const v = videoRef.current;
          if (v.readyState === v.HAVE_ENOUGH_DATA) {
            const c = canvasRef.current;
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height);
              if (decoded?.data) {
                stopCamera();
                handleRedeem(decoded.data);
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      })
      .catch(() => {
        if (!cancelled) {
          setCamError('Camera access is unavailable. You can upload a QR screenshot or type the short code instead.');
        }
      });

    return () => {
      cancelled = true;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openQrScannerModal, tab]);

  if (!openQrScannerModal) return null;

  const handleRedeem = async (raw: string) => {
    const res = await redeemQrCode(raw);
    setStatusMsg(res.message);
    setIsSuccess(res.ok);
    if (res.ok) showToast(res.message, 'success');
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const decoded = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
        if (decoded?.data) handleRedeem(decoded.data);
        else {
          setIsSuccess(false);
          setStatusMsg('Could not find a readable QR code in that image.');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const close = () => {
    stopCamera();
    setStatusMsg(null);
    setCodeInput('');
    setOpenQrScannerModal(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      onClick={close}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-surface-dark border border-slate-200 dark:border-slate-700 p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              {copy.qr.modalTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {copy.qr.modalSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <ReadAloudButton
              text={`${copy.qr.modalTitle}. ${copy.qr.modalSubtitle}`}
              label="Listen"
              compact
            />
            <button
              type="button"
              aria-label="Close scanner"
              onClick={close}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          {[
            {id: 'camera' as const, label: 'Camera', Icon: Camera},
            {id: 'upload' as const, label: 'Image', Icon: ImageUp},
            {id: 'code' as const, label: 'Code', Icon: Keyboard},
          ].map(({id, label, Icon}) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setStatusMsg(null);
                setTab(id);
              }}
              className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                tab === id
                  ? 'bg-white dark:bg-surface-dark text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="mt-4">
          {tab === 'camera' && (
            <div className="rounded-xl overflow-hidden bg-slate-900 aspect-square max-h-[260px] mx-auto flex items-center justify-center relative">
              {camError ? (
                <p className="px-6 text-center text-xs text-slate-200 leading-relaxed">{camError}</p>
              ) : (
                <>
                  <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
                  <canvas ref={canvasRef} className="hidden" />
                  <div className="pointer-events-none absolute inset-10 rounded-xl border-2 border-white/70" />
                </>
              )}
            </div>
          )}

          {tab === 'upload' && (
            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 py-10 px-4 text-center cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
              <ImageUp className="h-7 w-7 text-slate-400" />
              <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Choose a QR code image
              </span>
              <span className="text-xs text-slate-500">PNG or JPG screenshot</span>
              <input type="file" accept="image/*" onChange={handleFile} className="sr-only" />
            </label>
          )}

          {tab === 'code' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (codeInput.trim()) handleRedeem(codeInput);
              }}
              className="space-y-3"
            >
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Enter short code (e.g. KP-4821) or paste a pairing link
              </label>
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="KP-1234 or https://..."
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 text-sm font-mono text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-coral text-white text-sm font-medium hover:bg-coral-hover transition-colors cursor-pointer"
              >
                Verify Invite Code
              </button>
            </form>
          )}
        </div>

        {statusMsg && (
          <div
            className={`mt-4 flex items-start gap-2.5 rounded-xl p-3 text-xs leading-relaxed border ${
              isSuccess
                ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            }`}
          >
            {isSuccess && <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />}
            <span>{statusMsg}</span>
          </div>
        )}
      </div>
    </div>
  );
};
