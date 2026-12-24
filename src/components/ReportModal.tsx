import { FormEvent, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { GEPREK_META, KRL_LINES, STATION_BY_ID } from '../data/krlData';
import { CrowdReport, GeprekLevel, LineId, QuickTag, TrainDeparture } from '../types/krl';
import { ChickenMascot } from './ChickenMascot';
import { GeprekMeter, LineMarker } from './GeprekMeter';

const QUICK_TAGS: QuickTag[] = [
  'AC Dingin',
  'AC Panas',
  'Tertahan Sinyal',
  'Antre Peron Panjang',
  'Gerbong Tengah Kosong',
  'Pintu Padat',
  'Lancar Jaya',
];

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  defaultTrain?: TrainDeparture | null;
  defaultStationId: string;
  defaultLineId: LineId;
  onSubmitReport: (report: Omit<CrowdReport, 'id' | 'timestampMs' | 'minutesAgo' | 'helpfulCount'>) => void;
}

export function ReportModal({
  open,
  onClose,
  defaultTrain,
  defaultStationId,
  defaultLineId,
  onSubmitReport,
}: ReportModalProps) {
  const [geprekLevel, setGeprekLevel] = useState<GeprekLevel>(defaultTrain?.geprekLevel ?? 3);
  const [selectedTags, setSelectedTags] = useState<QuickTag[]>(['AC Dingin']);
  const [carNumber, setCarNumber] = useState<string>('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) {
      setGeprekLevel(defaultTrain?.geprekLevel ?? 3);
      setSelectedTags(['AC Dingin']);
      setCarNumber('');
      setNote('');
    }
  }, [open, defaultTrain]);

  if (!open) return null;

  const lineId = defaultTrain?.lineId ?? defaultLineId;
  const station = STATION_BY_ID[defaultTrain?.originStationId ?? defaultStationId];
  const kaNumber = defaultTrain?.kaNumber ?? `KA ${lineId === 'B' ? '1142' : lineId === 'C' ? '5044' : '1680'}`;
  const destinationName = defaultTrain?.destinationName ?? KRL_LINES[lineId].routeLabel;

  const toggleTag = (tag: QuickTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitReport({
      kaNumber,
      lineId,
      stationId: station?.id ?? defaultStationId,
      stationName: station?.name ?? 'Stasiun KRL',
      destinationName,
      geprekLevel,
      tags: selectedTags.length > 0 ? selectedTags : ['Lancar Jaya'],
      note:
        note.trim() ||
        `${GEPREK_META[geprekLevel].shortLabel} terpantau di ${station?.name ?? 'stasiun'}.`,
      carNumber: carNumber ? Number(carNumber) : undefined,
      isUserSubmitted: true,
    });
    onClose();
  };

  const levels: GeprekLevel[] = [1, 2, 3, 4, 5];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl dark:border dark:border-neutral-800 dark:bg-[#15181E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto my-2.5 h-1.5 w-10 rounded-full bg-neutral-200 sm:hidden dark:bg-neutral-700" />
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <div>
            <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
              Lapor Kondisi Geprek
            </h2>
            <div className="mt-1 flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <LineMarker lineId={lineId} />
              <span className="font-mono font-medium text-neutral-800 dark:text-neutral-200">
                {kaNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span>{station?.name} → {destinationName}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form laporan"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div>
            <label className="block text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Seberapa geprek gerbong saat ini?
            </label>
            <div className="mt-2.5 grid grid-cols-5 gap-2">
              {levels.map((lvl) => {
                const active = geprekLevel === lvl;
                const meta = GEPREK_META[lvl];
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setGeprekLevel(lvl)}
                    className={`flex min-h-[66px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1.5 py-2 text-center transition-all ${
                      active
                        ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-800 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-200'
                    }`}
                  >
                    <span className="text-lg leading-none" aria-hidden="true">
                      {meta.emoji}
                    </span>
                    <span className="font-mono text-xs font-bold">Lv.{lvl}</span>
                    <span className="line-clamp-1 text-[10px] font-medium opacity-85">
                      {meta.shortLabel.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-3.5 rounded-xl border border-neutral-100 bg-neutral-50/80 px-3.5 py-3 dark:border-neutral-800 dark:bg-[#0D0F12]">
              <ChickenMascot geprekLevel={geprekLevel} size="md" />
              <div className="min-w-0 flex-1">
                <GeprekMeter
                  level={geprekLevel}
                  showDescription
                  lineId={lineId}
                  targetStationName={defaultTrain?.destinationName}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Kondisi cepat (pilih satu atau lebih)
            </label>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {QUICK_TAGS.map((tag) => {
                const selected = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      selected
                        ? 'border-[#D92B2B] bg-[#D92B2B] text-white'
                        : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-300'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="car-number"
                className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
              >
                Nomor gerbong (opsional)
              </label>
              <select
                id="car-number"
                value={carNumber}
                onChange={(e) => setCarNumber(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-900 focus:border-[#D92B2B] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-100"
              >
                <option value="">Semua gerbong</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                  <option key={n} value={n}>
                    Gerbong {n} {n === 1 ? '(KKW)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="crowd-note"
                className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
              >
                Catatan singkat untuk anker lain
              </label>
              <input
                id="crowd-note"
                type="text"
                maxLength={140}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Mis. Gerbong 4 masih lega, AC dingin banget"
                className="mt-1.5 h-11 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#D92B2B] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-[#D92B2B] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#B91C1C] active:scale-[0.98]"
            >
              Kirim Laporan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
