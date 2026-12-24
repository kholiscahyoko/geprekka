import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  Compass,
  Maximize2,
  Radio,
  Trash2,
} from 'lucide-react';
import { KRL_LINES, hasStationCarGuide } from '../data/krlData';
import { FollowedTrain } from '../types/krl';
import { getFollowedTrainSnapshot } from '../utils/followedTrainLifecycle';
import { getNotificationPermission, loadNotifPrefs } from '../utils/pwaNotifications';
import {
  ShareOutcome,
  ShareTrainPayload,
  buildFollowedTrainSharePayload,
} from '../utils/shareTrain';
import { LineMarker } from './GeprekMeter';
import { ShareTrainButton } from './ShareTrainButton';

interface FollowedTrainHomePanelProps {
  train: FollowedTrain;
  onOpenTracker: () => void;
  onStopFollowing: () => void;
  onOpenCarGuide: (stationId: string) => void;
  onShareResult?: (outcome: ShareOutcome, payload: ShareTrainPayload) => void;
}

function formatCountdownShort(diffMinutes: number): string {
  const totalSec = Math.max(0, Math.round(diffMinutes * 60));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}j ${pad(mins)}m`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function FollowedTrainHomePanel({
  train,
  onOpenTracker,
  onStopFollowing,
  onOpenCarGuide,
  onShareResult,
}: FollowedTrainHomePanelProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [train.id, train.followedAtMs]);

  const snapshot = getFollowedTrainSnapshot(train, nowMs);
  if (snapshot.isExpired) return null;

  const lineInfo = KRL_LINES[train.lineId];
  const hasExitCarGuide = hasStationCarGuide(train.alightStationId);
  const pushEnabled =
    getNotificationPermission() === 'granted' &&
    (loadNotifPrefs().alightAlert || loadNotifPrefs().departureAlert);

  return (
    <section
      aria-label="Kereta yang Anda Ikuti"
      className={`overflow-hidden rounded-2xl border bg-white shadow-xs transition-colors dark:bg-[#15181E] ${
        snapshot.isArrived
          ? 'border-emerald-300 dark:border-emerald-800/80'
          : 'border-[#D92B2B]/35 dark:border-[#D92B2B]/40'
      }`}
    >
      {/* Top Progress Hairline */}
      <div className="h-1.5 w-full bg-neutral-100 dark:bg-neutral-800">
        <div
          className={`h-full transition-all duration-500 ${
            snapshot.isArrived
              ? 'bg-emerald-500'
              : snapshot.status === 'enroute'
                ? 'bg-emerald-500'
                : 'bg-[#D92B2B]'
          }`}
          style={{ width: `${snapshot.status === 'waiting' ? 8 : snapshot.percentToAlight}%` }}
        />
      </div>

      <div className="p-4 sm:p-5">
        {/* Panel Title Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {snapshot.isArrived ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Radio className="h-4 w-4 shrink-0 text-[#D92B2B]" />
            )}
            <h2 className="text-xs font-extrabold tracking-wide uppercase text-neutral-900 dark:text-white">
              Kereta yang Anda Ikuti
            </h2>
            {pushEnabled && !snapshot.isArrived && (
              <span className="hidden items-center gap-1 text-[11px] font-medium text-emerald-700 sm:inline-flex dark:text-emerald-400">
                <span aria-hidden="true">·</span>
                <BellRing className="h-3 w-3" />
                <span>Notifikasi aktif</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenTracker}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>{snapshot.isArrived ? 'Detail Perjalanan' : 'Buka Pelacak'}</span>
            </button>
            <ShareTrainButton
              getPayload={() => buildFollowedTrainSharePayload(train, nowMs)}
              onShareResult={onShareResult}
              hideLabelOnMobile
              className="min-h-[36px] bg-neutral-50 px-2.5 py-1.5"
            />
            <button
              type="button"
              onClick={onStopFollowing}
              aria-label="Hapus kereta yang diikuti"
              title="Hapus kereta yang diikuti"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs font-semibold text-neutral-600 whitespace-nowrap transition-colors hover:border-red-300 hover:bg-red-50 hover:text-[#D92B2B] dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-300 dark:hover:border-red-800 dark:hover:bg-red-950/30 dark:hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Hapus</span>
            </button>
          </div>
        </div>

        {/* Arrived Banner ("Kereta Anda sudah tiba di tujuan") */}
        {snapshot.isArrived && (
          <div
            role="status"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/40"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                  Kereta Anda sudah tiba di tujuan
                </div>
                <p className="mt-0.5 text-[11px] text-emerald-800/90 dark:text-emerald-300/90">
                  Disimpan hingga{' '}
                  <span className="font-mono font-semibold">{snapshot.expiresAtFormattedWib} WIB</span> (2 jam setelah tiba)
                </p>
              </div>
            </div>
            {hasExitCarGuide && (
              <button
                type="button"
                onClick={() => onOpenCarGuide(train.alightStationId)}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-emerald-800"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Cek Gerbong Keluar</span>
              </button>
            )}
          </div>
        )}

        {/* Main Train Summary Row */}
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={onOpenTracker}
            className="flex min-w-0 flex-1 items-center gap-3 text-left group"
          >
            <LineMarker lineId={train.lineId} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-mono text-base font-extrabold tracking-tight text-neutral-950 group-hover:text-[#D92B2B] dark:text-white">
                  {train.kaNumber}
                </span>
                <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                  {lineInfo?.shortName ?? train.lineId}
                </span>
                <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">
                  ·
                </span>
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  {train.platform}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-neutral-700 dark:text-neutral-300">
                <span className="font-semibold">{train.originName}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                <span className="font-bold text-[#D92B2B]">{snapshot.alightStationName}</span>
                <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                  ({snapshot.departureTimeFormatted}–{snapshot.alightTimeFormatted} WIB)
                </span>
              </div>
            </div>
          </button>

          {/* Live Status Metric */}
          {!snapshot.isArrived && (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-neutral-200/80 bg-neutral-50/80 px-3.5 py-2 sm:justify-end sm:text-right dark:border-neutral-800 dark:bg-[#101318]">
              {snapshot.status === 'waiting' ? (
                <>
                  <div className="text-xs text-neutral-500 sm:hidden dark:text-neutral-400">
                    Menunggu keberangkatan
                  </div>
                  <div className="flex items-center gap-1 font-mono text-sm font-extrabold tabular-nums text-[#D92B2B] sm:justify-end">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Berangkat {formatCountdownShort(snapshot.minutesToDeparture)}</span>
                  </div>
                </>
              ) : (
                <div className="min-w-0 text-left sm:text-right">
                  {snapshot.nextStopName !== snapshot.alightStationName && (
                    <div className="truncate text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      Berikutnya: {snapshot.nextStopName}
                    </div>
                  )}
                  <div
                    className={`font-mono tabular-nums ${
                      snapshot.nextStopName === snapshot.alightStationName
                        ? 'text-xs font-bold text-emerald-700 dark:text-emerald-400'
                        : 'mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {snapshot.stopsRemainingToAlight} stasiun lagi · ±{formatCountdownShort(snapshot.minutesToAlight)}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
