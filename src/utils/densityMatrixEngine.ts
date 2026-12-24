import densityMatrixData from '../data/krlDensityMatrix.json';
import { LINE_SEQUENCES, STATION_BY_ID } from '../data/krlData';
import { GeprekLevel, LineId } from '../types/krl';

export type CommuteDayType = 'WEEKDAY' | 'WEEKEND';
export type CommuteDirection = 'INBOUND' | 'OUTBOUND';

export type DensityTimeBucketId =
  | 'OFF_HOURS'
  | 'EARLY_BIRD'
  | 'MORNING_BUILDUP'
  | 'MORNING_PEAK_CORE'
  | 'MORNING_TAIL'
  | 'MIDDAY_LULL'
  | 'LUNCH_STEADY'
  | 'AFTERNOON_PRE_PEAK'
  | 'EVENING_BUILDUP'
  | 'EVENING_PEAK_CORE'
  | 'EVENING_TAIL'
  | 'LATE_NIGHT';

export interface DensityTimeBucket {
  id: DensityTimeBucketId;
  label: string;
  shortLabel: string;
  startMin: number;
  endMin: number;
  isOperational: boolean;
}

export interface DensityLevelSpec {
  stateKey:
    | 'DENSITY_1_SEPI'
    | 'DENSITY_2_LONGGAR'
    | 'DENSITY_3_SEDANG'
    | 'DENSITY_4_PADAT'
    | 'DENSITY_5_GEPREK';
  label: string;
  shortLabel: string;
  seatChance: string;
  loadPercent: string;
  advice: string;
}

export interface StationDensityModifier {
  delta: number;
  peakDelta: number;
  category:
    | 'MAJOR_HUB'
    | 'CBD_CORE'
    | 'BOTTLENECK'
    | 'TERMINUS'
    | 'ORIGIN_RELIEF'
    | 'HUB_EDGE'
    | 'OUTER_SUBURB';
  note: string;
}

export interface DensityResolutionInput {
  lineId: LineId;
  stationId: string;
  towardStationId?: string;
  minutesWib: number;
  dayType?: CommuteDayType;
  direction?: CommuteDirection;
}

export interface DensityResolution {
  level: GeprekLevel;
  baseLevel: GeprekLevel;
  stationDelta: number;
  stateKey: DensityLevelSpec['stateKey'];
  label: string;
  shortLabel: string;
  seatChance: string;
  loadPercent: string;
  advice: string;
  stationNote: string | null;
  bucketId: DensityTimeBucketId;
  bucketLabel: string;
  dayType: CommuteDayType;
  direction: CommuteDirection;
  directionLabel: string;
  lineId: LineId;
  stationId: string;
}

interface RawDensityMatrix {
  version: string;
  scope: string;
  timezone: string;
  levels: Record<string, DensityLevelSpec>;
  timeBuckets: DensityTimeBucket[];
  lineProfiles: Record<
    LineId,
    {
      name: string;
      inboundLabel: string;
      outboundLabel: string;
      WEEKDAY: Record<CommuteDirection, Record<DensityTimeBucketId, number>>;
      WEEKEND: Record<CommuteDirection, Record<DensityTimeBucketId, number>>;
    }
  >;
  stationModifiers: Record<string, StationDensityModifier>;
}

export const KRL_DENSITY_MATRIX = densityMatrixData as unknown as RawDensityMatrix;

const PEAK_BUCKETS = new Set<DensityTimeBucketId>([
  'MORNING_BUILDUP',
  'MORNING_PEAK_CORE',
  'EVENING_BUILDUP',
  'EVENING_PEAK_CORE',
]);

/** Detect current day type (WEEKDAY vs WEEKEND) in Asia/Jakarta (WIB) */
export function detectJakartaDayType(date = new Date()): CommuteDayType {
  try {
    const weekday = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
    }).format(date);
    return weekday === 'Sat' || weekday === 'Sun' ? 'WEEKEND' : 'WEEKDAY';
  } catch {
    const d = date.getDay();
    return d === 0 || d === 6 ? 'WEEKEND' : 'WEEKDAY';
  }
}

/** Resolve WIB minutes (0..1439) into one of the 12 deterministic time buckets */
export function getDensityTimeBucket(minutesWib: number): DensityTimeBucket {
  const norm = ((Math.floor(minutesWib) % 1440) + 1440) % 1440;
  for (const bucket of KRL_DENSITY_MATRIX.timeBuckets) {
    if (norm >= bucket.startMin && norm < bucket.endMin) {
      return bucket;
    }
  }
  return KRL_DENSITY_MATRIX.timeBuckets[KRL_DENSITY_MATRIX.timeBuckets.length - 1];
}

/**
 * Infer whether a KRL trip on `lineId` from `stationId` toward `towardStationId`
 * is INBOUND (heading toward central Jakarta hubs) or OUTBOUND (heading toward suburbs).
 */
