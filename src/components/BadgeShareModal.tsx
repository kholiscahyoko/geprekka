import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Share2, X } from 'lucide-react';
import {
  BadgeCardRenderData,
  renderBadgeCardCanvas,
  shareOrDownloadBadgeCard,
  triggerDirectPngDownload,
} from '../utils/badgeCardCanvas';

interface BadgeShareModalProps {
  data: BadgeCardRenderData | null;
  onClose: () => void;
}

export function BadgeShareModal({ data, onClose }: BadgeShareModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const safeFilename = useMemo(() => {
    if (!data) return 'geprekka-kartu.png';
    const slug = data.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return `geprekka-${data.mode}-${slug || 'badge'}.png`;
  }, [data]);

  useEffect(() => {
    if (!data) {
      canvasRef.current = null;
      setPreviewUrl(null);
      setFeedback(null);
      return;
    }
    const canvas = renderBadgeCardCanvas(data);
    canvasRef.current = canvas;
    try {
      setPreviewUrl(canvas.toDataURL('image/png'));
    } catch {
      setPreviewUrl(null);
    }
  }, [data]);

  useEffect(() => {
    if (!data) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [data, onClose]);

  if (!data) return null;

  const handleShare = async () => {
    if (!canvasRef.current || busy) return;
    setBusy(true);
    try {
      const shareText =
        data.mode === 'passport'
          ? `Paspor Stasiun KRL saya di Geprekka: ${data.stampedStations}/${data.totalStations} stasiun dicap & ${data.unlockedBadgesCount} lencana terbuka!`
          : `Saya baru membuka lencana "${data.title}" di Geprekka (${data.stampedStations}/${data.totalStations} stasiun dicap)!`;

      const outcome = await shareOrDownloadBadgeCard(
        canvasRef.current,
        safeFilename,
        data.title,
        shareText
      );
      if (outcome === 'shared') {
        setFeedback('Kartu berhasil dibagikan.');
      } else if (outcome === 'downloaded') {
        setFeedback('PNG tersimpan ke perangkat Anda.');
      } else if (outcome === 'failed') {
        setFeedback('Gagal membuat gambar kartu.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async () => {
    if (!canvasRef.current || busy) return;
    setBusy(true);
    try {
      const outcome = await triggerDirectPngDownload(canvasRef.current, safeFilename);
      setFeedback(
        outcome === 'downloaded'
          ? 'PNG tersimpan ke perangkat Anda.'
          : 'Gagal mengunduh gambar.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Bagikan Kartu ${data.title}`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs md:items-center md:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-neutral-200 bg-white shadow-2xl md:max-w-md md:rounded-2xl dark:border-neutral-800 dark:bg-[#15181E]">
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-extrabold text-neutral-950 dark:text-white">
              {data.mode === 'passport' ? 'Bagikan Paspor Stasiun' : 'Bagikan Lencana'}
            </h3>
            <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
              Kartu PNG 1080×1080 dibuat lokal di perangkat Anda
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau kartu"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100 dark:border-neutral-800 dark:bg-[#0D0F12]">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={`Pratinjau kartu ${data.title}`}
                className="aspect-square w-full object-contain"
              />
            ) : (
              <div className="flex aspect-square items-center justify-center text-xs text-neutral-500">
                Menyiapkan pratinjau kartu...
              </div>
            )}
          </div>

          {feedback && (
            <div
              role="status"
              className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 border-t border-neutral-200 bg-neutral-50/90 px-5 py-3.5 dark:border-neutral-800 dark:bg-[#101318]">
          <button
            type="button"
            disabled={busy || !previewUrl}
            onClick={() => void handleShare()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#D92B2B] px-4 py-2 text-xs font-bold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C] disabled:opacity-50"
          >
            <Share2 className="h-4 w-4 shrink-0" />
            <span>Bagikan Kartu</span>
          </button>
          <button
            type="button"
            disabled={busy || !previewUrl}
            onClick={() => void handleDownload()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-4 py-2 text-xs font-bold text-neutral-900 whitespace-nowrap transition-colors hover:border-neutral-900 disabled:opacity-50 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-100 dark:hover:border-white"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>Simpan PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
