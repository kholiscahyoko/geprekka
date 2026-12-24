import { useMemo, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { STATIONS, STATION_BY_ID } from '../data/krlData';
import { LineId } from '../types/krl';
import { LineMarker } from './GeprekMeter';

interface StationSelectProps {
  label: string;
  value: string;
  onChange: (stationId: string) => void;
  filterLine?: LineId | 'ALL';
  excludeStationId?: string;
}

export function StationSelect({
  label,
  value,
  onChange,
  filterLine = 'ALL',
  excludeStationId,
}: StationSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = STATION_BY_ID[value];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const candidates = STATIONS.filter((st) => {
      const effectiveId = st.redirectToStationId ?? st.id;
      if (excludeStationId && (st.id === excludeStationId || effectiveId === excludeStationId)) {
        return false;
      }
      if (filterLine !== 'ALL' && !st.lines.includes(filterLine)) return false;
      // Hide integrated-gate redirect entries when browsing without a search query
      if (!q) return !st.redirectToStationId;
      return (
        st.code.toLowerCase().includes(q) ||
        st.name.toLowerCase().includes(q) ||
        (st.aliases ?? []).some((a) => a.toLowerCase().includes(q)) ||
        st.city.toLowerCase().includes(q)
      );
    });

    if (!q) return candidates;

    const getMatchRank = (st: (typeof STATIONS)[number]): number => {
      const code = st.code.toLowerCase();
      const name = st.name.toLowerCase();
      const aliases = (st.aliases ?? []).map((a) => a.toLowerCase());
      const city = st.city.toLowerCase();
      // Slightly deprioritize redirected gate entries so the active boarding station (e.g. BNI City) appears first
      const redirectOffset = st.redirectToStationId ? 2.6 : 0;

      // Priority 1: Station code
      if (code === q) return 0 + redirectOffset;
      if (code.startsWith(q)) return 1 + redirectOffset;
      if (code.includes(q)) return 2 + redirectOffset;

      // Priority 2: Station name & official/former aliases (e.g. BNI City / Sudirman Baru / Karet)
      if (name === q) return 3 + redirectOffset;
      if (aliases.some((a) => a === q)) return 3.5 + redirectOffset;
      if (name.startsWith(q)) return 4 + redirectOffset;
      if (aliases.some((a) => a.startsWith(q))) return 4.5 + redirectOffset;
      if (name.split(/\s+/).some((word) => word.startsWith(q))) return 5 + redirectOffset;
      if (aliases.some((a) => a.split(/\s+/).some((word) => word.startsWith(q)))) return 5.5 + redirectOffset;
      if (name.includes(q)) return 6 + redirectOffset;
      if (aliases.some((a) => a.includes(q))) return 6.5 + redirectOffset;

      // Priority 3: City / Regency
      if (city.startsWith(q)) return 7 + redirectOffset;
      return 8 + redirectOffset;
    };

    return [...candidates].sort((a, b) => {
      const rankDiff = getMatchRank(a) - getMatchRank(b);
      if (rankDiff !== 0) return rankDiff;
      const lenDiff = a.name.length - b.name.length;
      if (lenDiff !== 0) return lenDiff;
      return a.name.localeCompare(b.name, 'id');
    });
  }, [query, filterLine, excludeStationId]);

  return (
    <div className="relative flex-1 min-w-0">
      <button
        type="button"
        onClick={() => {
          setQuery('');
          setOpen(true);
        }}
        className="group flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-left transition-colors hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D92B2B] dark:border-neutral-800 dark:bg-[#15181E] dark:hover:border-neutral-600"
      >
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {label}
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            {selected && (
              <span className="inline-flex shrink-0 items-center gap-1">
                {selected.lines.map((l) => (
                  <LineMarker key={l} lineId={l} size="sm" />
                ))}
              </span>
            )}
            <span className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {selected?.name ?? 'Pilih stasiun'}
            </span>
            {selected && (
              <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400 shrink-0">
                {selected.code}
              </span>
            )}
          </div>
        </div>
        <ChevronDown className="h-4 w-4 shrink-0 text-neutral-400 transition-transform group-hover:text-neutral-700 dark:group-hover:text-neutral-200" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl dark:border dark:border-neutral-800 dark:bg-[#15181E]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto my-2.5 h-1.5 w-10 rounded-full bg-neutral-200 sm:hidden dark:bg-neutral-700" />
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
              <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                Pilih {label}
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup daftar stasiun"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-neutral-200 px-5 py-3 dark:border-neutral-800">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama stasiun, kode (MRI, SUD, DPB), atau kota..."
                  className="h-11 w-full rounded-xl border border-neutral-200 bg-neutral-50 pr-4 pl-10 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#D92B2B] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-100 dark:focus:bg-[#15181E]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/80">
              {filtered.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  Stasiun tidak ditemukan. Coba kata kunci lain seperti Manggarai, Bogor, atau Sudirman.
                </div>
              ) : (
                filtered.map((st) => {
                  const targetStationId = st.redirectToStationId ?? st.id;
                  const isActive = targetStationId === value && !st.redirectToStationId;
                  const targetStationName = st.redirectToStationId
                    ? STATION_BY_ID[st.redirectToStationId]?.name
                    : null;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        onChange(targetStationId);
                        setOpen(false);
                      }}
                      className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors ${
                        isActive
                          ? 'bg-red-50/70 dark:bg-red-950/25'
                          : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                            {st.name}
                          </span>
                          <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
                            {st.code}
                          </span>
                          {st.isTransferHub && (
                            <span className="text-xs font-medium text-[#D92B2B] dark:text-red-400">
                              · Transit
                            </span>
                          )}
                          {targetStationName && (
                            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              · Akses via {targetStationName}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                          {st.accessNote
                            ? `${st.accessNote} · `
                            : st.aliases && st.aliases.length > 0
                              ? `${st.aliases.join(', ')} · `
                              : ''}
                          {st.city} · {st.platformsCount} peron
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {st.lines.map((l) => (
                          <LineMarker key={l} lineId={l} />
                        ))}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
