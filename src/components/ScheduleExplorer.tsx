import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Radio,
  Repeat2,
  Search,
  TrainFront,
} from 'lucide-react';
import { KRL_LINES, LINE_SEQUENCES, STATION_BY_ID } from '../data/krlData';
import {
  ShioriStationTimetableEntry,
  ShioriTripsApiResult,
  TrainScheduleResult,
  TrainSearchSuggestion,
  extractHHMM,
  fetchShioriStationTimetable,
  fetchShioriTrainByNumber,
  fetchShioriTrips,
  isoToMinutesWib,
  parseShioriLineId,
  pickKciJourney,
} from '../services/shioriApi';
import { CrowdReport, GeprekLevel, LineId, TrainDeparture } from '../types/krl';
import { resolveDensityPattern } from '../utils/densityMatrixEngine';
import {
  computeRouteSummary,
  getDeparturesForStation,
} from '../utils/scheduleEngine';
import { ShareOutcome, ShareTrainPayload } from '../utils/shareTrain';
import { DataSourceInfoButton } from './DataSourceInfoButton';
import { GeprekMeter, LineMarker } from './GeprekMeter';
import { ShareTrainButton } from './ShareTrainButton';
import { StationSelect } from './StationSelect';

interface ScheduleExplorerProps {
  nowMinutes: number;
  crowdReports: CrowdReport[];
  onOpenReportForTrain: (train: TrainDeparture) => void;
  followedKaNumber: string | null;
  onFollowTrain: (
    train: TrainDeparture,
    alightStationId?: string,
    arrivalMinutesOverride?: number
  ) => void;
  onJumpToTransit: (originId: string, destId: string) => void;
  onShareResult?: (outcome: ShareOutcome, payload: ShareTrainPayload) => void;
}

type ExplorerTab = 'route' | 'station' | 'train';
type TimeWindowKey = 'all' | 'now' | 'morning' | 'midday' | 'evening' | 'night';

const TIME_WINDOWS: { key: TimeWindowKey; label: string; start?: number; end?: number }[] = [
  { key: 'all', label: 'Seharian', start: 0, end: 1440 },
  { key: 'now', label: 'Mulai Sekarang' },
  { key: 'morning', label: 'Pagi 04–10', start: 4 * 60, end: 10 * 60 },
  { key: 'midday', label: 'Siang 10–15', start: 10 * 60, end: 15 * 60 },
  { key: 'evening', label: 'Sore 15–20', start: 15 * 60, end: 20 * 60 },
  { key: 'night', label: 'Malam 20–24', start: 20 * 60, end: 24 * 60 },
];

const ROUTE_PRESETS: { label: string; from: string; to: string }[] = [
  { label: 'Kebayoran → Tigaraksa', from: 'KBY', to: 'TGS' },
  { label: 'Tanah Abang → Serpong', from: 'THB', to: 'SRP' },
  { label: 'Depok Baru → Jakarta Kota', from: 'DPB', to: 'JAKK' },
  { label: 'Bekasi → Sudirman', from: 'BKS', to: 'SUD' },
];

const TRAIN_NUMBER_PRESETS: { number: string; label: string }[] = [
  { number: '1001', label: 'KA 1001 · Bogor' },
  { number: '1131', label: 'KA 1131 · Bogor' },
  { number: '1789', label: 'KA 1789 · Rangkas' },
  { number: '6080', label: 'KA 6080 · Cikarang' },
  { number: '1901', label: 'KA 1901 · Tangerang' },
];

function quickGeprek(
  depMinutes: number,
  lineId: LineId,
  stationId: string,
  towardStationId?: string
): GeprekLevel {
  return resolveDensityPattern({
    lineId,
    stationId,
    towardStationId,
    minutesWib: depMinutes,
  }).level;
}

/** Resolve boundFor text (e.g. "Manggarai", "Nambo", "Kampung Bandan") to a station ID & sequence index on a line */
function resolveBoundForOnLine(
  lineId: LineId,
  boundFor: string
): { stationId: string | null; index: number | null } {
  const seq = LINE_SEQUENCES[lineId];
  const norm = boundFor
    .toLowerCase()
    .replace(/^stasiun\s+/i, '')
    .trim();

  if (!norm) return { stationId: null, index: null };

  // Special branch/loop cases not directly in the main sequence array
  if (lineId === 'B' && (norm.includes('nambo') || norm.includes('cibinong') || norm.includes('pondok rajeg'))) {
    // South of Citayam (same direction as Bogor)
    return { stationId: 'BOO', index: seq.length };
  }
  if (
    lineId === 'C' &&
    (norm.includes('pasar senen') ||
      norm.includes('kemayoran') ||
      norm.includes('rajawali') ||
      norm.includes('kramat') ||
      norm.includes('gang sentiong') ||
      norm.includes('pondok jati'))
  ) {
    return { stationId: 'KPB', index: seq.length - 1 };
  }

  // Direct exact match against station names in sequence
  for (let i = 0; i < seq.length; i++) {
    const id = seq[i];
    const st = STATION_BY_ID[id];
    if (!st) continue;
    const stName = st.name.toLowerCase();
    if (stName === norm || id.toLowerCase() === norm) {
      return { stationId: id, index: i };
    }
  }

  // Partial/alias match (e.g. "BNI City" / "Sudirman Baru", "Tanjung Priok" / "Tj. Priok")
  for (let i = 0; i < seq.length; i++) {
    const id = seq[i];
    const st = STATION_BY_ID[id];
    if (!st) continue;
    const stName = st.name.toLowerCase();
    if (stName.includes(norm) || norm.includes(stName)) {
      return { stationId: id, index: i };
    }
  }

  return { stationId: null, index: null };
}

/** Check whether a timetable entry at selectedStationId travels in the chosen validDirection */
function matchesStationDirection(
  lineId: LineId,
  selectedStationId: string,
  validDirection: string,
  boundFor: string
): boolean {
  const seq = LINE_SEQUENCES[lineId];
  const curIdx = seq.indexOf(selectedStationId);
  const targetIdx = seq.indexOf(validDirection);
  if (curIdx === -1 || targetIdx === -1 || curIdx === targetIdx) return true;

  const { index: boundIdx } = resolveBoundForOnLine(lineId, boundFor);
  if (boundIdx === null) return true;

  // Train terminates at this exact station — not departing further along the line
  if (boundIdx === curIdx) return false;

  if (targetIdx > curIdx) {
    return boundIdx > curIdx;
  }
  return boundIdx < curIdx;
}

