export interface ShioriStationPoint {
  id: string;
  name: string;
  latitude?: number;
  longitude?: number;
}

export interface ShioriUpcomingDeparture {
  departureAt: string;
  arrivalAt: string;
  tripId: string;
  line: string;
  headsign: string;
}

export interface ShioriLeg {
  type: 'RIDE' | 'WALK' | string;
  line?: string;
  operator?: string;
  from: ShioriStationPoint;
  to: ShioriStationPoint;
  stationCount?: number;
  stops?: ShioriStationPoint[];
  headsign?: string;
  distanceM?: number;
  platformCode?: string;
  departureAt?: string;
  arrivalAt?: string;
  stopTimes?: string[];
  tripId?: string;
  minChangeS?: number;
  upcomingDepartures?: ShioriUpcomingDeparture[];
  earlierDepartures?: ShioriUpcomingDeparture[];
}

export interface ShioriJourney {
  legs: ShioriLeg[];
  segments?: Array<{
    operator: string;
    from: ShioriStationPoint;
    to: ShioriStationPoint;
    fare: number;
  }>;
  totalFare: number;
  totalDistanceM: number;
  transferCount: number;
  boardings: number;
  walkDistanceM: number;
  arrivalAt: string;
  moreDepartures?: Array<{
    departureAt: string;
    arrivalAt: string;
  }>;
}

export interface MatchedDailyTrip {
  tripNumber: string;
  lineCode: string;
  boundFor: string;
  departureTime: string;
  arrivalTime: string;
  departureMinutes: number;
  arrivalMinutes: number;
  durationMinutes: number;
  isTerminatingAtDest: boolean;
}

export interface ShioriTripsApiResult {
  source: 'shiorilabs';
  endpoint: string;
  fetchedAt: string;
  from: ShioriStationPoint;
  to: ShioriStationPoint;
  journeys: ShioriJourney[];
  fullDayDirectTrips: MatchedDailyTrip[];
  fullDayFirstLegTrips?: MatchedDailyTrip[];
  firstLegHub?: { id: string; name: string };
}

export interface TrainStopRecord {
  stationId: string;
  stationCode: string;
  stationName: string;
  timeFormatted: string;
  timeMinutes: number;
  isTerminal?: boolean;
}

export interface TrainScheduleResult {
  source: 'shiorilabs';
  tripNumber: string;
  kaNumber: string;
  lineCode: string;
  originStationId: string;
  originStationName: string;
  destinationStationId: string;
  destinationStationName: string;
  boundFor: string;
  departureTime: string;
  arrivalTime: string;
  departureMinutes: number;
  arrivalMinutes: number;
  durationMinutes: number;
  stops: TrainStopRecord[];
}

export interface TrainSearchSuggestion {
  tripNumber: string;
  lineCode: string;
  boundFor: string;
  departureTime: string;
  stationName: string;
}

export interface ShioriStationTimetableEntry {
  id: string;
  stationId: string;
  tripNumber: string;
  estimatedDeparture: string;
  estimatedArrival: string;
  boundFor: string;
  lineCode: string;
}

const CLIENT_CACHE_PREFIX = 'geprekka_shiori_v3_';
const CLIENT_TTL_MS = 5 * 60 * 1000;
const memoryCache = new Map<string, { data: unknown; expiresAt: number }>();

function readClientCache<T>(key: string): T | null {
  const mem = memoryCache.get(key);
  if (mem && Date.now() < mem.expiresAt) return mem.data as T;
  try {
    const raw = localStorage.getItem(CLIENT_CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data: T; expiresAt: number };
    if (Date.now() < parsed.expiresAt) {
      memoryCache.set(key, parsed);
      return parsed.data;
    }
  } catch {
    // Ignore storage read issues
  }
  return null;
}

