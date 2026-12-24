import {
  KRL_LINES,
  LINE_SEQUENCES,
  STATION_BY_ID,
  TRANSFER_HUB_GUIDES,
} from '../data/krlData';
import {
  CrowdReport,
  CustomModeTimes,
  GeprekLevel,
  LineId,
  ScheduledStop,
  TimeSimulationMode,
  TrainDeparture,
  TrainFormation,
  TransferHubGuide,
} from '../types/krl';
import { resolveDensityPattern } from './densityMatrixEngine';

export const DEFAULT_MODE_TIMES: CustomModeTimes = {
  morning_peak: 7 * 60 + 38, // 07:38 WIB (Mode Berangkat)
  midday: 13 * 60 + 14, // 13:14 WIB (Mode Siang)
  evening_peak: 18 * 60 + 12, // 18:12 WIB (Mode Pulang)
};

export function parseTimeInputToMinutes(hhmm: string): number | null {
  const match = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/** Get current Jakarta time (WIB = UTC+7) in minutes from midnight (0..1439) */
export function getJakartaNowMinutes(
  mode: TimeSimulationMode,
  customTimes: CustomModeTimes = DEFAULT_MODE_TIMES
): number {
  if (mode === 'morning_peak') return customTimes.morning_peak;
  if (mode === 'midday') return customTimes.midday;
  if (mode === 'evening_peak') return customTimes.evening_peak;

  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date());
    const h = (Number(parts.find((p) => p.type === 'hour')?.value ?? '0') || 0) % 24;
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0') || 0;
    return h * 60 + m;
  } catch {
    const now = new Date();
    const utcMin = now.getUTCHours() * 60 + now.getUTCMinutes();
    return (utcMin + 7 * 60) % 1440;
  }
}

