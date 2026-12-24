import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPSTREAM_BASE = 'https://api.commute.shiorilabs.id';
const STATION_CODE_REGEX = /^[A-Z0-9]{2,6}$/;
const TRIP_NUMBER_REGEX = /^[A-Z0-9-]{2,12}$/;

const STATIONS_BY_LINE: Record<string, string[]> = {
  B: [
    'JAKK', 'JAY', 'MGB', 'SW', 'JUA', 'GDD', 'CKI', 'MRI',
    'TEB', 'CW', 'DRN', 'PSMB', 'PSM', 'TNT', 'LNA', 'UP',
    'UI', 'POC', 'DPB', 'DP', 'CTA', 'BJD', 'CLT', 'BOO',
    'PDRG', 'CBN', 'NMO',
  ],
  C: [
    'CKR', 'TLM', 'CIT', 'TB', 'BKST', 'BKS', 'KRI', 'CUK',
    'KLDB', 'BUA', 'KLD', 'JNG', 'MTR', 'MRI', 'SUD', 'SUDB',
    'THB', 'DU', 'AK', 'KPB',
    'POK', 'KMT', 'GST', 'PSE', 'KMO', 'RJW',
  ],
  R: [
    'THB', 'PLM', 'KBY', 'PDJ', 'JMU', 'SDM', 'RU', 'SRP',
    'CSK', 'CC', 'JTK', 'PRP', 'CJT', 'DAR', 'TEJ', 'TGS',
    'CKY', 'MJ', 'CTR', 'RK',
  ],
  T: [
    'DU', 'GGL', 'PSG', 'TKO', 'BOI', 'RW', 'KDS', 'PI',
    'BPR', 'TTI', 'TNG',
  ],
  TP: ['JAKK', 'KPB', 'AC', 'TPK'],
};

const STATION_NAME_BY_CODE: Record<string, string> = {
  JAKK: 'Jakarta Kota', JAY: 'Jayakarta', MGB: 'Mangga Besar', SW: 'Sawah Besar',
  JUA: 'Juanda', GDD: 'Gondangdia', CKI: 'Cikini', MRI: 'Manggarai',
  TEB: 'Tebet', CW: 'Cawang', DRN: 'Duren Kalibata', PSMB: 'Pasar Minggu Baru',
  PSM: 'Pasar Minggu', TNT: 'Tanjung Barat', LNA: 'Lenteng Agung',
  UP: 'Universitas Pancasila', UI: 'Universitas Indonesia', POC: 'Pondok Cina',
  DPB: 'Depok Baru', DP: 'Depok', CTA: 'Citayam', BJD: 'Bojonggede',
  CLT: 'Cilebut', BOO: 'Bogor', PDRG: 'Pondok Rajeg', CBN: 'Cibinong', NMO: 'Nambo',
  CKR: 'Cikarang', TLM: 'Metland Telagamurni', CIT: 'Cibitung', TB: 'Tambun',
  BKST: 'Bekasi Timur', BKS: 'Bekasi', KRI: 'Kranji', CUK: 'Cakung',
  KLDB: 'Klender Baru', BUA: 'Buaran', KLD: 'Klender', JNG: 'Jatinegara',
  MTR: 'Matraman', SUD: 'Sudirman', SUDB: 'BNI City', THB: 'Tanah Abang',
  DU: 'Duri', AK: 'Angke', KPB: 'Kampung Bandan',
  POK: 'Pondok Jati', KMT: 'Kramat', GST: 'Gang Sentiong', PSE: 'Pasar Senen',
  KMO: 'Kemayoran', RJW: 'Rajawali',
  PLM: 'Palmerah', KBY: 'Kebayoran', PDJ: 'Pondok Ranji', JMU: 'Jurang Mangu',
  SDM: 'Sudimara', RU: 'Rawa Buntu', SRP: 'Serpong', CSK: 'Cisauk',
  CC: 'Cicayur', JTK: 'Jatake', PRP: 'Parung Panjang', CJT: 'Cilejit',
  DAR: 'Daru', TEJ: 'Tenjo', TGS: 'Tigaraksa', CKY: 'Cikoya',
  MJ: 'Maja', CTR: 'Citeras', RK: 'Rangkasbitung',
  GGL: 'Grogol', PSG: 'Pesing', TKO: 'Taman Kota', BOI: 'Bojong Indah',
  RW: 'Rawa Buaya', KDS: 'Kalideres', PI: 'Poris', BPR: 'Batu Ceper',
  TTI: 'Tanah Tinggi', TNG: 'Tangerang',
  AC: 'Ancol', TPK: 'Tanjung Priok',
};