export function ScheduleExplorer({
  nowMinutes,
  crowdReports,
  onOpenReportForTrain,
  followedKaNumber,
  onFollowTrain,
  onJumpToTransit,
  onShareResult,
}: ScheduleExplorerProps) {
  const [explorerTab, setExplorerTab] = useState<ExplorerTab>('route');

  // Route Arrival & Departure mode (defaults to Kebayoran -> Tigaraksa)
  const [routeFrom, setRouteFrom] = useState<string>('KBY');
  const [routeTo, setRouteTo] = useState<string>('TGS');
  const [routeWindow, setRouteWindow] = useState<TimeWindowKey>('all');
  const [shioriRoute, setShioriRoute] = useState<ShioriTripsApiResult | null>(null);
  const [loadingRoute, setLoadingRoute] = useState<boolean>(false);
  const [showLiveStops, setShowLiveStops] = useState<boolean>(true);
  const [expandedTransitIdx, setExpandedTransitIdx] = useState<number | null>(0);

  // Single-station timetable mode
  const [selectedLine, setSelectedLine] = useState<LineId>('R');
  const [selectedStationId, setSelectedStationId] = useState<string>('KBY');
  const [directionIndex, setDirectionIndex] = useState<0 | 1>(1);
  const [stationWindow, setStationWindow] = useState<TimeWindowKey>('now');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [stationApiList, setStationApiList] = useState<ShioriStationTimetableEntry[] | null>(null);

  // Train-number lookup & tracking mode
  const [trainQuery, setTrainQuery] = useState<string>('1001');
  const [loadingTrain, setLoadingTrain] = useState<boolean>(false);
  const [trainResult, setTrainResult] = useState<TrainScheduleResult | null>(null);
  const [trainError, setTrainError] = useState<string | null>(null);
  const [trainSuggestions, setTrainSuggestions] = useState<TrainSearchSuggestion[]>([]);
  const [trainBoardIdx, setTrainBoardIdx] = useState<number>(0);
  const [trainAlightIdx, setTrainAlightIdx] = useState<number>(0);
  const trainAbortRef = useRef<AbortController | null>(null);

  const performTrainLookup = useCallback((rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      setTrainResult(null);
      setTrainError('Masukkan nomor kereta terlebih dahulu (contoh: 1001, 1789, 6080).');
      setTrainSuggestions([]);
      return;
    }

    if (trainAbortRef.current) {
      trainAbortRef.current.abort();
    }
    const controller = new AbortController();
    trainAbortRef.current = controller;

    setLoadingTrain(true);
    setTrainError(null);
    setTrainSuggestions([]);

    fetchShioriTrainByNumber(trimmed, controller.signal).then((resp) => {
      if (controller.signal.aborted) return;
      setLoadingTrain(false);
      if (resp.train) {
        setTrainResult(resp.train);
        setTrainError(null);
        setTrainSuggestions([]);
        setTrainBoardIdx(0);
        setTrainAlightIdx(Math.max(0, resp.train.stops.length - 1));
      } else {
        setTrainResult(null);
        setTrainError(resp.error ?? `Nomor kereta ${trimmed} tidak ditemukan.`);
        setTrainSuggestions(resp.suggestions ?? []);
      }
    });
  }, []);

  // Jump from any row (Route or Station view) straight into Cari Nomor KA
  const handleInspectTrainNumber = useCallback(
    (kaOrTripNumber: string) => {
      const clean = kaOrTripNumber.replace(/^KA\s*/i, '').trim();
      setExplorerTab('train');
      setTrainQuery(clean);
      performTrainLookup(clean);
    },
    [performTrainLookup]
  );

  // Auto-load initial train when user first switches to Cari Nomor KA tab
  useEffect(() => {
    if (explorerTab === 'train' && !trainResult && !loadingTrain && !trainError && trainQuery.trim()) {
      performTrainLookup(trainQuery);
    }
  }, [explorerTab, trainResult, loadingTrain, trainError, trainQuery, performTrainLookup]);

  useEffect(() => {
    return () => {
      trainAbortRef.current?.abort();
    };
  }, []);

  const handleTrainFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    performTrainLookup(trainQuery);
  };

  useEffect(() => {
    const controller = new AbortController();
    setLoadingRoute(true);
    setShioriRoute(null);
    setExpandedTransitIdx(0);
    fetchShioriTrips(routeFrom, routeTo, controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setShioriRoute(data);
        setLoadingRoute(false);
      }
    });
    return () => controller.abort();
  }, [routeFrom, routeTo]);

  useEffect(() => {
    if (explorerTab !== 'station') return;
    const controller = new AbortController();
    fetchShioriStationTimetable(selectedStationId, controller.signal).then((list) => {
      if (!controller.signal.aborted) {
        setStationApiList(list);
      }
    });
    return () => controller.abort();
  }, [explorerTab, selectedStationId]);

  const fallbackRouteSummary = useMemo(
    () => computeRouteSummary(routeFrom, routeTo),
    [routeFrom, routeTo]
  );

  const liveJourney = useMemo(
    () => pickKciJourney(shioriRoute?.journeys),
    [shioriRoute]
  );
  const liveRideLegs = useMemo(
    () => (liveJourney?.legs ?? []).filter((l) => l.type === 'RIDE'),
    [liveJourney]
  );
  const primaryLeg = liveRideLegs[0] ?? null;
  const isTransitJourney = liveJourney
    ? liveRideLegs.length >= 2
    : fallbackRouteSummary
      ? !fallbackRouteSummary.isDirect
      : false;
  const totalStopsCount =
    liveRideLegs.reduce((sum, leg) => sum + Math.max(0, (leg.stationCount ?? 1) - 1), 0) ||
    fallbackRouteSummary?.stopsCount ||
    0;

  // Filter full-day matched direct trips by time window
  const filteredDailyTrips = useMemo(() => {
    const all = shioriRoute?.fullDayDirectTrips ?? [];
    const win = TIME_WINDOWS.find((w) => w.key === routeWindow);
    return all.filter((item) => {
      if (routeWindow === 'now') return item.departureMinutes >= nowMinutes - 1;
      if (win?.start !== undefined && win?.end !== undefined) {
        return item.departureMinutes >= win.start && item.departureMinutes <= win.end;
      }
      return true;
    });
  }, [shioriRoute, routeWindow, nowMinutes]);

  const terminatingCount = useMemo(
    () => (shioriRoute?.fullDayDirectTrips ?? []).filter((t) => t.isTerminatingAtDest).length,
    [shioriRoute]
  );
  const throughCount = (shioriRoute?.fullDayDirectTrips?.length ?? 0) - terminatingCount;

  // Single-station timetable logic
  const lineInfo = KRL_LINES[selectedLine];
  const lineSeq = LINE_SEQUENCES[selectedLine];
  const towardStationId =
    directionIndex === 0 ? lineSeq[0] : lineSeq[lineSeq.length - 1];
  const validDirection =
    selectedStationId === towardStationId
      ? directionIndex === 0
        ? lineSeq[lineSeq.length - 1]
        : lineSeq[0]
      : towardStationId;

  const stationDepartures = useMemo(() => {
    const win = TIME_WINDOWS.find((w) => w.key === stationWindow);

    if (stationApiList && stationApiList.length > 0) {
      const filtered = stationApiList
        .filter((e) => e.lineCode.toUpperCase() === selectedLine)
        .filter((e) =>
          matchesStationDirection(selectedLine, selectedStationId, validDirection, e.boundFor)
        )
        .map((e, idx): TrainDeparture => {
          const [h, m] = e.estimatedDeparture.split(':').map(Number);
          const depMin = (h || 0) * 60 + (m || 0);
          const resolvedDest = resolveBoundForOnLine(selectedLine, e.boundFor);
          return {
            id: `api-st-${e.tripNumber}-${idx}`,
            kaNumber: `KA ${e.tripNumber}`,
            lineId: parseShioriLineId(e.lineCode),
            originStationId: selectedStationId,
            destinationStationId: resolvedDest.stationId ?? validDirection,
            destinationName: e.boundFor,
            departureMinutes: depMin,
            departureFormatted: e.estimatedDeparture.slice(0, 5),
            minutesAway: depMin - nowMinutes,
            platform: 'Peron 1/2',
            formation: selectedLine === 'B' ? 12 : 10,
            geprekLevel: quickGeprek(
              depMin,
              parseShioriLineId(e.lineCode),
              selectedStationId,
              resolvedDest.stationId ?? validDirection
            ),
            delayMinutes: 0,
            currentPositionText: `Tiba di ${e.boundFor} pukul ${e.estimatedArrival.slice(0, 5)} WIB`,
            acStatus: 'Dingin',
            reportCount: 3,
            stops: [],
          };
        })
        .filter((item) => {
          if (stationWindow === 'now') return item.departureMinutes >= nowMinutes - 1;
          if (win?.start !== undefined && win?.end !== undefined) {
            return item.departureMinutes >= win.start && item.departureMinutes <= win.end;
          }
          return true;
        })
        .sort((a, b) => a.departureMinutes - b.departureMinutes);

      if (filtered.length > 0) return filtered.slice(0, 40);
      // If real schedule was loaded for this station, do not fabricate opposite-direction synthetic fallback when time window simply has no departures left
      const hasLineEntries = stationApiList.some((e) => e.lineCode.toUpperCase() === selectedLine);
      if (hasLineEntries) return [];
    }

    return getDeparturesForStation({
      stationId: selectedStationId,
      lineId: selectedLine,
      towardStationId: validDirection,
      nowMinutes,
      count: 24,
      windowStartMinutes: stationWindow === 'all' ? 4 * 60 + 15 : win?.start,
      windowEndMinutes: win?.end,
      crowdReports,
    });
  }, [
    stationApiList,
    selectedLine,
    selectedStationId,
    validDirection,
    nowMinutes,
    stationWindow,
    crowdReports,
  ]);

  const handleSelectLine = (lineId: LineId) => {
    setSelectedLine(lineId);
    const seq = LINE_SEQUENCES[lineId];
    const defaultIdx = Math.min(Math.floor(seq.length / 2), seq.length - 1);
    setSelectedStationId(seq[defaultIdx]);
    setExpandedId(null);
  };

  const lineList: LineId[] = ['B', 'C', 'R', 'T', 'TP'];

  const totalFare = liveJourney?.totalFare ?? fallbackRouteSummary?.fareRp ?? 3000;
  const totalDistanceKm = liveJourney?.totalDistanceM
    ? Number((liveJourney.totalDistanceM / 1000).toFixed(1))
    : fallbackRouteSummary?.distanceKm ?? 0;

  return (
    <div className="space-y-6">
      {/* Mode Switcher Bar */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#15181E]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-xl font-extrabold tracking-tight text-neutral-950 dark:text-white">
                Jadwal Kedatangan & Keberangkatan
              </h1>
              <DataSourceInfoButton
                isOnlineSource={Boolean(
                  shioriRoute || (stationApiList && stationApiList.length > 0) || trainResult
                )}
                align="left"
              />
            </div>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Cek jam keberangkatan, estimasi tiba, atau lacak perjalanan berdasarkan nomor KA.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-neutral-100 p-1 self-start sm:self-auto dark:bg-[#0D0F12]">
            <button
              type="button"
              onClick={() => setExplorerTab('route')}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                explorerTab === 'route'
                  ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1E222A] dark:text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
              }`}
            >
              Rute Asal → Tujuan
            </button>
            <button
              type="button"
              onClick={() => setExplorerTab('station')}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                explorerTab === 'station'
                  ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1E222A] dark:text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
              }`}
            >
              Jadwal Per Stasiun
            </button>
            <button
              type="button"
              onClick={() => setExplorerTab('train')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                explorerTab === 'train'
                  ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1E222A] dark:text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              <span>Cari Nomor KA</span>
            </button>
          </div>
        </div>

        {explorerTab === 'route' ? (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {ROUTE_PRESETS.map((p) => {
                const active = routeFrom === p.from && routeTo === p.to;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setRouteFrom(p.from);
                      setRouteTo(p.to);
                    }}
                    className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-300'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <StationSelect
                label="Stasiun Keberangkatan"
                value={routeFrom}
                excludeStationId={routeTo}
                onChange={setRouteFrom}
              />
              <button
                type="button"
                onClick={() => {
                  const prevFrom = routeFrom;
                  setRouteFrom(routeTo);
                  setRouteTo(prevFrom);
                }}
                aria-label="Tukar stasiun asal dan tujuan"
                className="flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-xs font-semibold text-neutral-800 hover:border-neutral-400 sm:h-12 sm:w-12 sm:px-0 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200"
              >
                <ArrowLeftRight className="h-4 w-4" />
                <span className="sm:hidden">Tukar Arah</span>
              </button>
              <StationSelect
                label="Stasiun Kedatangan"
                value={routeTo}
                excludeStationId={routeFrom}
                onChange={setRouteTo}
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {TIME_WINDOWS.map((w) => (
                <button
                  key={w.key}
                  type="button"
                  onClick={() => setRouteWindow(w.key)}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    routeWindow === w.key
                      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                      : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-[#0D0F12] dark:text-neutral-400 dark:hover:bg-neutral-800'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>
        ) : explorerTab === 'station' ? (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {lineList.map((lid) => {
                const active = selectedLine === lid;
                return (
                  <button
                    key={lid}
                    type="button"
                    onClick={() => handleSelectLine(lid)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-300'
                    }`}
                  >
                    <LineMarker lineId={lid} size="sm" />
                    <span>{KRL_LINES[lid].name}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <StationSelect
                label={`Stasiun di ${lineInfo.name}`}
                value={selectedStationId}
                filterLine={selectedLine}
                onChange={(id) => {
                  setSelectedStationId(id);
                  setExpandedId(null);
                }}
              />

              <div className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-neutral-50 p-1.5 dark:border-neutral-800 dark:bg-[#0D0F12]">
                <div className="px-2 pt-0.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Arah Tujuan
                </div>
                <div className="mt-1 grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setDirectionIndex(0)}
                    className={`min-h-[34px] truncate rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      validDirection === lineSeq[0]
                        ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1E222A] dark:text-white'
                        : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
                    }`}
                  >
                    Ke {STATION_BY_ID[lineSeq[0]]?.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirectionIndex(1)}
                    className={`min-h-[34px] truncate rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      validDirection === lineSeq[lineSeq.length - 1]
                        ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1E222A] dark:text-white'
                        : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
                    }`}
                  >
                    Ke {STATION_BY_ID[lineSeq[lineSeq.length - 1]]?.name}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {TIME_WINDOWS.map((w) => (
                <button
                  key={w.key}
                  type="button"
                  onClick={() => setStationWindow(w.key)}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    stationWindow === w.key
                      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                      : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-[#0D0F12] dark:text-neutral-400 dark:hover:bg-neutral-800'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            <form onSubmit={handleTrainFormSubmit} className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={trainQuery}
                  onChange={(e) => setTrainQuery(e.target.value)}
                  placeholder="Masukkan nomor KA (contoh: 1001, 1789, 6080, 1901)"
                  inputMode="search"
                  autoComplete="off"
                  className="h-11 w-full rounded-xl border border-neutral-200 bg-neutral-50 pr-4 pl-10 font-mono text-sm font-semibold text-neutral-950 placeholder:font-sans placeholder:font-normal placeholder:text-neutral-400 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-white dark:focus:border-white dark:focus:bg-[#15181E]"
                />
              </div>
              <button
                type="submit"
                disabled={loadingTrain}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D92B2B] px-5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C] disabled:opacity-60"
              >
                <TrainFront className="h-4 w-4" />
                <span>{loadingTrain ? 'Mencari...' : 'Cek Jadwal KA'}</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                Contoh:
              </span>
              {TRAIN_NUMBER_PRESETS.map((preset) => {
                const active =
                  trainResult?.tripNumber === preset.number ||
                  trainQuery.replace(/^KA\s*/i, '').trim() === preset.number;
                return (
                  <button
                    key={preset.number}
                    type="button"
                    onClick={() => {
                      setTrainQuery(preset.number);
                      performTrainLookup(preset.number);
                    }}
                    className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {explorerTab === 'route' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left: Complete Matched Arrival & Departure Table */}
          <div className="space-y-6 lg:col-span-8">
            <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15181E]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
                <div>
                  <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                    {STATION_BY_ID[routeFrom]?.name ?? routeFrom} ({routeFrom}) → {STATION_BY_ID[routeTo]?.name ?? routeTo} ({routeTo})
                  </h2>
                  <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                    {loadingRoute
                      ? 'Memuat jadwal kereta...'
                      : shioriRoute && shioriRoute.fullDayDirectTrips.length > 0
                        ? `${shioriRoute.fullDayDirectTrips.length} kereta langsung per hari (${throughCount} kereta lintas + ${terminatingCount} berakhir di ${STATION_BY_ID[routeTo]?.name})`
                        : liveJourney
                          ? `${liveJourney.legs.filter((l) => l.type === 'RIDE').length} tahap perjalanan (dengan transit)`
                          : 'Menampilkan estimasi jadwal offline'}
                  </p>
                </div>
                <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
                  KCI-{routeFrom} / KCI-{routeTo}
                </span>
              </div>

              {loadingRoute ? (
                <div className="space-y-2 p-5">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className="h-12 w-full animate-pulse rounded-lg bg-neutral-100 dark:bg-neutral-800/70"
                    />
                  ))}
                </div>
              ) : filteredDailyTrips.length > 0 ? (
                <>
                  <div className="grid grid-cols-12 border-b border-neutral-200 bg-neutral-50/80 px-5 py-2.5 text-xs font-semibold text-neutral-500 dark:border-neutral-800 dark:bg-[#101318] dark:text-neutral-400">
                    <div className="col-span-3 sm:col-span-2">Berangkat</div>
                    <div className="col-span-3 sm:col-span-2">Tiba</div>
                    <div className="hidden sm:col-span-1 sm:block">Durasi</div>
                    <div className="col-span-4 sm:col-span-4">Nomor KA & Tujuan</div>
                    <div className="col-span-2 sm:col-span-3 text-right">Aksi</div>
                  </div>
                  <div className="max-h-[560px] divide-y divide-neutral-100 overflow-y-auto dark:divide-neutral-800/80">
                    {filteredDailyTrips.map((trip) => {
                      const isNextLive = primaryLeg?.tripId === trip.tripNumber;
                      const kaCode = `KA ${trip.tripNumber}`;
                      const isFollowed = followedKaNumber === kaCode;
                      return (
                        <div
                          key={`${trip.tripNumber}-${trip.departureTime}`}
                          className={`grid min-h-[54px] grid-cols-12 items-center gap-2 px-5 py-3 text-sm ${
                            isNextLive
                              ? 'bg-red-50/60 dark:bg-red-950/20'
                              : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                          }`}
                        >
                          <div className="col-span-3 font-mono font-bold tabular-nums text-neutral-950 sm:col-span-2 dark:text-white">
                            {trip.departureTime}
                          </div>
                          <div className="col-span-3 font-mono font-semibold tabular-nums text-neutral-800 sm:col-span-2 dark:text-neutral-200">
                            {trip.arrivalTime}
                          </div>
                          <div className="hidden font-mono text-xs tabular-nums text-neutral-500 sm:col-span-1 sm:block dark:text-neutral-400">
                            {trip.durationMinutes}m
                          </div>
                          <div className="col-span-4 min-w-0 sm:col-span-4">
                            <div className="flex items-center gap-1.5">
                              <LineMarker lineId={parseShioriLineId(trip.lineCode)} size="sm" />
                              <button
                                type="button"
                                onClick={() => handleInspectTrainNumber(trip.tripNumber)}
                                title={`Lihat seluruh jadwal pemberhentian ${kaCode}`}
                                className="font-mono text-xs font-semibold text-neutral-900 underline-offset-2 hover:text-[#D92B2B] hover:underline dark:text-neutral-100 dark:hover:text-red-400"
                              >
                                {kaCode}
                              </button>
                              <span className="truncate text-xs text-neutral-600 dark:text-neutral-300">
                                → {trip.boundFor}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                              {trip.isTerminatingAtDest
                                ? `Berakhir di ${STATION_BY_ID[routeTo]?.name ?? routeTo}`
                                : 'Kereta lintas'}
                              {isNextLive ? ' · Terdekat' : ''}
                            </div>
                          </div>
                          <div className="col-span-2 flex items-center justify-end gap-2 sm:col-span-3">
                            <div className="hidden min-w-0 xl:block">
                              <GeprekMeter
                                level={quickGeprek(
                                  trip.departureMinutes,
                                  parseShioriLineId(trip.lineCode),
                                  routeFrom,
                                  routeTo
                                )}
                                minimal
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const lid = parseShioriLineId(trip.lineCode);
                                const liveStops =
                                  isNextLive && primaryLeg?.stops && primaryLeg?.stopTimes
                                    ? primaryLeg.stops.map((st, idx) => ({
                                        stationId: st.id.replace('KCI-', ''),
                                        stationName: st.name,
                                        stationCode: st.id.replace('KCI-', ''),
                                        timeMinutes:
                                          trip.departureMinutes +
                                          Math.round(
                                            (idx / Math.max(1, primaryLeg.stops!.length - 1)) *
                                              trip.durationMinutes
                                          ),
                                        timeFormatted: extractHHMM(primaryLeg.stopTimes?.[idx]),
                                      }))
                                    : [];

                                onFollowTrain(
                                  {
                                    id: `tt-${trip.tripNumber}-${trip.departureTime}`,
                                    kaNumber: kaCode,
                                    lineId: lid,
                                    originStationId: routeFrom,
                                    destinationStationId: routeTo,
                                    destinationName: trip.boundFor,
                                    departureMinutes: trip.departureMinutes,
                                    departureFormatted: trip.departureTime,
                                    minutesAway: trip.departureMinutes - nowMinutes,
                                    platform: primaryLeg?.platformCode
                                      ? `Peron ${primaryLeg.platformCode}`
                                      : 'Peron 1',
                                    formation: lid === 'B' ? 12 : 10,
                                    geprekLevel: quickGeprek(
                                      trip.departureMinutes,
                                      lid,
                                      routeFrom,
                                      routeTo
                                    ),
                                    delayMinutes: 0,
                                    currentPositionText: '',
                                    acStatus: 'Dingin',
                                    reportCount: 3,
                                    stops: liveStops,
                                  },
                                  routeTo,
                                  trip.arrivalMinutes
                                );
                              }}
                              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                                isFollowed
                                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                                  : 'border border-neutral-200 bg-white text-neutral-800 hover:border-neutral-900 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200'
                              }`}
                            >
                              <Radio className="h-3 w-3" />
                              <span className="hidden sm:inline">
                                {isFollowed ? 'Diikuti' : 'Ikuti'}
                              </span>
                            </button>
                            <ShareTrainButton
                              compact
                              hideLabelOnMobile
                              getPayload={() => ({
                                kaNumber: kaCode,
                                lineId: parseShioriLineId(trip.lineCode),
                                originStationId: routeFrom,
                                originName: STATION_BY_ID[routeFrom]?.name ?? routeFrom,
                                destinationStationId: routeTo,
                                destinationName: STATION_BY_ID[routeTo]?.name ?? routeTo,
                                departureMinutes: trip.departureMinutes,
                                departureFormatted: trip.departureTime,
                                arrivalMinutes: trip.arrivalMinutes,
                                arrivalFormatted: trip.arrivalTime,
                                platform: primaryLeg?.platformCode
                                  ? `Peron ${primaryLeg.platformCode}`
                                  : undefined,
                              })}
                              onShareResult={onShareResult}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : liveJourney ? (
                <div className="space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                    <span>
                      Rute ini memerlukan transit. Ketuk jadwal untuk melihat rincian per kereta & panduan transit.
                    </span>
                    <span className="font-mono font-semibold text-neutral-800 dark:text-neutral-200">
                      {liveRideLegs.length} segmen kereta
                    </span>
                  </div>

                  <div className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                    {[
                      {
                        departureAt: primaryLeg?.departureAt ?? '',
                        arrivalAt: liveJourney.arrivalAt,
                        isEarliest: true,
                      },
                      ...(liveJourney.moreDepartures ?? []).map((d) => ({
                        ...d,
                        isEarliest: false,
                      })),
                    ].map((dep, idx) => {
                      const isExpanded = expandedTransitIdx === idx;
                      const transitHubLabels = liveRideLegs
                        .slice(0, -1)
                        .map((l) => l.to.name);
                      const firstLegDestId =
                        primaryLeg?.to?.id?.replace('KCI-', '') ??
                        fallbackRouteSummary?.transferHubId ??
                        routeTo;
                      const firstLegKa = primaryLeg?.tripId
                        ? `KA ${primaryLeg.tripId}`
                        : 'KA KRL';
                      const isFirstLegFollowed =
                        dep.isEarliest && followedKaNumber === firstLegKa;

                      return (
                        <div key={idx}>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTransitIdx(isExpanded ? null : idx)
                            }
                            className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm transition-colors ${
                              isExpanded
                                ? 'bg-neutral-50/90 dark:bg-[#101318]'
                                : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="font-mono font-bold tabular-nums text-neutral-950 dark:text-white">
                                  {extractHHMM(dep.departureAt)} → {extractHHMM(dep.arrivalAt)} WIB
                                </span>
                                {dep.isEarliest && (
                                  <span className="text-[11px] font-semibold text-[#D92B2B]">
                                    · Terdekat
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                                <span>{liveJourney.boardings} kereta</span>
                                {transitHubLabels.length > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Transit {transitHubLabels.join(' → ')}</span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-semibold tabular-nums text-neutral-700 dark:text-neutral-200">
                                  Rp {liveJourney.totalFare.toLocaleString('id-ID')}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="hidden items-center gap-1 sm:inline-flex">
                                {liveRideLegs.map((leg, lIdx) => (
                                  <LineMarker
                                    key={`${leg.line}-${lIdx}`}
                                    lineId={parseShioriLineId(leg.line)}
                                    size="sm"
                                  />
                                ))}
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4 text-neutral-400" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-neutral-400" />
                              )}
                            </div>
                          </button>

                          {isExpanded && (
                            <div className="space-y-3 border-t border-neutral-100 bg-neutral-50/70 px-4 py-3.5 dark:border-neutral-800 dark:bg-[#101318]">
                              {/* Multi-leg breakdown */}
                              <div className="space-y-2">
                                {liveRideLegs.map((leg, legIdx) => {
                                  const lid = parseShioriLineId(leg.line);
                                  const isLastLeg = legIdx === liveRideLegs.length - 1;
                                  return (
                                    <div key={`${leg.from.id}-${leg.to.id}-${legIdx}`}>
                                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <div className="flex items-center gap-2 min-w-0">
                                          <LineMarker lineId={lid} size="sm" />
                                          <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                                            {leg.from.name} → {leg.to.name}
                                          </span>
                                          {dep.isEarliest && leg.tripId && (
                                            <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                                              · KA {leg.tripId}
                                            </span>
                                          )}
                                          {leg.platformCode && (
                                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                                              · Peron {leg.platformCode}
                                            </span>
                                          )}
                                        </div>
                                        {dep.isEarliest && leg.departureAt && leg.arrivalAt && (
                                          <span className="font-mono text-xs font-semibold tabular-nums text-neutral-700 dark:text-neutral-300">
                                            {extractHHMM(leg.departureAt)}–{extractHHMM(leg.arrivalAt)}
                                          </span>
                                        )}
                                      </div>

                                      {!isLastLeg && (
                                        <div className="mt-1.5 ml-2.5 flex items-center gap-1.5 text-[11px] font-medium text-[#D92B2B]">
                                          <Repeat2 className="h-3 w-3 shrink-0" />
                                          <span>
                                            Pindah kereta di Stasiun {leg.to.name} (tanpa tap-out)
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Action row: CTA to Transit menu + optional Follow Leg 1 */}
                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200/80 pt-3 dark:border-neutral-800">
                                <button
                                  type="button"
                                  onClick={() => onJumpToTransit(routeFrom, routeTo)}
                                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#D92B2B] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C]"
                                >
                                  <Repeat2 className="h-3.5 w-3.5" />
                                  <span>
                                    Buka Panduan Transit ({transitHubLabels.length > 0 ? transitHubLabels.join(' → ') : 'Hub'})
                                  </span>
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </button>

                                {dep.isEarliest && primaryLeg && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const lid = parseShioriLineId(primaryLeg.line);
                                      const depMin = isoToMinutesWib(primaryLeg.departureAt);
                                      const arrMin = isoToMinutesWib(primaryLeg.arrivalAt);
                                      const legStops =
                                        primaryLeg.stops && primaryLeg.stopTimes
                                          ? primaryLeg.stops.map((st, sIdx) => ({
                                              stationId: st.id.replace('KCI-', ''),
                                              stationName: st.name,
                                              stationCode: st.id.replace('KCI-', ''),
                                              timeMinutes: isoToMinutesWib(
                                                primaryLeg.stopTimes?.[sIdx]
                                              ),
                                              timeFormatted: extractHHMM(
                                                primaryLeg.stopTimes?.[sIdx]
                                              ),
                                            }))
                                          : [];

                                      onFollowTrain(
                                        {
                                          id: `transit-leg1-${primaryLeg.tripId ?? depMin}`,
                                          kaNumber: firstLegKa,
                                          lineId: lid,
                                          originStationId: routeFrom,
                                          destinationStationId: firstLegDestId,
                                          destinationName:
                                            primaryLeg.headsign ?? primaryLeg.to.name,
                                          departureMinutes: depMin,
                                          departureFormatted: extractHHMM(
                                            primaryLeg.departureAt
                                          ),
                                          minutesAway: depMin - nowMinutes,
                                          platform: primaryLeg.platformCode
                                            ? `Peron ${primaryLeg.platformCode}`
                                            : 'Peron 1',
                                          formation: lid === 'B' ? 12 : 10,
                                          geprekLevel: quickGeprek(
                                            depMin,
                                            lid,
                                            routeFrom,
                                            firstLegDestId
                                          ),
                                          delayMinutes: 0,
                                          currentPositionText: `Segmen 1 menuju transit ${primaryLeg.to.name}`,
                                          acStatus: 'Dingin',
                                          reportCount: 3,
                                          stops: legStops,
                                        },
                                        firstLegDestId,
                                        arrMin
                                      );
                                    }}
                                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                                      isFirstLegFollowed
                                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                                        : 'border border-neutral-200 bg-white text-neutral-800 hover:border-neutral-900 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-200'
                                    }`}
                                  >
                                    <Radio className="h-3.5 w-3.5" />
                                    <span>
                                      {isFirstLegFollowed
                                        ? `Diikuti (${firstLegKa})`
                                        : `Ikuti Segmen 1 (${primaryLeg.from.name} → ${primaryLeg.to.name})`}
                                    </span>
                                  </button>
                                )}
                                {primaryLeg && (
                                  <ShareTrainButton
                                    getPayload={() => ({
                                      kaNumber: firstLegKa,
                                      lineId: parseShioriLineId(primaryLeg.line),
                                      originStationId: routeFrom,
                                      originName: STATION_BY_ID[routeFrom]?.name ?? routeFrom,
                                      destinationStationId: firstLegDestId,
                                      destinationName:
                                        STATION_BY_ID[firstLegDestId]?.name ?? primaryLeg.to.name,
                                      departureMinutes: isoToMinutesWib(primaryLeg.departureAt),
                                      departureFormatted: extractHHMM(primaryLeg.departureAt),
                                      arrivalMinutes: isoToMinutesWib(primaryLeg.arrivalAt),
                                      arrivalFormatted: extractHHMM(primaryLeg.arrivalAt),
                                      platform: primaryLeg.platformCode
                                        ? `Peron ${primaryLeg.platformCode}`
                                        : undefined,
                                      statusLine: `Segmen 1 transit menuju ${STATION_BY_ID[routeTo]?.name ?? routeTo}`,
                                    })}
                                    onShareResult={onShareResult}
                                    className="dark:bg-[#15181E]"
                                  />
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : fallbackRouteSummary && !fallbackRouteSummary.isDirect ? (
                <div className="space-y-3 p-5">
                  <div className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    Rute {STATION_BY_ID[routeFrom]?.name} → {STATION_BY_ID[routeTo]?.name} memerlukan transit
                  </div>
                  <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                    Transit melalui{' '}
                    {(fallbackRouteSummary.transferHubIds ?? [fallbackRouteSummary.transferHubId])
                      .filter(Boolean)
                      .map((id) => STATION_BY_ID[id as string]?.name ?? id)
                      .join(' → ')}{' '}
                    (estimasi ±{fallbackRouteSummary.estimatedMinutes} menit · Rp{' '}
                    {fallbackRouteSummary.fareRp.toLocaleString('id-ID')}).
                  </p>
                  <button
                    type="button"
                    onClick={() => onJumpToTransit(routeFrom, routeTo)}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D92B2B] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C]"
                  >
                    <Repeat2 className="h-3.5 w-3.5" />
                    <span>Buka Menu Transit untuk Detail Lengkap</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="px-5 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  Tidak ada jadwal pada rentang waktu yang dipilih. Coba pilih rentang Seharian.
                </div>
              )}
            </section>
          </div>

          {/* Right: Live Stop-by-Stop Timeline & Fare Summary */}
          <aside className="space-y-6 lg:col-span-4">
            <section className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#15181E]">
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Ringkasan Tarif & Rute
              </h2>

              <div className="mt-4 border-b border-neutral-100 pb-4 dark:border-neutral-800">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    Tarif Resmi KCI
                  </span>
                  <span className="font-mono text-2xl font-bold tabular-nums text-neutral-950 dark:text-white">
                    Rp {totalFare.toLocaleString('id-ID')}
                  </span>
                </div>
                {isTransitJourney && (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                    Tarif progresif tunggal (1x tap — pindah peron di stasiun transit tanpa tap-out).
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 border-b border-neutral-100 py-3.5 text-center dark:border-neutral-800">
                <div>
                  <div className="font-mono text-sm font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
                    {totalDistanceKm} km
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Jarak</div>
                </div>
                <div>
                  <div className="font-mono text-sm font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
                    {primaryLeg?.platformCode ? `Peron ${primaryLeg.platformCode}` : 'Peron 1'}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Keberangkatan</div>
                </div>
                <div>
                  <div className="font-mono text-sm font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
                    {totalStopsCount > 0 ? totalStopsCount : '-'}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Stasiun</div>
                </div>
              </div>

              {primaryLeg && primaryLeg.stops && primaryLeg.stopTimes && (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => setShowLiveStops((s) => !s)}
                    className="flex w-full items-center justify-between text-xs font-semibold text-neutral-900 dark:text-neutral-100"
                  >
                    <span>
                      Timeline Stasiun · KA {primaryLeg.tripId} ({extractHHMM(primaryLeg.departureAt)})
                    </span>
                    {showLiveStops ? (
                      <ChevronUp className="h-4 w-4 text-neutral-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-neutral-400" />
                    )}
                  </button>

                  {showLiveStops && (
                    <ol className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800/80">
                      {primaryLeg.stops.map((st, idx) => {
                        const code = st.id.replace('KCI-', '');
                        const isEndpoint = idx === 0 || idx === primaryLeg.stops!.length - 1;
                        return (
                          <li
                            key={`${st.id}-${idx}`}
                            className="flex items-center justify-between py-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-[11px] text-neutral-400 w-9 shrink-0">
                                {code}
                              </span>
                              <span
                                className={`truncate ${
                                  isEndpoint
                                    ? 'font-bold text-neutral-950 dark:text-white'
                                    : 'text-neutral-700 dark:text-neutral-300'
                                }`}
                              >
                                {st.name}
                              </span>
                            </div>
                            <span className="font-mono font-semibold tabular-nums text-neutral-900 dark:text-neutral-200">
                              {extractHHMM(primaryLeg.stopTimes?.[idx])}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {showLiveStops && isTransitJourney && (
                    <div className="mt-3 rounded-xl border border-neutral-200 bg-neutral-50/90 p-3 dark:border-neutral-800 dark:bg-[#101318]">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                        <Repeat2 className="h-3.5 w-3.5 shrink-0 text-[#D92B2B]" />
                        <span>
                          Lanjut transit di{' '}
                          {liveRideLegs
                            .slice(0, -1)
                            .map((l) => l.to.name)
                            .join(' → ')}{' '}
                          menuju {STATION_BY_ID[routeTo]?.name ?? routeTo}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                        Cek peron lanjutan, estimasi jalan kaki pindah lantai, dan kereta cadangan jika tertahan sinyal.
                      </p>
                      <button
                        type="button"
                        onClick={() => onJumpToTransit(routeFrom, routeTo)}
                        className="mt-2.5 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#D92B2B] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#B91C1C]"
                      >
                        <span>Buka Menu Transit</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {fallbackRouteSummary && !primaryLeg && (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                    <LineMarker lineId={fallbackRouteSummary.firstLegLine} showName />
                    {!fallbackRouteSummary.isDirect && fallbackRouteSummary.secondLegLine && (
                      <>
                        <ArrowRight className="h-3.5 w-3.5 text-neutral-400" />
                        <LineMarker lineId={fallbackRouteSummary.secondLegLine} showName />
                      </>
                    )}
                  </div>
                  {!fallbackRouteSummary.isDirect && (
                    <button
                      type="button"
                      onClick={() => onJumpToTransit(routeFrom, routeTo)}
                      className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#D92B2B] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#B91C1C]"
                    >
                      <Repeat2 className="h-3.5 w-3.5" />
                      <span>Buka Menu Transit</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </section>
          </aside>
        </div>
      ) : explorerTab === 'station' ? (
        /* Single-Station Timetable View */
        <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15181E]">
          <div className="grid grid-cols-12 items-center gap-2 border-b border-neutral-200 bg-neutral-50/80 px-4 py-2.5 text-xs font-semibold text-neutral-500 sm:px-5 dark:border-neutral-800 dark:bg-[#101318] dark:text-neutral-400">
            <div className="col-span-3 sm:col-span-2">Jam WIB</div>
            <div className="col-span-5 sm:col-span-4">Kereta & Tujuan</div>
            <div className="hidden sm:col-span-3 sm:block">Info Perjalanan</div>
            <div className="col-span-4 text-right sm:col-span-3 sm:text-left">Geprek</div>
          </div>

          {stationDepartures.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-neutral-500 dark:text-neutral-400">
              Tidak ada jadwal keberangkatan pada arah & rentang jam tersebut. Coba pilih rentang Seharian.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
              {stationDepartures.map((train) => {
                const isExpanded = expandedId === train.id;
                return (
                  <div key={train.id}>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : train.id)}
                      className="grid min-h-[56px] w-full grid-cols-12 items-center gap-2 px-4 py-3 text-left transition-colors hover:bg-neutral-50 sm:px-5 dark:hover:bg-neutral-800/40"
                    >
                      <div className="col-span-3 sm:col-span-2">
                        <span className="font-mono text-sm font-bold tabular-nums text-neutral-950 dark:text-white">
                          {train.departureFormatted}
                        </span>
                      </div>
                      <div className="col-span-5 min-w-0 sm:col-span-4">
                        <div className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                          {train.destinationName}
                        </div>
                        <div className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
                          {train.kaNumber}
                        </div>
                      </div>
                      <div className="hidden min-w-0 text-xs text-neutral-600 sm:col-span-3 sm:block dark:text-neutral-300">
                        <div className="truncate">{train.currentPositionText}</div>
                      </div>
                      <div className="col-span-4 flex min-w-0 items-center justify-end gap-1.5 sm:col-span-3 sm:justify-between">
                        <GeprekMeter level={train.geprekLevel} minimal />
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-neutral-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-neutral-400" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="space-y-3 border-t border-neutral-100 bg-neutral-50/70 px-4 py-4 sm:px-5 dark:border-neutral-800 dark:bg-[#101318]">
                        <GeprekMeter level={train.geprekLevel} />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-neutral-600 dark:text-neutral-400">
                            {train.currentPositionText} · SF {train.formation}
                          </span>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => handleInspectTrainNumber(train.kaNumber)}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1 font-semibold text-neutral-800 transition-colors hover:border-neutral-900 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-200 dark:hover:border-white"
                            >
                              <TrainFront className="h-3.5 w-3.5" />
                              <span>Cek Rute & Lacak {train.kaNumber}</span>
                            </button>
                            <ShareTrainButton
                              compact
                              getPayload={() => ({
                                kaNumber: train.kaNumber,
                                lineId: train.lineId,
                                originStationId: selectedStationId,
                                originName: STATION_BY_ID[selectedStationId]?.name ?? selectedStationId,
                                destinationStationId: train.destinationStationId,
                                destinationName: train.destinationName,
                                departureMinutes: train.departureMinutes,
                                departureFormatted: train.departureFormatted,
                                platform: train.platform,
                              })}
                              onShareResult={onShareResult}
                            />
                            <button
                              type="button"
                              onClick={() => onOpenReportForTrain(train)}
                              className="font-semibold text-[#D92B2B] hover:underline"
                            >
                              Lapor kondisi
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        /* Train Number Lookup & Live Tracking View */
        (() => {
          if (loadingTrain) {
            return (
              <section className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#15181E]">
                <div className="flex items-center gap-2 text-sm font-semibold text-neutral-700 dark:text-neutral-200">
                  <TrainFront className="h-4 w-4 animate-pulse text-[#D92B2B]" />
                  <span>Mencari jadwal lengkap KA {trainQuery.replace(/^KA\s*/i, '').trim()}...</span>
                </div>
                <div className="mt-4 space-y-2.5">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div
                      key={i}
                      className="h-11 w-full animate-pulse rounded-xl bg-neutral-100 dark:bg-neutral-800/70"
                    />
                  ))}
                </div>
              </section>
            );
          }

          if (trainError || !trainResult) {
            return (
              <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15181E]">
                <div className="text-base font-bold text-neutral-950 dark:text-white">
                  {trainError ?? 'Masukkan nomor kereta untuk melihat jadwal lengkap'}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Ketik nomor KA Jabodetabek tanpa awalan atau dengan awalan KA (misal: 1001, 1131, 1789, 6080, 1901).
                </p>

                {trainSuggestions.length > 0 && (
                  <div className="mt-4 border-t border-neutral-100 pt-4 dark:border-neutral-800">
                    <div className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                      Nomor KA yang mirip:
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {trainSuggestions.map((s) => (
                        <button
                          key={`${s.tripNumber}-${s.departureTime}`}
                          type="button"
                          onClick={() => {
                            setTrainQuery(s.tripNumber);
                            performTrainLookup(s.tripNumber);
                          }}
                          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-semibold text-neutral-800 transition-colors hover:border-neutral-900 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:border-white"
                        >
                          <LineMarker lineId={parseShioriLineId(s.lineCode)} size="sm" />
                          <span className="font-mono">KA {s.tripNumber}</span>
                          <span className="text-neutral-500 dark:text-neutral-400">
                            → {s.boundFor} ({s.departureTime})
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            );
          }

          const lid = parseShioriLineId(trainResult.lineCode);
          const safeBoardIdx = Math.max(0, Math.min(trainBoardIdx, trainResult.stops.length - 1));
          const safeAlightIdx = Math.max(
            safeBoardIdx,
            Math.min(trainAlightIdx, trainResult.stops.length - 1)
          );
          const boardStop = trainResult.stops[safeBoardIdx] ?? trainResult.stops[0];
          const alightStop =
            trainResult.stops[safeAlightIdx] ?? trainResult.stops[trainResult.stops.length - 1];

          const segmentDuration = Math.max(
            0,
            alightStop.timeMinutes - boardStop.timeMinutes
          );
          const segmentStopCount = Math.max(0, safeAlightIdx - safeBoardIdx);
          const isFollowed = followedKaNumber === trainResult.kaNumber;

          // Live status relative to current Jakarta time (nowMinutes)
          let liveStatusText = 'Jadwal harian aktif';
          let liveStatusTone = 'text-neutral-600 dark:text-neutral-300';
          if (nowMinutes < trainResult.departureMinutes) {
            const diff = trainResult.departureMinutes - nowMinutes;
            liveStatusText =
              diff >= 60
                ? `Berangkat ${Math.floor(diff / 60)}j ${diff % 60}m lagi dari ${trainResult.originStationName}`
                : `Berangkat ${diff} menit lagi dari ${trainResult.originStationName}`;
            liveStatusTone = 'text-emerald-700 dark:text-emerald-400';
          } else if (nowMinutes <= trainResult.arrivalMinutes) {
            const nextStop =
              trainResult.stops.find((st) => st.timeMinutes >= nowMinutes) ??
              trainResult.stops[trainResult.stops.length - 1];
            liveStatusText = `Sedang beroperasi · menuju ${nextStop.stationName} (${nextStop.timeFormatted} WIB)`;
            liveStatusTone = 'text-[#D92B2B] dark:text-red-400';
          } else {
            liveStatusText = `Tiba di ${trainResult.destinationStationName} pukul ${trainResult.arrivalTime} WIB`;
            liveStatusTone = 'text-neutral-500 dark:text-neutral-400';
          }

          const buildTrainDeparturePayload = (): TrainDeparture => {
            const segmentStops = trainResult.stops.slice(safeBoardIdx, safeAlightIdx + 1).map((st) => ({
              stationId: st.stationId,
              stationName: st.stationName,
              stationCode: st.stationCode,
              timeMinutes: st.timeMinutes,
              timeFormatted: st.timeFormatted,
            }));

            return {
              id: `train-lookup-${trainResult.tripNumber}-${boardStop.stationId}`,
              kaNumber: trainResult.kaNumber,
              lineId: lid,
              originStationId: boardStop.stationId,
              destinationStationId: trainResult.destinationStationId,
              destinationName: trainResult.destinationStationName,
              departureMinutes: boardStop.timeMinutes,
              departureFormatted: boardStop.timeFormatted,
              minutesAway: boardStop.timeMinutes - nowMinutes,
              platform: 'Peron 1',
              formation: lid === 'B' ? 12 : 10,
              geprekLevel: quickGeprek(
                boardStop.timeMinutes,
                lid,
                boardStop.stationId,
                trainResult.destinationStationId
              ),
              delayMinutes: 0,
              currentPositionText: liveStatusText,
              acStatus: 'Dingin',
              reportCount: 3,
              stops: segmentStops,
            };
          };

          return (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              {/* Left: Full Station-by-Station Schedule */}
              <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white lg:col-span-8 dark:border-neutral-800 dark:bg-[#15181E]">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
                  <div className="flex items-start gap-3 min-w-0">
                    <LineMarker lineId={lid} size="lg" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h2 className="font-mono text-lg font-extrabold tracking-tight text-neutral-950 dark:text-white">
                          {trainResult.kaNumber}
                        </h2>
                        <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                          {KRL_LINES[lid].name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-neutral-800 dark:text-neutral-200">
                        {trainResult.originStationName} ({trainResult.originStationId}) →{' '}
                        {trainResult.destinationStationName} ({trainResult.destinationStationId})
                      </div>
                      <div className={`mt-1 text-xs font-medium ${liveStatusTone}`}>
                        {liveStatusText}
                      </div>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <div className="font-mono text-base font-bold tabular-nums text-neutral-950 dark:text-white">
                      {trainResult.departureTime} → {trainResult.arrivalTime} WIB
                    </div>
                    <div className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                      {trainResult.durationMinutes} menit · {trainResult.stops.length} stasiun
                    </div>
                  </div>
                </div>

                {/* Boarding & Alighting Segment Pickers */}
                <div className="grid grid-cols-1 gap-3 border-b border-neutral-200 bg-neutral-50/70 px-5 py-3.5 sm:grid-cols-2 dark:border-neutral-800 dark:bg-[#101318]">
                  <label className="block">
                    <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                      Stasiun Naik (untuk dilacak)
                    </span>
                    <select
                      value={safeBoardIdx}
                      onChange={(e) => {
                        const nextIdx = Number(e.target.value);
                        setTrainBoardIdx(nextIdx);
                        if (nextIdx >= trainAlightIdx) {
                          setTrainAlightIdx(Math.min(trainResult.stops.length - 1, nextIdx + 1));
                        }
                      }}
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-[#15181E] dark:text-white dark:focus:border-white"
                    >
                      {trainResult.stops.slice(0, -1).map((st, idx) => (
                        <option key={`board-${st.stationId}-${idx}`} value={idx}>
                          {st.timeFormatted} · {st.stationName} ({st.stationCode})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                      Stasiun Turun (alarm tiba)
                    </span>
                    <select
                      value={safeAlightIdx}
                      onChange={(e) => setTrainAlightIdx(Number(e.target.value))}
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-[#15181E] dark:text-white dark:focus:border-white"
                    >
                      {trainResult.stops.map((st, idx) =>
                        idx > safeBoardIdx ? (
                          <option key={`alight-${st.stationId}-${idx}`} value={idx}>
                            {st.timeFormatted} · {st.stationName} ({st.stationCode})
                          </option>
                        ) : null
                      )}
                    </select>
                  </label>
                </div>

                {/* Chronological Stop List */}
                <ol className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                  {trainResult.stops.map((st, idx) => {
                    const inSegment = idx >= safeBoardIdx && idx <= safeAlightIdx;
                    const isBoard = idx === safeBoardIdx;
                    const isAlight = idx === safeAlightIdx;
                    const isCurrentNext =
                      nowMinutes >= trainResult.departureMinutes &&
                      nowMinutes <= trainResult.arrivalMinutes &&
                      st.timeMinutes >= nowMinutes &&
                      (idx === 0 || trainResult.stops[idx - 1].timeMinutes < nowMinutes);

                    return (
                      <li
                        key={`${st.stationId}-${idx}`}
                        className={`flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors ${
                          isBoard || isAlight
                            ? 'bg-red-50/50 dark:bg-red-950/15'
                            : inSegment
                              ? ''
                              : 'opacity-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex w-5 flex-col items-center justify-center shrink-0">
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${
                                isBoard || isAlight
                                  ? 'bg-[#D92B2B] ring-4 ring-red-500/20'
                                  : isCurrentNext
                                    ? 'bg-emerald-500 ring-4 ring-emerald-500/20'
                                    : inSegment
                                      ? 'bg-neutral-900 dark:bg-neutral-200'
                                      : 'bg-neutral-300 dark:bg-neutral-700'
                              }`}
                            />
                          </div>
                          <span className="w-10 shrink-0 font-mono text-xs font-semibold text-neutral-400">
                            {st.stationCode}
                          </span>
                          <div className="min-w-0">
                            <div
                              className={`truncate ${
                                isBoard || isAlight
                                  ? 'font-bold text-neutral-950 dark:text-white'
                                  : 'font-medium text-neutral-800 dark:text-neutral-200'
                              }`}
                            >
                              {st.stationName}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                              {isBoard && <span className="font-semibold text-[#D92B2B]">Naik</span>}
                              {isAlight && (
                                <span className="font-semibold text-[#D92B2B]">
                                  Turun{st.isTerminal ? ' · Stasiun Akhir' : ''}
                                </span>
                              )}
                              {!isBoard && !isAlight && st.isTerminal && <span>Stasiun Akhir</span>}
                              {isCurrentNext && (
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  · Berikutnya sekarang
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          {idx > safeBoardIdx && !isAlight && (
                            <button
                              type="button"
                              onClick={() => setTrainAlightIdx(idx)}
                              className="hidden text-[11px] font-medium text-neutral-400 hover:text-neutral-900 sm:inline dark:hover:text-white"
                            >
                              Turun sini
                            </button>
                          )}
                          <span className="font-mono text-sm font-bold tabular-nums text-neutral-950 dark:text-white">
                            {st.timeFormatted}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>

              {/* Right: Tracking CTA & Crowd Estimate */}
              <aside className="space-y-4 lg:col-span-4">
                <section className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#15181E]">
                  <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                    Lacak Perjalanan {trainResult.kaNumber}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                    Pantau progres stasiun, estimasi waktu tiba, dan aktifkan alarm pengingat sebelum turun.
                  </p>

                  <div className="mt-4 space-y-2.5 border-y border-neutral-100 py-4 text-xs dark:border-neutral-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-500 dark:text-neutral-400">Naik</span>
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {boardStop.stationName} ·{' '}
                        <span className="font-mono tabular-nums">{boardStop.timeFormatted} WIB</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-500 dark:text-neutral-400">Turun</span>
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {alightStop.stationName} ·{' '}
                        <span className="font-mono tabular-nums">{alightStop.timeFormatted} WIB</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-500 dark:text-neutral-400">Durasi segmen</span>
                      <span className="font-mono font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
                        {segmentDuration} menit ({segmentStopCount} stasiun)
                      </span>
                    </div>
                  </div>

                  <div className="mt-4">
                    <GeprekMeter
                      level={quickGeprek(
                        boardStop.timeMinutes,
                        lid,
                        boardStop.stationId,
                        trainResult.destinationStationId
                      )}
                    />
                  </div>

                  <div className="mt-5 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const payload = buildTrainDeparturePayload();
                        onFollowTrain(payload, alightStop.stationId, alightStop.timeMinutes);
                      }}
                      className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                        isFollowed
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                          : 'bg-[#D92B2B] text-white hover:bg-[#B91C1C]'
                      }`}
                    >
                      <Radio className="h-4 w-4" />
                      <span>
                        {isFollowed
                          ? `Sedang Mengikuti ${trainResult.kaNumber}`
                          : `Ikuti & Lacak ${trainResult.kaNumber}`}
                      </span>
                    </button>

                    <ShareTrainButton
                      fullWidth
                      label={`Bagikan Jadwal ${trainResult.kaNumber}`}
                      copiedLabel="Jadwal Tersalin"
                      getPayload={() => ({
                        kaNumber: trainResult.kaNumber,
                        lineId: lid,
                        originStationId: boardStop.stationId,
                        originName: boardStop.stationName,
                        destinationStationId: alightStop.stationId,
                        destinationName: alightStop.stationName,
                        departureMinutes: boardStop.timeMinutes,
                        departureFormatted: boardStop.timeFormatted,
                        arrivalMinutes: alightStop.timeMinutes,
                        arrivalFormatted: alightStop.timeFormatted,
                        statusLine: liveStatusText,
                      })}
                      onShareResult={onShareResult}
                      className="bg-neutral-50 py-2"
                    />

                    <button
                      type="button"
                      onClick={() => onOpenReportForTrain(buildTrainDeparturePayload())}
                      className="inline-flex min-h-[40px] w-full items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-2 text-xs font-semibold text-neutral-800 transition-colors hover:border-neutral-900 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:border-white"
                    >
                      Lapor Kondisi Kepadatan {trainResult.kaNumber}
                    </button>
                  </div>
                </section>
              </aside>
            </div>
          );
        })()
      )}
    </div>
  );
}