export function formatMinutes(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatMinutesAway(
  diffMinutes: number,
  isSimulatedMode = false
): {
  value: string;
  unit: string;
  compact: string;
  isPastToday: boolean;
} {
  if (isSimulatedMode && diffMinutes < -1) {
    return {
      value: 'Besok',
      unit: '',
      compact: 'Jadwal besok',
      isPastToday: true,
    };
  }
  if (diffMinutes <= 0) {
    return {
      value: 'Tiba',
      unit: '',
      compact: 'Segera',
      isPastToday: false,
    };
  }
  if (diffMinutes < 60) {
    return {
      value: String(diffMinutes),
      unit: 'mnt lagi',
      compact: `${diffMinutes} mnt lagi`,
      isPastToday: false,
    };
  }
  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  if (mins === 0) {
    return {
      value: `${hours} jam`,
      unit: 'lagi',
      compact: `${hours} jam lagi`,
      isPastToday: false,
    };
  }
  return {
    value: `${hours}j ${mins}m`,
    unit: 'lagi',
    compact: `${hours}j ${mins}m lagi`,
    isPastToday: false,
  };
}

/** Deterministic pseudo-random helper for consistent bundled Gapeka generation */
function seededNumber(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

/** Determine whether a time (in minutes from midnight) is peak commute hour */
export function isPeakHour(minutes: number): 'morning' | 'evening' | null {
  if (minutes >= 6 * 60 + 15 && minutes <= 9 * 60 + 30) return 'morning';
  if (minutes >= 16 * 60 + 30 && minutes <= 20 * 60 + 15) return 'evening';
  return null;
}

/** Find shared line between two stations, or null if transfer is needed */
export function findDirectLine(originId: string, destinationId: string): LineId | null {
  const origin = STATION_BY_ID[originId];
  const dest = STATION_BY_ID[destinationId];
  if (!origin || !dest || originId === destinationId) return null;

  for (const line of origin.lines) {
    if (dest.lines.includes(line)) {
      return line;
    }
  }
  return null;
}

/** Calculate real KRL Jabodetabek fare (Rp 3.000 first 25 km, +Rp 1.000 each 10 km) */
export function calculateKrlFare(distanceKm: number): number {
  if (distanceKm <= 25) return 3000;
  const extraBlocks = Math.ceil((distanceKm - 25) / 10);
  return 3000 + extraBlocks * 1000;
}

/** Compute route summary across the full KRL Jabodetabek network (direct, 1-hop, or 2-hop transfer) */
export interface RouteLegSummary {
  lineId: LineId;
  fromId: string;
  toId: string;
  km: number;
  stops: number;
}

export interface RouteSummary {
  originId: string;
  destinationId: string;
  isDirect: boolean;
  directLine?: LineId;
  transferHubId?: string;
  transferHubIds?: string[];
  firstLegLine: LineId;
  secondLegLine?: LineId;
  legs?: RouteLegSummary[];
  distanceKm: number;
  fareRp: number;
  estimatedMinutes: number;
  stopsCount: number;
  transferGuide?: TransferHubGuide;
}

function segmentDistance(line: LineId, fromId: string, toId: string): { km: number; stops: number } {
  const seq = LINE_SEQUENCES[line];
  const i1 = seq.indexOf(fromId);
  const i2 = seq.indexOf(toId);
  if (i1 === -1 || i2 === -1) return { km: 10, stops: 4 };
  const s1 = STATION_BY_ID[fromId];
  const s2 = STATION_BY_ID[toId];
  const km1 = s1?.kmFromHub[line] ?? i1 * 2.2;
  const km2 = s2?.kmFromHub[line] ?? i2 * 2.2;
  return {
    km: Math.max(0.8, Math.abs(km2 - km1)),
    stops: Math.abs(i2 - i1),
  };
}

interface GraphEdge {
  to: string;
  line: LineId;
  km: number;
}

/** Build undirected station adjacency graph across all KRL lines */
function buildKrlGraph(): Record<string, GraphEdge[]> {
  const adj: Record<string, GraphEdge[]> = {};
  const lines = Object.keys(LINE_SEQUENCES) as LineId[];
  for (const line of lines) {
    const seq = LINE_SEQUENCES[line];
    for (let i = 0; i < seq.length - 1; i++) {
      const a = seq[i];
      const b = seq[i + 1];
      const { km } = segmentDistance(line, a, b);
      if (!adj[a]) adj[a] = [];
      if (!adj[b]) adj[b] = [];
      adj[a].push({ to: b, line, km });
      adj[b].push({ to: a, line, km });
    }
  }
  return adj;
}

const KRL_GRAPH = buildKrlGraph();

export function computeRouteSummary(originId: string, destinationId: string): RouteSummary | null {
  const origin = STATION_BY_ID[originId];
  const dest = STATION_BY_ID[destinationId];
  if (!origin || !dest || originId === destinationId) return null;

  const directLine = findDirectLine(originId, destinationId);
  if (directLine) {
    const seg = segmentDistance(directLine, originId, destinationId);
    const estimatedMinutes = Math.max(4, Math.round(seg.stops * 3.1));
    return {
      originId,
      destinationId,
      isDirect: true,
      directLine,
      firstLegLine: directLine,
      legs: [{ lineId: directLine, fromId: originId, toId: destinationId, km: seg.km, stops: seg.stops }],
      distanceKm: Number(seg.km.toFixed(1)),
      fareRp: calculateKrlFare(seg.km),
      estimatedMinutes,
      stopsCount: seg.stops,
    };
  }

  // Dijkstra over (stationId, currentLine) states with a small transfer penalty
  // so routes minimize both rail distance and unnecessary transfers
  interface StateNode {
    stationId: string;
    line: LineId | null;
    cost: number;
    km: number;
    stops: number;
    edges: Array<{ from: string; to: string; line: LineId; km: number }>;
  }

  const TRANSFER_PENALTY_KM = 2.5;
  const bestCost = new Map<string, number>();
  const queue: StateNode[] = [
    { stationId: originId, line: null, cost: 0, km: 0, stops: 0, edges: [] },
  ];
  let winner: StateNode | null = null;

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift()!;
    const key = `${cur.stationId}:${cur.line ?? 'START'}`;
    if ((bestCost.get(key) ?? Infinity) < cur.cost) continue;

    if (cur.stationId === destinationId) {
      winner = cur;
      break;
    }

    for (const edge of KRL_GRAPH[cur.stationId] ?? []) {
      const isTransfer = cur.line !== null && cur.line !== edge.line;
      const nextCost = cur.cost + edge.km + (isTransfer ? TRANSFER_PENALTY_KM : 0);
      const nextKey = `${edge.to}:${edge.line}`;
      if (nextCost < (bestCost.get(nextKey) ?? Infinity)) {
        bestCost.set(nextKey, nextCost);
        queue.push({
          stationId: edge.to,
          line: edge.line,
          cost: nextCost,
          km: cur.km + edge.km,
          stops: cur.stops + 1,
          edges: [
            ...cur.edges,
            { from: cur.stationId, to: edge.to, line: edge.line, km: edge.km },
          ],
        });
      }
    }
  }

  if (!winner || winner.edges.length === 0) return null;

  // Compress consecutive edges on the same line into discrete legs
  const legs: RouteLegSummary[] = [];
  for (const e of winner.edges) {
    const last = legs[legs.length - 1];
    if (last && last.lineId === e.line) {
      last.toId = e.to;
      last.km = Number((last.km + e.km).toFixed(2));
      last.stops += 1;
    } else {
      legs.push({
        lineId: e.line,
        fromId: e.from,
        toId: e.to,
        km: Number(e.km.toFixed(2)),
        stops: 1,
      });
    }
  }

  const totalKm = Number(winner.km.toFixed(1));
  const transferHubIds = legs.slice(0, -1).map((l) => l.toId);
  const firstHubId = transferHubIds[0];
  const firstLine = legs[0].lineId;
  const secondLine = legs[1]?.lineId;
  const transferGuide = firstHubId && secondLine
    ? TRANSFER_HUB_GUIDES.find(
        (g) => g.hubId === firstHubId && g.fromLine === firstLine && g.toLine === secondLine
      )
    : undefined;
  const walkMins = transferHubIds.length * (transferGuide ? transferGuide.walkMinutesPeak : 6);
  const estMins = Math.round(winner.stops * 3.1 + walkMins);

  return {
    originId,
    destinationId,
    isDirect: legs.length === 1,
    directLine: legs.length === 1 ? firstLine : undefined,
    transferHubId: firstHubId,
    transferHubIds,
    firstLegLine: firstLine,
    secondLegLine: secondLine,
    legs,
    distanceKm: totalKm,
    fareRp: calculateKrlFare(totalKm),
    estimatedMinutes: estMins,
    stopsCount: winner.stops,
    transferGuide,
  };
}

/** Generate realistic bundled Gapeka departures from a station on a line in a specific direction */
export function getDeparturesForStation(params: {
  stationId: string;
  lineId: LineId;
  towardStationId: string;
  nowMinutes: number;
  count?: number;
  windowStartMinutes?: number;
  windowEndMinutes?: number;
  crowdReports?: CrowdReport[];
}): TrainDeparture[] {
  const {
    stationId,
    lineId,
    towardStationId,
    nowMinutes,
    count = 10,
    windowStartMinutes,
    windowEndMinutes,
    crowdReports = [],
  } = params;

  const seq = LINE_SEQUENCES[lineId];
  const fromIdx = seq.indexOf(stationId);
  const toIdx = seq.indexOf(towardStationId);

  if (fromIdx === -1) return [];

  // Direction: +1 means moving toward higher index in LINE_SEQUENCES, -1 means toward 0
  const dir: 1 | -1 = toIdx !== -1 && toIdx !== fromIdx ? (toIdx > fromIdx ? 1 : -1) : fromIdx < seq.length - 1 ? 1 : -1;

  const terminalId = dir === 1 ? seq[seq.length - 1] : seq[0];
  const terminalStation = STATION_BY_ID[terminalId];
  const lineInfo = KRL_LINES[lineId];

  // Generate full day schedule (04:15 to 23:45)
  const startSearch = windowStartMinutes !== undefined ? windowStartMinutes : Math.max(4 * 60 + 15, nowMinutes - 1);
  const endSearch = windowEndMinutes !== undefined ? windowEndMinutes : 23 * 60 + 50;

  // Deterministic schedule slot generation starting from 04:15
  const slots: number[] = [];
  let cursor = 4 * 60 + 15 + ((fromIdx * 3) % 7);
  let tripSeq = 0;

  while (cursor <= 23 * 60 + 50) {
    slots.push(cursor);
    const peak = isPeakHour(cursor);
    const step = peak ? lineInfo.baseHeadwayPeak : lineInfo.baseHeadwayOffPeak;
    const jitter = Math.round((seededNumber(tripSeq + fromIdx * 17 + lineId.charCodeAt(0)) - 0.5) * 2);
    cursor += Math.max(4, step + jitter);
    tripSeq++;
  }

  const kaBaseByLine: Record<LineId, number> = {
    B: 1000,
    C: 5000,
    R: 1600,
    T: 1900,
    TP: 2200,
  };

  const results: TrainDeparture[] = [];

  for (let i = 0; i < slots.length; i++) {
    const depMin = slots[i];
    if (depMin < startSearch || depMin > endSearch) continue;

    const kaNumValue = kaBaseByLine[lineId] + i * 2 + (dir === 1 ? 0 : 1);
    const kaNumber = `KA ${kaNumValue}`;

    const peak = isPeakHour(depMin);
    const isInboundMorning =
      peak === 'morning' &&
      ((lineId === 'B' && dir === -1) ||
        (lineId === 'C' && dir === 1) ||
        (lineId === 'R' && dir === -1) ||
        (lineId === 'T' && dir === -1));
    const isOutboundEvening =
      peak === 'evening' &&
      ((lineId === 'B' && dir === 1) ||
        (lineId === 'C' && dir === -1) ||
        (lineId === 'R' && dir === 1) ||
        (lineId === 'T' && dir === 1));

    const rand = seededNumber(kaNumValue + fromIdx * 31);

    let geprekLevel: GeprekLevel = resolveDensityPattern({
      lineId,
      stationId,
      towardStationId: terminalId,
      minutesWib: depMin,
    }).level;

    // Override with live crowd report if matching KA or line/station recently reported
    const matchingReports = crowdReports.filter(
      (r) =>
        r.kaNumber === kaNumber ||
        (r.lineId === lineId && r.stationId === stationId && r.minutesAgo <= 12)
    );
    if (matchingReports.length > 0) {
      geprekLevel = matchingReports[0].geprekLevel;
    }

    const formation: TrainFormation =
      lineId === 'B'
        ? rand > 0.25
          ? 12
          : 10
        : lineId === 'C'
          ? rand > 0.45
            ? 12
            : 10
          : lineId === 'TP'
            ? 8
            : rand > 0.5
              ? 10
              : 8;

    const delayMinutes =
      (isInboundMorning || isOutboundEvening) && rand > 0.68
        ? Math.floor(rand * 5) + 2
        : 0;

    // Platform assignment realistic to major hubs
    let platform = dir === 1 ? 'Peron 2' : 'Peron 1';
    if (stationId === 'MRI') {
      platform = lineId === 'B' ? (dir === -1 ? 'Peron 12' : 'Peron 10') : dir === 1 ? 'Peron 6' : 'Peron 7';
    } else if (stationId === 'THB') {
      platform = lineId === 'R' ? 'Peron 5' : dir === 1 ? 'Peron 3' : 'Peron 2';
    } else if (stationId === 'DU') {
      platform = lineId === 'T' ? 'Peron 5' : dir === 1 ? 'Peron 2' : 'Peron 1';
    } else if (stationId === 'JAKK') {
      platform = lineId === 'TP' ? 'Peron 5' : 'Peron 9';
    }

    // Build stop-by-stop timeline from origin station to terminal using real inter-station km distances
    const stops: ScheduledStop[] = [];
    let tCursor = depMin + delayMinutes;
    const stepIdx = dir;
    for (let sIdx = fromIdx; sIdx >= 0 && sIdx < seq.length; sIdx += stepIdx) {
      const st = STATION_BY_ID[seq[sIdx]];
      if (st) {
        stops.push({
          stationId: st.id,
          stationName: st.name,
          stationCode: st.code,
          timeMinutes: tCursor,
          timeFormatted: formatMinutes(tCursor),
        });
      }
      const nextIdx = sIdx + stepIdx;
      if (nextIdx >= 0 && nextIdx < seq.length) {
        const nextSt = STATION_BY_ID[seq[nextIdx]];
        const kmA = st?.kmFromHub[lineId];
        const kmB = nextSt?.kmFromHub[lineId];
        const segKm =
          kmA !== undefined && kmB !== undefined ? Math.abs(kmB - kmA) : 2.1;
        // Typical KRL commercial speed (~35 km/h including dwell -> ~1.75 min/km, min 2 min)
        tCursor += Math.max(2, Math.round(segKm * 1.65 + 0.8));
      }
    }

    // Current train position description
    const effectiveMinutesAway = depMin + delayMinutes - nowMinutes;
    let currentPositionText = `Terjadwal dari ${STATION_BY_ID[dir === 1 ? seq[0] : seq[seq.length - 1]]?.name ?? 'stasiun awal'}`;
    if (effectiveMinutesAway <= 1) {
      currentPositionText = `Masuk peron ${STATION_BY_ID[stationId]?.name}`;
    } else if (effectiveMinutesAway <= 4) {
      const prevIdx = fromIdx - dir;
      const prevSt = prevIdx >= 0 && prevIdx < seq.length ? STATION_BY_ID[seq[prevIdx]] : null;
      currentPositionText = prevSt ? `Berangkat dari ${prevSt.name}` : 'Mendekati peron';
    } else if (effectiveMinutesAway <= 10) {
      const prevIdx2 = fromIdx - dir * 2;
      const prevSt2 = prevIdx2 >= 0 && prevIdx2 < seq.length ? STATION_BY_ID[seq[prevIdx2]] : null;
      currentPositionText = prevSt2 ? `Melintas di ${prevSt2.name}` : 'Dalam perjalanan mendekat';
    }

    const acStatus: TrainDeparture['acStatus'] =
      matchingReports.some((r) => r.tags.includes('AC Panas'))
        ? 'Kurang Dingin'
        : geprekLevel >= 5 && rand > 0.65
          ? 'Sedang'
          : 'Dingin';

    results.push({
      id: `${lineId}-${kaNumValue}-${stationId}`,
      kaNumber,
      lineId,
      originStationId: stationId,
      destinationStationId: terminalId,
      destinationName: terminalStation?.name ?? terminalId,
      departureMinutes: depMin + delayMinutes,
      departureFormatted: formatMinutes(depMin + delayMinutes),
      minutesAway: effectiveMinutesAway,
      platform,
      formation,
      geprekLevel,
      delayMinutes,
      currentPositionText,
      acStatus,
      reportCount: Math.max(matchingReports.length, Math.floor(rand * 7) + (peak ? 3 : 0)),
      stops,
    });

    if (results.length >= count) break;
  }

  return results;
}
