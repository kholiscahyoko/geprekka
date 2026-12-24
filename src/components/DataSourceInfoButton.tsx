import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';

interface DataSourceInfoButtonProps {
  /** Whether the current view is displaying live-fetched data or offline fallback */
  isOnlineSource?: boolean;
  /** Optional extra note shown inside the popup */
  detailNote?: string;
  /** Preferred popover horizontal alignment relative to the icon button on desktop */
  align?: 'left' | 'right';
}

interface PopoverCoords {
  top: number;
  left: number;
  isMobile: boolean;
}

export function DataSourceInfoButton({
  isOnlineSource = true,
  detailNote,
  align = 'right',
}: DataSourceInfoButtonProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords>({ top: 0, left: 0, isMobile: false });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const computeCoords = useCallback(() => {
    const isMobile = window.innerWidth < 640;
    if (isMobile || !buttonRef.current) {
      setCoords({ top: 0, left: 0, isMobile });
      return;
    }
    const rect = buttonRef.current.getBoundingClientRect();
    const popWidth = 304;
    const popEstHeight = 190;
    const margin = 16;

    const rawLeft = align === 'right' ? rect.right - popWidth : rect.left;
    const clampedLeft = Math.max(
      margin,
      Math.min(rawLeft, window.innerWidth - popWidth - margin)
    );

    const fitsBelow = rect.bottom + 8 + popEstHeight <= window.innerHeight - margin;
    const top = fitsBelow
      ? rect.bottom + 8
      : Math.max(margin, rect.top - popEstHeight - 8);

    setCoords({ top, left: clampedLeft, isMobile: false });
  }, [align]);

  useEffect(() => {
    if (!open) return;
    computeCoords();

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleViewportChange = () => {
      computeCoords();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, computeCoords]);

  const popupCard = (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Sumber data jadwal"
      className="w-full max-w-[320px] rounded-2xl border border-neutral-200 bg-white p-4 text-left shadow-2xl sm:w-[304px] sm:rounded-xl dark:border-neutral-700 dark:bg-[#1A1E26]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-bold text-neutral-950 dark:text-white">
          Sumber Data Jadwal
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Tutup info sumber data"
          className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-2 space-y-2.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
        <p>
          Jadwal KRL Commuter Line Jabodetabek, peron, dan tarif resmi KCI bersumber dari{' '}
          <strong className="font-semibold text-neutral-900 dark:text-white">
            Shiori Labs Commute Data Platform
          </strong>{' '}
          (<span className="font-mono text-[11px]">api.commute.shiorilabs.id</span>) dengan fallback jadwal Gapeka offline.
        </p>
        <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-2.5 text-[11px] dark:border-neutral-800">
          <span className="text-neutral-500 dark:text-neutral-400">Status saat ini</span>
          <span
            className={`font-semibold ${
              isOnlineSource
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {isOnlineSource ? 'Tersinkronisasi (Shiori Labs)' : 'Fallback Jadwal Offline'}
          </span>
        </div>
        {detailNote && (
          <p className="border-t border-neutral-100 pt-2 text-[11px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            {detailNote}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <span className="inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label="Informasi sumber data jadwal"
        aria-expanded={open}
        title="Sumber data jadwal"
        className={`inline-flex h-6 w-6 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D92B2B] ${
          open
            ? 'bg-neutral-200 text-neutral-900 dark:bg-neutral-700 dark:text-white'
            : 'text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-neutral-200'
        }`}
      >
        <Info className="h-3.5 w-3.5" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          coords.isMobile ? (
            <div
              className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
              onClick={() => setOpen(false)}
            >
              <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[320px]">
                {popupCard}
              </div>
            </div>
          ) : (
            <div
              className="fixed z-[70]"
              style={{ top: coords.top, left: coords.left }}
            >
              {popupCard}
            </div>
          ),
          document.body
        )}
    </span>
  );
}
