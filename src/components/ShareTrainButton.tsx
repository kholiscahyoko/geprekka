import { useEffect, useRef, useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { ShareOutcome, ShareTrainPayload, shareTrainInfo } from '../utils/shareTrain';

interface ShareTrainButtonProps {
  getPayload: () => ShareTrainPayload;
  onShareResult?: (outcome: ShareOutcome, payload: ShareTrainPayload) => void;
  label?: string;
  copiedLabel?: string;
  compact?: boolean;
  hideLabelOnMobile?: boolean;
  fullWidth?: boolean;
  className?: string;
}

export function ShareTrainButton({
  getPayload,
  onShareResult,
  label = 'Bagikan',
  copiedLabel = 'Tersalin',
  compact = false,
  hideLabelOnMobile = false,
  fullWidth = false,
  className = '',
}: ShareTrainButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const payload = getPayload();
    const outcome = await shareTrainInfo(payload);

    if (outcome === 'copied' || outcome === 'shared') {
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2200);
    }

    onShareResult?.(outcome, payload);
  };

  const baseSize = compact
    ? 'min-h-[34px] rounded-lg px-2.5 py-1 text-xs gap-1'
    : 'min-h-[40px] rounded-xl px-3 py-1.5 text-xs gap-1.5';

  return (
    <button
      type="button"
      onClick={(e) => void handleClick(e)}
      aria-label={`${label} jadwal kereta`}
      title={`${label} jadwal kereta`}
      className={`inline-flex items-center justify-center font-semibold whitespace-nowrap transition-colors ${baseSize} ${
        fullWidth ? 'w-full' : ''
      } ${
        copied
          ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300'
          : 'border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 hover:text-neutral-950 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:border-neutral-500 dark:hover:text-white'
      } ${className}`}
    >
      {copied ? (
        <Check className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
      ) : (
        <Share2 className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
      )}
      <span className={hideLabelOnMobile ? 'hidden sm:inline' : ''}>
        {copied ? copiedLabel : label}
      </span>
    </button>
  );
}
