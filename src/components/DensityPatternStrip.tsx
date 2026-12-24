import { useEffect, useMemo, useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { GEPREK_META, STATION_BY_ID } from '../data/krlData';
import { LineId } from '../types/krl';
import {
  CommuteDayType,
  DensityTimeBucketId,
  detectJakartaDayType,
  getDailyDensityCurve,
  getDensityTimeBucket,
} from '../utils/densityMatrixEngine';
import { LineMarker } from './GeprekMeter';

interface DensityPatternStripProps {
  lineId: LineId;
  stationId: string;
  towardStationId?: string;
  activeMinutesWib: number;
}

const BAR_HEIGHT_BY_LEVEL: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'h-3',
  2: 'h-5',
  3: 'h-7',
  4: 'h-10',
  5: 'h-12',
};

export function DensityPatternStrip({
  lineId,
  stationId,
  towardStationId,
  activeMinutesWib,
}: DensityPatternStripProps) {
  const [dayType, setDayType] = useState<CommuteDayType>(() => detectJakartaDayType());
  const [selectedBucketId, setSelectedBucketId] = useState<DensityTimeBucketId | null>(null);
  const [expanded, setExpanded] = useState<boolean>(true);

  const currentBucket = useMemo(
    () => getDensityTimeBucket(activeMinutesWib),
    [activeMinutesWib]
  );

  // Reset manual bucket selection when route/station changes
  useEffect(() => {
    setSelectedBucketId(null);
  }, [lineId, stationId, towardStationId]);

  const curve = useMemo(
    () =>
      getDailyDensityCurve({
        lineId,
        stationId,
        towardStationId,
        dayType,
      }),
    [lineId, stationId, towardStationId, dayType]
  );

  const focusedSlot = useMemo(() => {
    const targetId = selectedBucketId ?? currentBucket.id;
    return curve.find((slot) => slot.bucket.id === targetId) ?? curve[0];
  }, [curve, selectedBucketId, currentBucket.id]);

  const stationName = STATION_BY_ID[stationId]?.name ?? stationId;
  const focusedMeta = focusedSlot ? GEPREK_META[focusedSlot.resolution.level] : GEPREK_META[2];
  const isViewingCurrent = !selectedBucketId || selectedBucketId === currentBucket.id;

  return (
    <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15181E]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <BarChart3 className="h-4 w-4 shrink-0 text-[#D92B2B]" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className="text-sm font-bold text-neutral-950 dark:text-white">
                Pola Kepadatan Harian (5 Level)
              </h2>
              <LineMarker lineId={lineId} size="sm" />
            </div>
            <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
              Stasiun {stationName} · {focusedSlot?.resolution.directionLabel}
            </p>
          </div>
          <span className="ml-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-neutral-400 sm:hidden">
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>

        {/* Weekday / Weekend Switcher */}
        <div
          className="inline-flex items-center gap-0.5 rounded-lg bg-neutral-100 p-0.5 dark:bg-[#0D0F12]"
          role="group"
          aria-label="Pilih tipe hari pola kepadatan"
        >
          <button
            type="button"
            onClick={() => setDayType('WEEKDAY')}
            className={`min-h-[30px] rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              dayType === 'WEEKDAY'
                ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1E222A] dark:text-white'
                : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
            }`}
          >
            Hari Kerja
          </button>
          <button
            type="button"
            onClick={() => setDayType('WEEKEND')}
            className={`min-h-[30px] rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              dayType === 'WEEKEND'
                ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1E222A] dark:text-white'
                : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
            }`}
          >
            Akhir Pekan
          </button>
        </div>
      </div>

      {expanded && focusedSlot && (
        <div className="px-5 py-4 space-y-3.5">
          {/* Interactive 11-Window Operational Histogram (04:00 - 24:00 WIB) */}
          <div
            className="grid grid-cols-11 gap-1 sm:gap-1.5"
            role="listbox"
            aria-label="Pilih jam operasional untuk melihat estimasi kepadatan"
          >
            {curve.map(({ bucket, resolution }) => {
              const meta = GEPREK_META[resolution.level];
              const isSelected = focusedSlot.bucket.id === bucket.id;
              const isNowBucket = currentBucket.id === bucket.id;

              return (
                <button
                  key={bucket.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => setSelectedBucketId(bucket.id)}
                  title={`${bucket.label} WIB · ${resolution.label} (${resolution.loadPercent})`}
                  className={`group flex flex-col items-center justify-end rounded-lg px-0.5 pt-2 pb-1.5 transition-colors ${
                    isSelected
                      ? 'bg-neutral-100 ring-1 ring-neutral-900/20 dark:bg-[#0D0F12] dark:ring-white/25'
                      : 'hover:bg-neutral-50 dark:hover:bg-[#101318]'
                  }`}
                >
                  {/* Level digit above bar */}
                  <span
                    className={`mb-1 font-mono text-[10px] font-bold tabular-nums ${
                      isSelected ? meta.colorClass : 'text-neutral-400 dark:text-neutral-500'
                    }`}
                  >
                    {resolution.level}
                  </span>

                  {/* Bar track */}
                  <div className="flex h-12 w-full items-end justify-center">
                    <span
                      className={`w-full max-w-[20px] rounded-t-md transition-all ${
                        BAR_HEIGHT_BY_LEVEL[resolution.level]
                      } ${isSelected ? 'opacity-100' : 'opacity-75 group-hover:opacity-95'}`}
                      style={{ backgroundColor: meta.barColor }}
                    />
                  </div>

                  {/* Start hour label */}
                  <span
                    className={`mt-1.5 font-mono text-[9px] tabular-nums tracking-tight sm:text-[10px] ${
                      isNowBucket
                        ? 'font-bold text-[#D92B2B]'
                        : isSelected
                          ? 'font-bold text-neutral-900 dark:text-white'
                          : 'text-neutral-400 dark:text-neutral-500'
                    }`}
                  >
                    {bucket.shortLabel.slice(0, 2)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Focused Time Bucket Details */}
          <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/80 px-3.5 py-3 dark:border-neutral-800 dark:bg-[#0D0F12]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-mono text-xs font-bold tabular-nums text-neutral-950 dark:text-white">
                  {focusedSlot.bucket.label} WIB
                </span>
                {isViewingCurrent && (
                  <span className="text-[11px] font-semibold text-[#D92B2B]">
                    · Jendela waktu aktif
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className={focusedMeta.colorClass}>
                  {focusedMeta.emoji} {focusedSlot.resolution.label}
                </span>
                <span className="font-mono text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  ({focusedSlot.resolution.loadPercent})
                </span>
              </div>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-700 dark:text-neutral-300">
              <span className="font-semibold">{focusedSlot.resolution.seatChance}.</span>
              <span className="text-neutral-500 dark:text-neutral-400">
                {focusedSlot.resolution.advice}
              </span>
            </div>

            {focusedSlot.resolution.stationNote && (
              <div className="mt-2 flex items-start gap-1.5 border-t border-neutral-200/70 pt-2 text-[11px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-400" />
                <span>
                  <strong className="font-semibold text-neutral-700 dark:text-neutral-300">
                    Catatan {stationName}:
                  </strong>{' '}
                  {focusedSlot.resolution.stationNote}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