const STATION_CODE_BY_NAME_NORM: Record<string, string> = Object.fromEntries(
  Object.entries(STATION_NAME_BY_CODE).map(([code, name]) => [name.toLowerCase(), code])
);

const HUB_PROBE_STATIONS = ['MRI', 'THB', 'DU', 'JAKK', 'JNG', 'KPB', 'DPB', 'BKS', 'SRP', 'TNG'];

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const MAX_CACHE_ENTRIES = 600;

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

function isValidStationCode(code: string): boolean {
  return STATION_CODE_REGEX.test(code);
}

interface RawStationTimetableItem {
  id: string;
  stationId: string;
  tripNumber: string;
  estimatedDeparture: string;
  estimatedArrival: string;
  boundFor: string;
  lineCode: string;
  dayMask?: number;
}

interface MatchedDailyTrip {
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

function parseHmsToMinutes(hms: string): number {
  const [hStr, mStr] = hms.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

function hintLinesForTripNumber(tripNumber: string): string[] {
  const numeric = Number(tripNumber.replace(/[^0-9]/g, ''));
  if (!Number.isNaN(numeric) && numeric > 0) {
    if (numeric >= 1000 && numeric <= 1599) return ['B', 'C', 'R', 'T', 'TP'];
    if (numeric >= 1600 && numeric <= 1899) return ['R', 'B', 'C', 'T', 'TP'];
    if (numeric >= 1900 && numeric <= 2099) return ['T', 'R', 'B', 'C', 'TP'];
    if (numeric >= 2200 && numeric <= 2599) return ['TP', 'B', 'C', 'R', 'T'];
    if (numeric >= 4000 && numeric <= 6999) return ['C', 'B', 'R', 'T', 'TP'];
  }
  return ['B', 'C', 'R', 'T', 'TP'];
}

async function fetchUpstreamJson<T>(upstreamPath: string, ttlMs: number): Promise<T> {
  const cached = getCached<T>(upstreamPath);
  if (cached) return cached;

  const url = `${UPSTREAM_BASE}${upstreamPath}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'geprekka/1.0 (+commuter-schedule)',
      },
    });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    const json = (await res.json()) as T;
    setCached(upstreamPath, json, ttlMs);
    return json;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchStationTimetableList(code: string): Promise<RawStationTimetableItem[]> {
  try {
    const payload = await fetchUpstreamJson<{ data?: RawStationTimetableItem[] }>(
      `/stations/KCI/${code}/timetable`,
      30 * 60 * 1000
    );
    return Array.isArray(payload?.data) ? payload.data : [];
  } catch {
    return [];
  }
}

function matchFullDayDirectTrips(
  fromList: RawStationTimetableItem[],
  toList: RawStationTimetableItem[],
  destStationName: string
): MatchedDailyTrip[] {
  const toByTrip = new Map<string, RawStationTimetableItem>();
  for (const item of toList) {
    if (item.tripNumber && item.estimatedDeparture) {
      toByTrip.set(item.tripNumber, item);
    }
  }

  const destNameNorm = destStationName.trim().toLowerCase();
  const matched: MatchedDailyTrip[] = [];
  const seenTrips = new Set<string>();

  for (const dep of fromList) {
    if (!dep.tripNumber || !dep.estimatedDeparture || seenTrips.has(dep.tripNumber)) {
      continue;
    }

    const depMin = parseHmsToMinutes(dep.estimatedDeparture);
    if (depMin < 0) continue;

    // Case A: Through-train passing through destination station (joined by tripNumber)
    const destRecord = toByTrip.get(dep.tripNumber);
    if (destRecord && destRecord.estimatedDeparture) {
      const arrMin = parseHmsToMinutes(destRecord.estimatedDeparture);
      const adjustedArrMin = arrMin < depMin && depMin >= 21 * 60 ? arrMin + 1440 : arrMin;
      if (adjustedArrMin > depMin && adjustedArrMin - depMin <= 180) {
        seenTrips.add(dep.tripNumber);
        matched.push({
          tripNumber: dep.tripNumber,
          lineCode: dep.lineCode,
          boundFor: dep.boundFor,
          departureTime: dep.estimatedDeparture.slice(0, 5),
          arrivalTime: destRecord.estimatedDeparture.slice(0, 5),
          departureMinutes: depMin,
          arrivalMinutes: adjustedArrMin,
          durationMinutes: adjustedArrMin - depMin,
          isTerminatingAtDest: false,
        });
        continue;
      }
    }

    // Case B: Train terminating directly at destination station (not listed in dest departure timetable)
    if (
      destNameNorm &&
      dep.boundFor &&
      dep.boundFor.trim().toLowerCase() === destNameNorm &&
      dep.estimatedArrival
    ) {
      const arrMin = parseHmsToMinutes(dep.estimatedArrival);
      // Handle post-midnight wrap if needed (e.g. 23:45 -> 00:30)
      const adjustedArrMin = arrMin < depMin && depMin >= 21 * 60 ? arrMin + 1440 : arrMin;
      if (adjustedArrMin > depMin && adjustedArrMin - depMin <= 180) {
        seenTrips.add(dep.tripNumber);
        matched.push({
          tripNumber: dep.tripNumber,
          lineCode: dep.lineCode,
          boundFor: dep.boundFor,
          departureTime: dep.estimatedDeparture.slice(0, 5),
          arrivalTime: dep.estimatedArrival.slice(0, 5),
          departureMinutes: depMin,
          arrivalMinutes: adjustedArrMin,
          durationMinutes: adjustedArrMin - depMin,
          isTerminatingAtDest: true,
        });
      }
    }
  }

  matched.sort((a, b) => a.departureMinutes - b.departureMinutes);
  return matched;
}

interface TrainStopRecord {
  stationId: string;
  stationCode: string;
  stationName: string;
  timeFormatted: string;
  timeMinutes: number;
  isTerminal?: boolean;
}

interface ResolvedTrainSchedule {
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

async function resolveTrainByNumber(rawQuery: string): Promise<{
  train: ResolvedTrainSchedule | null;
  suggestions: Array<{
    tripNumber: string;
    lineCode: string;
    boundFor: string;
    departureTime: string;
    stationName: string;
  }>;
}> {
  const cleanNum = rawQuery
    .toUpperCase()
    .replace(/^KA[\s.-]*/i, '')
    .replace(/[^A-Z0-9-]/g, '')
    .trim();

  if (!cleanNum || !TRIP_NUMBER_REGEX.test(cleanNum)) {
    return { train: null, suggestions: [] };
  }

  const trainCacheKey = `resolved_train_${cleanNum}`;
  const cachedTrain = getCached<ResolvedTrainSchedule>(trainCacheKey);
  if (cachedTrain) {
    return { train: cachedTrain, suggestions: [] };
  }

  // Step 1: Identify which line owns this tripNumber
  const hintedLines = hintLinesForTripNumber(cleanNum);
  let detectedLine: string | null = null;
  const lineAnchorStations: Record<string, string[]> = {
    B: ['DPB', 'MRI', 'BOO', 'CTA'],
    C: ['JNG', 'MRI', 'THB', 'BKS', 'KPB'],
    R: ['KBY', 'THB', 'SRP', 'PRP'],
    T: ['DU', 'TNG', 'BPR'],
    TP: ['JAKK', 'KPB', 'TPK'],
  };

  // Probe the primary hinted line's anchor stations first for speed
  for (const line of hintedLines) {
    const anchors = lineAnchorStations[line] ?? [];
    const results = await Promise.all(anchors.map((st) => fetchStationTimetableList(st)));
    for (const list of results) {
      const hit = list.find((item) => item.tripNumber.toUpperCase() === cleanNum);
      if (hit) {
        detectedLine = (hit.lineCode || line).toUpperCase();
        break;
      }
    }
    if (detectedLine) break;
  }

  // Fallback probe across all major hubs if not found yet
  if (!detectedLine) {
    const hubLists = await Promise.all(HUB_PROBE_STATIONS.map((st) => fetchStationTimetableList(st)));
    for (const list of hubLists) {
      const hit = list.find((item) => item.tripNumber.toUpperCase() === cleanNum);
      if (hit) {
        detectedLine = hit.lineCode.toUpperCase();
        break;
      }
    }
  }

  if (!detectedLine) {
    // Build helpful prefix/substring suggestions from already-cached hub timetables
    const suggestionMap = new Map<
      string,
      { tripNumber: string; lineCode: string; boundFor: string; departureTime: string; stationName: string }
    >();
    const hubLists = await Promise.all(HUB_PROBE_STATIONS.slice(0, 6).map((st) => fetchStationTimetableList(st)));
    for (const list of hubLists) {
      for (const item of list) {
        if (
          item.tripNumber &&
          !suggestionMap.has(item.tripNumber) &&
          (item.tripNumber.toUpperCase().startsWith(cleanNum) ||
            item.tripNumber.toUpperCase().includes(cleanNum))
        ) {
          const code = item.stationId.replace('KCI-', '');
          suggestionMap.set(item.tripNumber, {
            tripNumber: item.tripNumber,
            lineCode: item.lineCode,
            boundFor: item.boundFor,
            departureTime: item.estimatedDeparture.slice(0, 5),
            stationName: STATION_NAME_BY_CODE[code] ?? code,
          });
          if (suggestionMap.size >= 8) break;
        }
      }
      if (suggestionMap.size >= 8) break;
    }
    return { train: null, suggestions: Array.from(suggestionMap.values()) };
  }

  // Step 2: Fetch every station on the detected line in parallel (all cached 30m)
  const stationCodes = STATIONS_BY_LINE[detectedLine] ?? STATIONS_BY_LINE.B;
  const allStationLists = await Promise.all(
    stationCodes.map(async (code) => ({
      code,
      list: await fetchStationTimetableList(code),
    }))
  );

  const rawHits: Array<{ code: string; item: RawStationTimetableItem; depMin: number }> = [];
  for (const { code, list } of allStationLists) {
    const hit = list.find((it) => it.tripNumber.toUpperCase() === cleanNum);
    if (hit && hit.estimatedDeparture) {
      const depMin = parseHmsToMinutes(hit.estimatedDeparture);
      if (depMin >= 0) {
        rawHits.push({ code, item: hit, depMin });
      }
    }
  }

  if (rawHits.length === 0) {
    return { train: null, suggestions: [] };
  }

  // Handle late-night midnight rollover (e.g., 23:40 -> 00:15)
  const hasLateNight = rawHits.some((h) => h.depMin >= 21 * 60);
  const hasEarlyMorning = rawHits.some((h) => h.depMin <= 3 * 60);
  const normalizedHits = rawHits.map((h) => ({
    ...h,
    sortMin: hasLateNight && hasEarlyMorning && h.depMin <= 3 * 60 ? h.depMin + 1440 : h.depMin,
  }));
  normalizedHits.sort((a, b) => a.sortMin - b.sortMin);

  const stops: TrainStopRecord[] = normalizedHits.map((h) => ({
    stationId: h.code,
    stationCode: h.code,
    stationName: STATION_NAME_BY_CODE[h.code] ?? h.code,
    timeFormatted: h.item.estimatedDeparture.slice(0, 5),
    timeMinutes: h.sortMin,
  }));

  // Append final terminal stop using boundFor + estimatedArrival (since terminal has no departure row)
  const lastHit = normalizedHits[normalizedHits.length - 1];
  const boundForName = lastHit.item.boundFor?.trim() || stops[stops.length - 1].stationName;
  const boundForCode =
    STATION_CODE_BY_NAME_NORM[boundForName.toLowerCase()] ??
    boundForName.slice(0, 4).toUpperCase();

  if (
    lastHit.item.estimatedArrival &&
    stops[stops.length - 1].stationName.toLowerCase() !== boundForName.toLowerCase()
  ) {
    const rawArrMin = parseHmsToMinutes(lastHit.item.estimatedArrival);
    if (rawArrMin >= 0) {
      let arrMin = rawArrMin;
      if (arrMin < lastHit.sortMin - 120) arrMin += 1440;
      if (arrMin >= lastHit.sortMin) {
        stops.push({
          stationId: boundForCode,
          stationCode: boundForCode,
          stationName: STATION_NAME_BY_CODE[boundForCode] ?? boundForName,
          timeFormatted: lastHit.item.estimatedArrival.slice(0, 5),
          timeMinutes: arrMin,
          isTerminal: true,
        });
      }
    }
  }

  const firstStop = stops[0];
  const finalStop = stops[stops.length - 1];
  const resolved: ResolvedTrainSchedule = {
    source: 'shiorilabs',
    tripNumber: lastHit.item.tripNumber,
    kaNumber: `KA ${lastHit.item.tripNumber}`,
    lineCode: detectedLine,
    originStationId: firstStop.stationId,
    originStationName: firstStop.stationName,
    destinationStationId: finalStop.stationId,
    destinationStationName: finalStop.stationName,
    boundFor: boundForName,
    departureTime: firstStop.timeFormatted,
    arrivalTime: finalStop.timeFormatted,
    departureMinutes: firstStop.timeMinutes,
    arrivalMinutes: finalStop.timeMinutes,
    durationMinutes: Math.max(1, finalStop.timeMinutes - firstStop.timeMinutes),
    stops,
  };

  setCached(trainCacheKey, resolved, 30 * 60 * 1000);
  return { train: resolved, suggestions: [] };
}

type CommuterPostCategory = 'gangguan' | 'rekayasa' | 'padat' | 'info';

interface CommuterLinePost {
  id: string;
  text: string;
  publishedLabel: string;
  publishedAtIso?: string;
  category: CommuterPostCategory;
  lineTag?: string;
  url: string;
}

interface CommuterLineSource {
  title: string;
  url: string;
}

interface CommuterLineFeedResponse {
  mode: 'x_api_v2' | 'x_public_index';
  handle: '@CommuterLine';
  fetchedAt: string;
  posts: CommuterLinePost[];
  sources: CommuterLineSource[];
}

const COMMUTER_PROFILE_URL = 'https://x.com/CommuterLine';
const COMMUTER_CACHE_KEY = 'commuterline_official_updates_v2';
const COMMUTER_CACHE_TTL_MS = 3 * 60 * 1000;
const COMMUTER_FORCE_COOLDOWN_MS = 30 * 1000;
let lastCommuterForcedFetchMs = 0;

function sanitizeHttpUrl(raw: unknown, fallback = COMMUTER_PROFILE_URL): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL falls back safely
  }
  return fallback;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    });
}

function classifyCommuterPost(text: string): {
  category: CommuterPostCategory;
  lineTag?: string;
} {
  const lower = text.toLowerCase();
  let category: CommuterPostCategory = 'info';
  if (/(gangguan|kendala|terlambat|antrean|evakuasi|terhambat|perbaikan|sinyal|lampu|listrik|pohon tumbang|banjir)/.test(lower)) {
    category = 'gangguan';
  } else if (/(rekayasa|pola operasi|pengalihan|sebagian|hanya sampai|berakhir di|tukar rangkaian|perubahan jalur|perubahan peron|pindah peron)/.test(lower)) {
    category = 'rekayasa';
  } else if (/(padat|kepadatan|ramai|antre|terkendali|lancar|kondusif)/.test(lower)) {
    category = 'padat';
  }

  let lineTag: string | undefined;
  if (/(bogor|nambo|depok|citayam|manggarai|jakarta kota)/.test(lower)) {
    lineTag = 'Bogor';
  } else if (/(cikarang|bekasi|jatinegara|kampung bandan|pasar senen|sudirman|angke)/.test(lower)) {
    lineTag = 'Cikarang';
  } else if (/(rangkasbitung|serpong|parung panjang|tanah abang|tigaraksa|kebayoran|palmerah)/.test(lower)) {
    lineTag = 'Rangkasbitung';
  } else if (/(tangerang|duri|pesing|batu ceper|poris)/.test(lower)) {
    lineTag = 'Tangerang';
  } else if (/(tanjung priok|ancol)/.test(lower)) {
    lineTag = 'Tanjung Priok';
  }

  return { category, lineTag };
}

function formatWibRelativeLabel(dateMs?: number): string {
  if (!dateMs || !Number.isFinite(dateMs)) return 'Terbaru';
  const diffMin = Math.max(0, Math.round((Date.now() - dateMs) / 60_000));
  if (diffMin < 2) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(dateMs)) + ' WIB'
    );
  } catch {
    return 'Terbaru';
  }
}

async function fetchCommuterLineFromXApi(bearerToken: string): Promise<CommuterLineFeedResponse> {
  const headers = {
    Authorization: `Bearer ${bearerToken}`,
    Accept: 'application/json',
  };

  let userId = getCached<string>('x_commuterline_user_id');
  if (!userId) {
    const userRes = await fetch('https://api.x.com/2/users/by/username/CommuterLine', {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (!userRes.ok) {
      throw new Error(`X API user lookup failed (${userRes.status})`);
    }
    const userJson = (await userRes.json()) as { data?: { id?: string } };
    if (!userJson?.data?.id) {
      throw new Error('X API did not return @CommuterLine user id');
    }
    userId = userJson.data.id;
    setCached('x_commuterline_user_id', userId, 24 * 60 * 60 * 1000);
  }

  const tweetsUrl =
    `https://api.x.com/2/users/${encodeURIComponent(userId)}/tweets` +
    '?max_results=6&exclude=replies,retweets&tweet.fields=created_at,text';
  const tweetsRes = await fetch(tweetsUrl, {
    headers,
    signal: AbortSignal.timeout(8000),
  });
  if (!tweetsRes.ok) {
    throw new Error(`X API timeline failed (${tweetsRes.status})`);
  }

  const tweetsJson = (await tweetsRes.json()) as {
    data?: Array<{ id: string; text: string; created_at?: string }>;
  };
  const rawTweets = Array.isArray(tweetsJson?.data) ? tweetsJson.data : [];
  const posts: CommuterLinePost[] = rawTweets.slice(0, 6).map((tw) => {
    const cleanText = tw.text.replace(/\s+/g, ' ').trim();
    const { category, lineTag } = classifyCommuterPost(cleanText);
    const ts = tw.created_at ? Date.parse(tw.created_at) : NaN;
    return {
      id: `x-${tw.id}`,
      text: cleanText,
      publishedLabel: formatWibRelativeLabel(Number.isNaN(ts) ? undefined : ts),
      publishedAtIso: tw.created_at,
      category,
      lineTag,
      url: sanitizeHttpUrl(`https://x.com/CommuterLine/status/${encodeURIComponent(tw.id)}`),
    };
  });

  return {
    mode: 'x_api_v2',
    handle: '@CommuterLine',
    fetchedAt: new Date().toISOString(),
    posts,
    sources: [{ title: 'X @CommuterLine', url: COMMUTER_PROFILE_URL }],
  };
}

interface ParsedRssItem {
  text: string;
  link: string;
  pubMs: number;
}

function isCustomerSupportReply(text: string): boolean {
  const t = text.trim();
  if (t.startsWith('@')) return true;
  if (/^(selamat\s+(pagi|siang|sore|malam)|halo|hai|mohon\s+maaf\s+atas\s+ketidaknyamanan\s+yang\s+kakak)/i.test(t)) {
    return true;
  }
  return false;
}

async function fetchGoogleNewsRssItems(query: string): Promise<ParsedRssItem[]> {
  const url =
    'https://news.google.com/rss/search?' +
    new URLSearchParams({ q: query, hl: 'id', gl: 'ID', ceid: 'ID:id' }).toString();

  const res = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; geprekka/1.0)',
      Accept: 'application/rss+xml, application/xml, text/xml',
    },
  });
  if (!res.ok) {
    throw new Error(`RSS HTTP ${res.status}`);
  }
  const xml = await res.text();
  const items: ParsedRssItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
    const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);

    if (!titleMatch) continue;
    const rawTitle = decodeXmlEntities(titleMatch[1])
      .replace(/\s+-\s+X\s*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!rawTitle || rawTitle.length < 18 || isCustomerSupportReply(rawTitle)) {
      continue;
    }

    const link = sanitizeHttpUrl(
      linkMatch ? decodeXmlEntities(linkMatch[1]).trim() : COMMUTER_PROFILE_URL
    );
    const pubMs = dateMatch ? Date.parse(dateMatch[1].trim()) : NaN;
    items.push({
      text: rawTitle,
      link,
      pubMs: Number.isNaN(pubMs) ? 0 : pubMs,
    });
  }

  return items;
}

