import { FollowedTrain, ScheduledStop } from '../types/krl';
import { formatMinutes } from './scheduleEngine';

export const FOLLOWED_TRAIN_RETENTION_MS = 2 * 60 * 60 * 1000; // 2 hours after arrival

export interface WibClockInfo {
  minutesFloat: number;
  formattedHms: string;
}

export function getWibClockInfo(nowMs = Date.now()): WibClockInfo {
  const date = new Date(nowMs);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    const s = Number(parts.find((p) => p.type === 'second')?.value ?? '0');
    const pad = (n: number) => String(n).padStart(2, '0');

    return {
      minutesFloat: h * 60 + m + s / 60,
      formattedHms: `${pad(h)}:${pad(m)}:${pad(s)}`,
    };
  } catch {
    const h = date.getHours();
    const m = date.getMinutes();
    const s = date.getSeconds();
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      minutesFloat: h * 60 + m + s / 60,
      formattedHms: `${pad(h)}:${pad(m)}:${pad(s)}`,
    };
  }
}

export function formatEpochWibHHMM(epochMs: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(new Date(epochMs))
      .replace('.', ':');
  } catch {
    const d = new Date(epochMs);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}

export function getAlightStopAndMinutes(train: FollowedTrain): {
  alightStop: ScheduledStop | null;
  alightIdx: number;
  effectiveDepartureMin: number;
  effectiveAlightMin: number;
} {
  const delay = train.delayOffsetMinutes ?? 0;
  const stops = train.stops ?? [];
  const rawIdx = stops.findIndex((s) => s.stationId === train.alightStationId);
  const alightIdx = rawIdx >= 0 ? rawIdx : Math.max(0, stops.length - 1);
  const alightStop = stops[alightIdx] ?? null;

  const baseDep = stops[0]?.timeMinutes ?? train.departureMinutes;
  const baseAlight = alightStop?.timeMinutes ?? train.arrivalMinutes;

  return {
    alightStop,
    alightIdx,
    effectiveDepartureMin: baseDep + delay,
    effectiveAlightMin: baseAlight + delay,
  };
}

/**
 * Computes the exact epoch millisecond timestamp when this followed train reaches
 * the user's selected alight station, anchored to when the user followed it.
 */
export function computeAlightArrivalEpochMs(train: FollowedTrain): number {
  const { effectiveAlightMin } = getAlightStopAndMinutes(train);
  const anchorMs = Number.isFinite(train.followedAtMs) ? train.followedAtMs : Date.now();
  const anchorClock = getWibClockInfo(anchorMs);

  // Determine signed minute difference between scheduled alight time and anchor WIB time.
  // Handle midnight rollover cleanly (e.g., followed at 23:40 for 00:25 arrival, or followed at 00:10 for 23:55 already-arrived).
  let deltaMin = effectiveAlightMin - anchorClock.minutesFloat;
  if (deltaMin < -12 * 60) {
    deltaMin += 24 * 60;
  } else if (deltaMin > 18 * 60) {
    deltaMin -= 24 * 60;
  }

  return Math.round(anchorMs + deltaMin * 60_000);
}

/**
 * Computes the exact epoch millisecond timestamp 2 hours after arrival.
 */
export function computeFollowedTrainExpiryMs(train: FollowedTrain): number {
  const arrivalMs = computeAlightArrivalEpochMs(train);
  return arrivalMs + FOLLOWED_TRAIN_RETENTION_MS;
}

export function withFreshFollowedTimestamps(train: FollowedTrain): FollowedTrain {
  const arrivalEpochMs = computeAlightArrivalEpochMs(train);
  return {
    ...train,
    arrivalEpochMs,
    expiresAtMs: arrivalEpochMs + FOLLOWED_TRAIN_RETENTION_MS,
  };
}

export function isFollowedTrainExpired(train: FollowedTrain, nowMs = Date.now()): boolean {
  const expiresAtMs =
    typeof train.expiresAtMs === 'number' && Number.isFinite(train.expiresAtMs)
      ? train.expiresAtMs
      : computeFollowedTrainExpiryMs(train);
  return nowMs >= expiresAtMs;
}

export interface FollowedTrainSnapshot {
  status: 'waiting' | 'enroute' | 'arrived';
  isArrived: boolean;
  isExpired: boolean;
  alightStationName: string;
  alightTimeFormatted: string;
  departureTimeFormatted: string;
  currentStopName: string;
  nextStopName: string;
  stopsRemainingToAlight: number;
  minutesToDeparture: number;
  minutesToAlight: number;
  percentToAlight: number;
  arrivalEpochMs: number;
  expiresAtMs: number;
  retentionRemainingMin: number;
  expiresAtFormattedWib: string;
}

