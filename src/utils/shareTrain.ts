import { KRL_LINES, STATION_BY_ID } from '../data/krlData';
import { FollowedTrain, LineId } from '../types/krl';
import { getFollowedTrainSnapshot } from './followedTrainLifecycle';
import { formatMinutes } from './scheduleEngine';

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface ShareTrainPayload {
  kaNumber: string;
  lineId: LineId;
  originStationId: string;
  originName: string;
  destinationStationId: string;
  destinationName: string;
  departureMinutes: number;
  departureFormatted: string;
  arrivalMinutes?: number;
  arrivalFormatted?: string;
  platform?: string;
  statusLine?: string;
  delayOffsetMinutes?: number;
}

export interface ParsedSharedTrainLink {
  kaNumber: string;
  lineId: LineId;
  originStationId: string;
  destinationStationId: string;
  departureMinutes: number;
  arrivalMinutes?: number;
  platform: string;
  delayOffsetMinutes: number;
}

const VALID_LINE_IDS = new Set<LineId>(['B', 'C', 'R', 'T', 'TP']);

function normalizeCode(id: string): string {
  return id.replace(/^KCI-/i, '').trim().toUpperCase();
}

export function buildTrainShareUrl(payload: ShareTrainPayload): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('share', '1');
  url.searchParams.set('ka', payload.kaNumber.replace(/^KA\s*/i, '').trim());
  url.searchParams.set('line', payload.lineId);
  url.searchParams.set('from', normalizeCode(payload.originStationId));
  url.searchParams.set('to', normalizeCode(payload.destinationStationId));
  url.searchParams.set('dep', String(Math.round(payload.departureMinutes)));
  if (typeof payload.arrivalMinutes === 'number' && Number.isFinite(payload.arrivalMinutes)) {
    url.searchParams.set('arr', String(Math.round(payload.arrivalMinutes)));
  }
  if (payload.platform) {
    url.searchParams.set('pf', payload.platform);
  }
  if (payload.delayOffsetMinutes && payload.delayOffsetMinutes !== 0) {
    url.searchParams.set('dly', String(Math.round(payload.delayOffsetMinutes)));
  }
  return url.toString();
}

export function buildTrainShareText(payload: ShareTrainPayload, shareUrl: string): {
  title: string;
  summaryOnly: string;
  fullText: string;
} {
  const lineName = KRL_LINES[payload.lineId]?.shortName ?? `Lin ${payload.lineId}`;
  const kaDisplay = payload.kaNumber.startsWith('KA')
    ? payload.kaNumber
    : `KA ${payload.kaNumber}`;
  const timeRange = payload.arrivalFormatted
    ? `${payload.departureFormatted}–${payload.arrivalFormatted} WIB`
    : `Berangkat ${payload.departureFormatted} WIB`;

  const lines: string[] = [
    `${kaDisplay} · ${lineName}`,
    `${payload.originName} → ${payload.destinationName}`,
    `Jadwal: ${timeRange}${payload.platform ? ` (${payload.platform})` : ''}`,
  ];

  if (payload.statusLine) {
    lines.push(`Status: ${payload.statusLine}`);
  }

  if (payload.delayOffsetMinutes && payload.delayOffsetMinutes !== 0) {
    lines.push(
      payload.delayOffsetMinutes > 0
        ? `Koreksi sinyal: telat +${payload.delayOffsetMinutes} mnt`
        : `Koreksi sinyal: lebih cepat ${Math.abs(payload.delayOffsetMinutes)} mnt`
    );
  }

  const summaryOnly = lines.join('\n');
  const fullText = shareUrl
    ? `${summaryOnly}\nPantau di Geprekka: ${shareUrl}`
    : summaryOnly;

  return {
    title: `${kaDisplay} (${payload.originName} → ${payload.destinationName})`,
    summaryOnly,
    fullText,
  };
}