async function fetchCommuterLineFromPublicIndex(): Promise<CommuterLineFeedResponse> {
  const [opsItems, generalItems] = await Promise.all([
    fetchGoogleNewsRssItems('site:x.com/CommuterLine/status "Info Commuter" OR "Info Lintasan" when:14d').catch(
      () => [] as ParsedRssItem[]
    ),
    fetchGoogleNewsRssItems('site:x.com/CommuterLine/status when:14d').catch(
      () => [] as ParsedRssItem[]
    ),
  ]);

  const combined = [...opsItems, ...generalItems];
  if (combined.length === 0) {
    throw new Error('Tidak ada postingan @CommuterLine yang ditemukan.');
  }

  // Sort strictly newest-first and deduplicate by normalized text prefix
  combined.sort((a, b) => b.pubMs - a.pubMs);
  const seenKeys = new Set<string>();
  const unique: ParsedRssItem[] = [];
  for (const item of combined) {
    const key = item.text.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 64);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    unique.push(item);
    if (unique.length >= 6) break;
  }

  const posts: CommuterLinePost[] = unique.map((item, idx) => {
    const { category, lineTag } = classifyCommuterPost(item.text);
    const cleanText = item.text.replace(/[\s—–-]+$/, '').trim();
    const displayText =
      cleanText.length >= 210 && !/[.!?]$/.test(cleanText)
        ? `${cleanText}…`
        : cleanText;
    return {
      id: `pub-${item.pubMs || Date.now()}-${idx}`,
      text: displayText,
      publishedLabel: formatWibRelativeLabel(item.pubMs || undefined),
      publishedAtIso: item.pubMs ? new Date(item.pubMs).toISOString() : undefined,
      category,
      lineTag,
      url: item.link,
    };
  });

  return {
    mode: 'x_public_index',
    handle: '@CommuterLine',
    fetchedAt: new Date().toISOString(),
    posts,
    sources: [{ title: 'X @CommuterLine', url: COMMUTER_PROFILE_URL }],
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');

  // Proxy + full-day arrival/departure matcher for Shiori Labs Commute API
  app.get('/api/kci/trips/:from/:to', async (req, res) => {
    const fromCode = String(req.params.from || '').toUpperCase();
    const toCode = String(req.params.to || '').toUpperCase();

    if (!isValidStationCode(fromCode) || !isValidStationCode(toCode) || fromCode === toCode) {
      res.status(400).json({ error: 'Kode stasiun asal atau tujuan tidak valid.' });
      return;
    }

    try {
      const [tripsPayload, fromList, toList] = await Promise.all([
        fetchUpstreamJson<{ status: number; data: Record<string, unknown> }>(
          `/_internal/trips/KCI-${fromCode}/KCI-${toCode}`,
          5 * 60 * 1000
        ),
        fetchStationTimetableList(fromCode),
        fetchStationTimetableList(toCode),
      ]);

      const tripData = (tripsPayload?.data ?? {}) as {
        from?: { id: string; name: string };
        to?: { id: string; name: string };
        journeys?: Array<{
          legs?: Array<{
            type?: string;
            operator?: string;
            to?: { id: string; name: string };
          }>;
          boardings?: number;
          totalFare?: number;
          totalDistanceM?: number;
        }>;
      };

      const rawJourneys = Array.isArray(tripData.journeys) ? tripData.journeys : [];
      const kciOnlyJourneys = rawJourneys
        .filter((j) => {
          const rideLegs = (j.legs ?? []).filter((l) => l.type === 'RIDE');
          return (
            rideLegs.length > 0 &&
            rideLegs.every((l) => String(l.operator ?? '').toUpperCase() === 'KCI')
          );
        })
        .sort((a, b) => {
          const boardDiff = (a.boardings ?? 99) - (b.boardings ?? 99);
          if (boardDiff !== 0) return boardDiff;
          return (a.totalFare ?? 999999) - (b.totalFare ?? 999999);
        });

      const destName = tripData.to?.name ?? STATION_NAME_BY_CODE[toCode] ?? '';
      const fullDayDirectTrips = matchFullDayDirectTrips(fromList, toList, destName);

      // For transit routes, also match full-day real trains for Leg 1 (origin -> first transfer hub)
      let fullDayFirstLegTrips: MatchedDailyTrip[] = [];
      let firstLegHub: { id: string; name: string } | undefined;
      if (fullDayDirectTrips.length === 0 && kciOnlyJourneys.length > 0) {
        const firstRide = (kciOnlyJourneys[0].legs ?? []).find((l) => l.type === 'RIDE');
        const hubCode = firstRide?.to?.id?.replace('KCI-', '').toUpperCase();
        if (hubCode && isValidStationCode(hubCode) && hubCode !== fromCode && hubCode !== toCode) {
          const hubName = firstRide?.to?.name ?? STATION_NAME_BY_CODE[hubCode] ?? hubCode;
          const hubList = await fetchStationTimetableList(hubCode);
          fullDayFirstLegTrips = matchFullDayDirectTrips(fromList, hubList, hubName);
          firstLegHub = { id: hubCode, name: hubName };
        }
      }

      res.setHeader('Cache-Control', 'public, max-age=120');
      res.json({
        source: 'shiorilabs',
        endpoint: `${UPSTREAM_BASE}/_internal/trips/KCI-${fromCode}/KCI-${toCode}`,
        fetchedAt: new Date().toISOString(),
        from: tripData.from ?? { id: `KCI-${fromCode}`, name: fromCode },
        to: tripData.to ?? { id: `KCI-${toCode}`, name: toCode },
        journeys: kciOnlyJourneys,
        fullDayDirectTrips,
        fullDayFirstLegTrips,
        firstLegHub,
      });
    } catch {
      res.status(502).json({
        error: 'Gagal terhubung ke sumber jadwal saat ini. Gunakan mode offline.',
      });
    }
  });

  // Lookup full station-by-station schedule for a specific train number (e.g. /api/kci/train/1001)
  app.get('/api/kci/train/:tripNumber', async (req, res) => {
    const rawParam = String(req.params.tripNumber || '');
    try {
      const { train, suggestions } = await resolveTrainByNumber(rawParam);
      if (!train) {
        res.status(404).json({
          error: `Nomor kereta "${rawParam}" tidak ditemukan di jadwal KRL hari ini.`,
          suggestions,
        });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(train);
    } catch {
      res.status(502).json({
        error: 'Gagal mencari jadwal nomor kereta saat ini.',
        suggestions: [],
      });
    }
  });

  // Proxy for single-station full day timetable
  app.get('/api/kci/station/:code/timetable', async (req, res) => {
    const code = String(req.params.code || '').toUpperCase();
    if (!isValidStationCode(code)) {
      res.status(400).json({ error: 'Kode stasiun tidak valid.' });
      return;
    }

    try {
      const departures = await fetchStationTimetableList(code);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({
        source: 'shiorilabs',
        stationCode: code,
        fetchedAt: new Date().toISOString(),
        departures,
      });
    } catch {
      res.status(502).json({
        error: 'Gagal memuat jadwal stasiun.',
      });
    }
  });

  // Official @CommuterLine latest updates (Hybrid: X API v2 if X_BEARER_TOKEN is set, else Gemini Google Search grounding)
  app.get('/api/commuterline/updates', async (req, res) => {
    const force = req.query.force === '1';
    const now = Date.now();
    const cached = getCached<CommuterLineFeedResponse>(COMMUTER_CACHE_KEY);

    if (cached && (!force || now - lastCommuterForcedFetchMs < COMMUTER_FORCE_COOLDOWN_MS)) {
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json(cached);
      return;
    }

    if (force) {
      lastCommuterForcedFetchMs = now;
    }

    try {
      const xToken = process.env.X_BEARER_TOKEN?.trim();
      let payload: CommuterLineFeedResponse;

      if (xToken) {
        try {
          payload = await fetchCommuterLineFromXApi(xToken);
        } catch (xErr) {
          console.warn('X API v2 fallback to public index:', xErr instanceof Error ? xErr.message : xErr);
          payload = await fetchCommuterLineFromPublicIndex();
        }
      } else {
        payload = await fetchCommuterLineFromPublicIndex();
      }

      setCached(COMMUTER_CACHE_KEY, payload, COMMUTER_CACHE_TTL_MS);
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.json(payload);
    } catch (err) {
      console.error('Failed to fetch @CommuterLine updates:', err);
      res.status(502).json({
        error: 'Gagal mengambil info terbaru @CommuterLine saat ini. Coba lagi beberapa saat atau buka langsung di X.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            base === 'sw.js' ||
            base === 'sw-push.js' ||
            base === 'manifest.webmanifest' ||
            base === 'index.html'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`geprekka server running on http://localhost:${PORT}`);
  });
}

startServer();