function writeClientCache<T>(key: string, data: T, ttlMs = CLIENT_TTL_MS): void {
  const payload = { data, expiresAt: Date.now() + ttlMs };
  memoryCache.set(key, payload);
  try {
    localStorage.setItem(CLIENT_CACHE_PREFIX + key, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function extractHHMM(isoString?: string): string {
  if (!isoString) return '--:--';
  const match = isoString.match(/T(\d{2}:\d{2})/);
  if (match) return match[1];
  return isoString.slice(0, 5);
}

export function isoToMinutesWib(isoString?: string): number {
  const hhmm = extractHHMM(isoString);
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function parseShioriLineId(line?: string): 'B' | 'C' | 'R' | 'T' | 'TP' {
  const clean = (line ?? '').replace('KCI:', '').toUpperCase();
  if (clean === 'B' || clean === 'C' || clean === 'R' || clean === 'T' || clean === 'TP') {
    return clean;
  }
  return 'B';
}

/** Pick the best pure-KCI (KRL Commuter Line) journey, ignoring TransJakarta/MRT multimodal results */
export function pickKciJourney(journeys?: ShioriJourney[] | null): ShioriJourney | null {
  if (!journeys || journeys.length === 0) return null;
  const kciOnly = journeys.filter((j) => {
    const rideLegs = (j.legs ?? []).filter((l) => l.type === 'RIDE');
    return (
      rideLegs.length > 0 &&
      rideLegs.every((l) => String(l.operator ?? '').toUpperCase() === 'KCI')
    );
  });
  if (kciOnly.length === 0) return null;
  return [...kciOnly].sort((a, b) => {
    const boardDiff = (a.boardings ?? 99) - (b.boardings ?? 99);
    if (boardDiff !== 0) return boardDiff;
    return (a.totalFare ?? 999999) - (b.totalFare ?? 999999);
  })[0];
}

export async function fetchShioriTrips(
  fromCode: string,
  toCode: string,
  signal?: AbortSignal,
  forceRefresh = false
): Promise<ShioriTripsApiResult | null> {
  const from = fromCode.toUpperCase();
  const to = toCode.toUpperCase();
  const cacheKey = `trips_${from}_${to}`;
  if (!forceRefresh) {
    const cached = readClientCache<ShioriTripsApiResult>(cacheKey);
    if (cached) return cached;
  }

  try {
    const res = await fetch(
      `/api/kci/trips/${encodeURIComponent(from)}/${encodeURIComponent(to)}`,
      {
        signal,
        cache: forceRefresh ? 'no-cache' : 'default',
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as ShioriTripsApiResult;
    writeClientCache(cacheKey, data, CLIENT_TTL_MS);
    return data;
  } catch {
    return null;
  }
}

export async function fetchShioriStationTimetable(
  stationCode: string,
  signal?: AbortSignal
): Promise<ShioriStationTimetableEntry[] | null> {
  const code = stationCode.toUpperCase();
  const cacheKey = `st_tt_${code}`;
  const cached = readClientCache<ShioriStationTimetableEntry[]>(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(`/api/kci/station/${encodeURIComponent(code)}/timetable`, {
      signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { departures?: ShioriStationTimetableEntry[] };
    const list = Array.isArray(json.departures) ? json.departures : [];
    writeClientCache(cacheKey, list, 15 * 60 * 1000);
    return list;
  } catch {
    return null;
  }
}

export interface TrainLookupResponse {
  train: TrainScheduleResult | null;
  error?: string;
  suggestions: TrainSearchSuggestion[];
}

export async function fetchShioriTrainByNumber(
  rawQuery: string,
  signal?: AbortSignal
): Promise<TrainLookupResponse> {
  const clean = rawQuery
    .toUpperCase()
    .replace(/^KA[\s.-]*/i, '')
    .replace(/[^A-Z0-9-]/g, '')
    .trim();

  if (!clean) {
    return {
      train: null,
      error: 'Masukkan nomor kereta (contoh: 1001, 1789, 6080).',
      suggestions: [],
    };
  }

  const cacheKey = `train_${clean}`;
  const cached = readClientCache<TrainScheduleResult>(cacheKey);
  if (cached) {
    return { train: cached, suggestions: [] };
  }

  try {
    const res = await fetch(`/api/kci/train/${encodeURIComponent(clean)}`, { signal });
    const json = (await res.json()) as Partial<TrainScheduleResult> & {
      error?: string;
      suggestions?: TrainSearchSuggestion[];
    };
    if (!res.ok) {
      return {
        train: null,
        error: json.error ?? `Kereta KA ${clean} tidak ditemukan.`,
        suggestions: Array.isArray(json.suggestions) ? json.suggestions : [],
      };
    }
    const train = json as TrainScheduleResult;
    writeClientCache(cacheKey, train, 15 * 60 * 1000);
    return { train, suggestions: [] };
  } catch {
    return {
      train: null,
      error: 'Gagal mencari jadwal nomor kereta saat ini.',
      suggestions: [],
    };
  }
}