export function buildFollowedTrainSharePayload(
  train: FollowedTrain,
  nowMs: number = Date.now()
): ShareTrainPayload {
  const snapshot = getFollowedTrainSnapshot(train, nowMs);
  let statusLine: string;

  if (snapshot.isArrived) {
    statusLine = `Sudah tiba di ${snapshot.alightStationName}`;
  } else if (snapshot.status === 'waiting') {
    const mins = Math.max(1, Math.ceil(snapshot.minutesToDeparture));
    statusLine = `Berangkat ±${mins} mnt lagi`;
  } else {
    const mins = Math.max(1, Math.ceil(snapshot.minutesToAlight));
    statusLine =
      snapshot.nextStopName !== snapshot.alightStationName
        ? `Menuju ${snapshot.nextStopName} · ${snapshot.stopsRemainingToAlight} stasiun lagi (±${mins} mnt)`
        : `${snapshot.stopsRemainingToAlight} stasiun lagi ke ${snapshot.alightStationName} (±${mins} mnt)`;
  }

  const delayOffset = train.delayOffsetMinutes ?? 0;

  return {
    kaNumber: train.kaNumber,
    lineId: train.lineId,
    originStationId: train.originStationId,
    originName: train.originName,
    destinationStationId: train.alightStationId,
    destinationName: snapshot.alightStationName,
    departureMinutes: train.departureMinutes + delayOffset,
    departureFormatted: snapshot.departureTimeFormatted,
    arrivalMinutes: train.arrivalMinutes + delayOffset,
    arrivalFormatted: snapshot.alightTimeFormatted,
    platform: train.platform,
    statusLine,
    delayOffsetMinutes: delayOffset,
  };
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback to hidden textarea below (e.g. iframe permissions)
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function shareTrainInfo(payload: ShareTrainPayload): Promise<ShareOutcome> {
  const shareUrl = buildTrainShareUrl(payload);
  const { title, summaryOnly, fullText } = buildTrainShareText(payload, shareUrl);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title,
        text: summaryOnly,
        url: shareUrl,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to clipboard copy when Web Share is blocked (e.g., desktop/iframe)
    }
  }

  const copied = await copyTextWithFallback(fullText);
  return copied ? 'copied' : 'failed';
}

export function parseSharedTrainFromSearch(search: string): ParsedSharedTrainLink | null {
  try {
    const params = new URLSearchParams(search);
    if (params.get('share') !== '1') return null;

    const rawKa = params.get('ka')?.trim();
    const rawFrom = params.get('from')?.trim();
    const rawTo = params.get('to')?.trim();
    const rawDep = params.get('dep')?.trim();
    if (!rawKa || !rawFrom || !rawTo || !rawDep) return null;

    const originStationId = normalizeCode(rawFrom);
    const destinationStationId = normalizeCode(rawTo);
    if (!STATION_BY_ID[originStationId] || !STATION_BY_ID[destinationStationId]) {
      return null;
    }
    if (originStationId === destinationStationId) return null;

    const depMin = Number(rawDep);
    if (!Number.isFinite(depMin) || depMin < 0 || depMin > 2000) return null;

    const rawArr = params.get('arr');
    const parsedArr = rawArr !== null ? Number(rawArr) : undefined;
    const arrivalMinutes =
      parsedArr !== undefined && Number.isFinite(parsedArr) && parsedArr > depMin
        ? parsedArr
        : undefined;

    const rawLine = (params.get('line')?.trim().toUpperCase() ?? '') as LineId;
    const inferredLine: LineId = VALID_LINE_IDS.has(rawLine)
      ? rawLine
      : STATION_BY_ID[originStationId]?.lines[0] ?? 'B';

    const rawDelay = Number(params.get('dly') ?? '0');
    const delayOffsetMinutes = Number.isFinite(rawDelay)
      ? Math.max(-5, Math.min(45, Math.round(rawDelay)))
      : 0;

    const cleanKa = rawKa.startsWith('KA') ? rawKa : `KA ${rawKa}`;
    const platform = params.get('pf')?.trim() || 'Peron 1';

    return {
      kaNumber: cleanKa,
      lineId: inferredLine,
      originStationId,
      destinationStationId,
      departureMinutes: Math.round(depMin),
      arrivalMinutes: arrivalMinutes !== undefined ? Math.round(arrivalMinutes) : undefined,
      platform,
      delayOffsetMinutes,
    };
  } catch {
    return null;
  }
}

export function formatSharedFallbackTime(minutes: number): string {
  return formatMinutes(minutes);
}