export function getFollowedTrainSnapshot(
  train: FollowedTrain,
  nowMs = Date.now()
): FollowedTrainSnapshot {
  const delay = train.delayOffsetMinutes ?? 0;
  const stops = train.stops ?? [];
  const { alightStop, alightIdx, effectiveDepartureMin, effectiveAlightMin } =
    getAlightStopAndMinutes(train);

  const arrivalEpochMs =
    typeof train.arrivalEpochMs === 'number' && Number.isFinite(train.arrivalEpochMs)
      ? train.arrivalEpochMs
      : computeAlightArrivalEpochMs(train);
  const expiresAtMs =
    typeof train.expiresAtMs === 'number' && Number.isFinite(train.expiresAtMs)
      ? train.expiresAtMs
      : arrivalEpochMs + FOLLOWED_TRAIN_RETENTION_MS;

  const isExpired = nowMs >= expiresAtMs;
  const durationMin = Math.max(1, effectiveAlightMin - effectiveDepartureMin);
  const departureEpochMs = arrivalEpochMs - durationMin * 60_000;

  const alightStationName = alightStop?.stationName ?? train.destinationName;
  const alightTimeFormatted = formatMinutes(effectiveAlightMin);
  const departureTimeFormatted = formatMinutes(effectiveDepartureMin);
  const expiresAtFormattedWib = formatEpochWibHHMM(expiresAtMs);
  const retentionRemainingMin = Math.max(0, Math.ceil((expiresAtMs - nowMs) / 60_000));

  if (nowMs >= arrivalEpochMs) {
    return {
      status: 'arrived',
      isArrived: true,
      isExpired,
      alightStationName,
      alightTimeFormatted,
      departureTimeFormatted,
      currentStopName: alightStationName,
      nextStopName: alightStationName,
      stopsRemainingToAlight: 0,
      minutesToDeparture: 0,
      minutesToAlight: 0,
      percentToAlight: 100,
      arrivalEpochMs,
      expiresAtMs,
      retentionRemainingMin,
      expiresAtFormattedWib,
    };
  }

  if (nowMs < departureEpochMs) {
    return {
      status: 'waiting',
      isArrived: false,
      isExpired,
      alightStationName,
      alightTimeFormatted,
      departureTimeFormatted,
      currentStopName: stops[0]?.stationName ?? train.originName,
      nextStopName: stops[Math.min(1, Math.max(0, stops.length - 1))]?.stationName ?? alightStationName,
      stopsRemainingToAlight: Math.max(1, alightIdx || 1),
      minutesToDeparture: Math.max(0, (departureEpochMs - nowMs) / 60_000),
      minutesToAlight: Math.max(0, (arrivalEpochMs - nowMs) / 60_000),
      percentToAlight: 0,
      arrivalEpochMs,
      expiresAtMs,
      retentionRemainingMin,
      expiresAtFormattedWib,
    };
  }

  // Enroute: compute current stop relative to departureEpochMs
  const elapsedMin = (nowMs - departureEpochMs) / 60_000;
  const effectiveNowMin = effectiveDepartureMin + elapsedMin;
  let passedIdx = 0;
  for (let i = 0; i < stops.length; i++) {
    if (stops[i].timeMinutes + delay <= effectiveNowMin) {
      passedIdx = i;
    } else {
      break;
    }
  }
  const nextIdx = Math.min(Math.max(0, stops.length - 1), passedIdx + 1);
  const stopsRemaining = Math.max(1, alightIdx - passedIdx);
  const pctToAlight = Math.max(
    0,
    Math.min(100, Math.round((elapsedMin / durationMin) * 100))
  );

  return {
    status: 'enroute',
    isArrived: false,
    isExpired,
    alightStationName,
    alightTimeFormatted,
    departureTimeFormatted,
    currentStopName: stops[passedIdx]?.stationName ?? train.originName,
    nextStopName: stops[nextIdx]?.stationName ?? alightStationName,
    stopsRemainingToAlight: stopsRemaining,
    minutesToDeparture: 0,
    minutesToAlight: Math.max(0, (arrivalEpochMs - nowMs) / 60_000),
    percentToAlight: pctToAlight,
    arrivalEpochMs,
    expiresAtMs,
    retentionRemainingMin,
    expiresAtFormattedWib,
  };
}