export function inferCommuteDirection(
  lineId: LineId,
  stationId: string,
  towardStationId?: string,
  minutesWib?: number
): CommuteDirection {
  const seq = LINE_SEQUENCES[lineId];
  const fromIdx = seq.indexOf(stationId.toUpperCase());
  const toIdx = towardStationId ? seq.indexOf(towardStationId.toUpperCase()) : -1;

  if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
    const movingUp = toIdx > fromIdx;
    // LINE_SEQUENCES order in krlData.ts:
    // B: JAKK (0) -> BOO (last) => movingDown = INBOUND
    // C: CKR (0) -> BKS -> MRI -> SUD -> THB -> KPB (last) => movingUp = INBOUND
    // R: THB (0) -> KBY -> SRP -> RK (last) => movingDown = INBOUND
    // T: DU (0) -> TNG (last) => movingDown = INBOUND
    // TP: JAKK (0) -> TPK (last) => movingDown = INBOUND
    if (lineId === 'C') {
      return movingUp ? 'INBOUND' : 'OUTBOUND';
    }
    return movingUp ? 'OUTBOUND' : 'INBOUND';
  }

  // Fallback when no destination given: infer dominant commute flow by time of day
  if (minutesWib !== undefined) {
    const norm = ((Math.floor(minutesWib) % 1440) + 1440) % 1440;
    return norm < 13 * 60 ? 'INBOUND' : 'OUTBOUND';
  }
  return 'INBOUND';
}

function clampGeprekLevel(value: number): GeprekLevel {
  if (value <= 1) return 1;
  if (value >= 5) return 5;
  return Math.round(value) as GeprekLevel;
}

/**
 * Deterministic 5-Level Common Density Pattern Resolver:
 * Resolves `(Line + Station + DayType + Direction + TimeBucket)` strictly offline.
 */
export function resolveDensityPattern(input: DensityResolutionInput): DensityResolution {
  const stationCode = input.stationId.toUpperCase();
  const dayType = input.dayType ?? detectJakartaDayType();
  const direction =
    input.direction ??
    inferCommuteDirection(input.lineId, stationCode, input.towardStationId, input.minutesWib);
  const bucket = getDensityTimeBucket(input.minutesWib);

  const lineProfile = KRL_DENSITY_MATRIX.lineProfiles[input.lineId] ?? KRL_DENSITY_MATRIX.lineProfiles.B;
  const rawBase = lineProfile[dayType][direction][bucket.id] ?? 2;
  const baseLevel = clampGeprekLevel(rawBase);

  const modifier = KRL_DENSITY_MATRIX.stationModifiers[stationCode];
  let stationDelta = 0;

  if (modifier && bucket.isOperational) {
    const isPeakBucket = PEAK_BUCKETS.has(bucket.id);
    if (isPeakBucket) {
      // Terminus stations offer seat relief even in peak if boarding at start
      stationDelta = modifier.category === 'TERMINUS' ? modifier.delta : modifier.peakDelta;
    } else if (bucket.id !== 'LATE_NIGHT' && bucket.id !== 'EARLY_BIRD') {
      // During midday/off-peak, only apply mild delta when base is >= 2
      stationDelta = modifier.delta < 0 ? modifier.delta : modifier.delta > 0 && baseLevel >= 3 ? 1 : 0;
    }
  }

  // Off-hours (00:00-04:00) is always Lv.1 (depot sleep)
  const finalLevel: GeprekLevel = bucket.isOperational
    ? clampGeprekLevel(baseLevel + stationDelta)
    : 1;

  const spec = KRL_DENSITY_MATRIX.levels[String(finalLevel)];
  const stationInfo = STATION_BY_ID[stationCode];

  return {
    level: finalLevel,
    baseLevel,
    stationDelta,
    stateKey: spec.stateKey,
    label: spec.label,
    shortLabel: spec.shortLabel,
    seatChance: spec.seatChance,
    loadPercent: spec.loadPercent,
    advice: spec.advice,
    stationNote:
      modifier?.note ??
      (stationInfo
        ? `Pola umum Stasiun ${stationInfo.name} (${lineProfile.name}).`
        : null),
    bucketId: bucket.id,
    bucketLabel: bucket.label,
    dayType,
    direction,
    directionLabel: direction === 'INBOUND' ? lineProfile.inboundLabel : lineProfile.outboundLabel,
    lineId: input.lineId,
    stationId: stationCode,
  };
}

export interface HourlyDensitySlot {
  bucket: DensityTimeBucket;
  resolution: DensityResolution;
}

/** Return the full operational day curve (04:00–24:00 WIB) for a Line + Station + Direction + DayType */
export function getDailyDensityCurve(params: {
  lineId: LineId;
  stationId: string;
  towardStationId?: string;
  dayType?: CommuteDayType;
  direction?: CommuteDirection;
}): HourlyDensitySlot[] {
  const dayType = params.dayType ?? detectJakartaDayType();
  const direction =
    params.direction ??
    inferCommuteDirection(params.lineId, params.stationId, params.towardStationId);

  return KRL_DENSITY_MATRIX.timeBuckets
    .filter((b) => b.isOperational)
    .map((bucket) => ({
      bucket,
      resolution: resolveDensityPattern({
        lineId: params.lineId,
        stationId: params.stationId,
        towardStationId: params.towardStationId,
        minutesWib: bucket.startMin + 15,
        dayType,
        direction,
      }),
    }));
}
