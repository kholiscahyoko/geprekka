import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Clock,
  Footprints,
  Repeat2,
} from 'lucide-react';
import { LINE_SEQUENCES, STATION_BY_ID, TRANSFER_HUB_GUIDES } from '../data/krlData';
import {
  ShioriTripsApiResult,
  ShioriUpcomingDeparture,
  extractHHMM,
  fetchShioriTrips,
  isoToMinutesWib,
  parseShioriLineId,
  pickKciJourney,
} from '../services/shioriApi';
import { CrowdReport, LineId, TrainDeparture, TransferHubGuide } from '../types/krl';
import { resolveDensityPattern } from '../utils/densityMatrixEngine';
import {
  computeRouteSummary,
  formatMinutes,
  getDeparturesForStation,
  isPeakHour,
} from '../utils/scheduleEngine';
import { DataSourceInfoButton } from './DataSourceInfoButton';
import { GeprekMeter, LineMarker } from './GeprekMeter';
import { StationSelect } from './StationSelect';

interface TransitSurvivalProps {
  initialOriginId?: string;
  initialDestId?: string;
  nowMinutes: number;
  crowdReports: CrowdReport[];
  onJumpToCarGuide: (stationId: string) => void;
}

const POPULAR_TRANSFERS: { label: string; from: string; to: string }[] = [
  { label: 'Kebayoran → Bogor (2x Transit)', from: 'KBY', to: 'BOO' },
  { label: 'Depok Baru → Sudirman', from: 'DPB', to: 'SUD' },
  { label: 'Tangerang → Bogor (2x Transit)', from: 'TNG', to: 'BOO' },
  { label: 'Bekasi → Gondangdia', from: 'BKS', to: 'GDD' },
  { label: 'Kebayoran → Sudirman', from: 'KBY', to: 'SUD' },
];

const DELAY_OPTIONS = [0, 4, 8, 12];

interface NormalizedLeg {
  index: number;
  lineId: LineId;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  platformCode?: string;
  minChangeS?: number;
  tripId?: string;
  departureAt?: string;
  arrivalAt?: string;
  headsign?: string;
  upcomingDepartures?: ShioriUpcomingDeparture[];
  stopsCount: number;
  isLive: boolean;
}

interface CandidateConnection {
  train: TrainDeparture;
  arrivalAtNextMin: number;
  arrivalAtNextFormatted: string;
  margin: number;
  status: 'missed' | 'tight' | 'safe';
  isRecommendedCaught: boolean;
}

interface ComputedTransferStep {
  stepNumber: number;
  totalSteps: number;
  hubId: string;
  hubName: string;
  fromLine: LineId;
  toLine: LineId;
  incomingFromId: string;
  incomingFromName: string;
  outgoingToId: string;
  outgoingToName: string;
  isFinalLeg: boolean;
  guide: TransferHubGuide;
  walkMins: number;
  incomingTrainKa: string;
  incomingDepartureFormatted: string;
  arrivalAtHubBaseMin: number;
  arrivalAtHubMin: number;
  readyAtPlatformMin: number;
  effectiveDelayAtStep: number;
  candidates: CandidateConnection[];
  firstSafeConnection: CandidateConnection | undefined;
  caughtConnection: CandidateConnection | undefined;
  missedCount: number;
}

/** Unwrap a clock minute (0..1439) so it is >= refMin - 180 (handles midnight crossings) */
function unwrapMinutes(val: number, refMin: number): number {
  let out = val;
  while (out < refMin - 180) out += 1440;
  return out;
}

/** Resolve transfer hub guide for a hub + line pair without falling back to an unrelated station */
function resolveHubGuide(
  hubId: string,
  fromLine: LineId,
  toLine: LineId,
  liveDeparturePlatform?: string,
  nextTargetId?: string
): TransferHubGuide {
  const exact = TRANSFER_HUB_GUIDES.find(
    (g) => g.hubId === hubId && g.fromLine === fromLine && g.toLine === toLine
  );
  const hubFallback = TRANSFER_HUB_GUIDES.find((g) => g.hubId === hubId);

  // Refine Manggarai C -> B platform based on direction (south toward Bogor vs north toward Jakarta Kota)
  let refinedDepPlatform = liveDeparturePlatform
    ? `Peron ${liveDeparturePlatform}`
    : exact?.departurePlatform;

  if (hubId === 'MRI' && toLine === 'B' && !liveDeparturePlatform && nextTargetId) {
    const seqB = LINE_SEQUENCES.B;
    const mriIdx = seqB.indexOf('MRI');
    const targetIdx = seqB.indexOf(nextTargetId);
    if (mriIdx !== -1 && targetIdx !== -1) {
      refinedDepPlatform = targetIdx > mriIdx ? 'Peron 10–11' : 'Peron 12–13';
    }
  }

  if (exact) {
    return {
      ...exact,
      departurePlatform: refinedDepPlatform ?? exact.departurePlatform,
    };
  }

  const hubName = STATION_BY_ID[hubId]?.name ?? hubId;
  if (hubFallback) {
    return {
      ...hubFallback,
      fromLine,
      toLine,
      departurePlatform: liveDeparturePlatform
        ? `Peron ${liveDeparturePlatform}`
        : hubFallback.departurePlatform,
    };
  }

  return {
    hubId,
    hubName,
    hubCode: hubId,
    fromLine,
    toLine,
    arrivalPlatform: 'Peron Kedatangan',
    arrivalFloor: 'Area Peron Stasiun',
    departurePlatform: liveDeparturePlatform
      ? `Peron ${liveDeparturePlatform}`
      : 'Peron Lanjutan',
    departureFloor: 'Ikuti papan petunjuk arah',
    walkMinutesNormal: 4,
    walkMinutesPeak: 6,
    recommendedCarText: 'Gerbong tengah (Gerbong 4–6) dekat tangga/JPO penyeberangan',
    survivalNote: `Pindah peron di dalam area berbayar Stasiun ${hubName} tanpa tap-out. Perhatikan papan indikator tujuan akhir kereta sebelum naik.`,
  };
}

export function TransitSurvival({
  initialOriginId = 'DPB',
  initialDestId = 'SUD',
  nowMinutes,
  crowdReports,
  onJumpToCarGuide,
}: TransitSurvivalProps) {
  const [originId, setOriginId] = useState<string>(initialOriginId);
  const [destId, setDestId] = useState<string>(initialDestId);
  const [simulatedDelay, setSimulatedDelay] = useState<number>(0);
  const [shioriData, setShioriData] = useState<ShioriTripsApiResult | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setShioriData(null);
    fetchShioriTrips(originId, destId, controller.signal).then((res) => {
      if (!controller.signal.aborted) {
        setShioriData(res);
      }
    });
    return () => controller.abort();
  }, [originId, destId]);

  const route = useMemo(
    () => computeRouteSummary(originId, destId),
    [originId, destId]
  );

  const liveJourney = useMemo(
    () => pickKciJourney(shioriData?.journeys),
    [shioriData]
  );
  const liveRideLegs = useMemo(
    () => (liveJourney?.legs ?? []).filter((l) => l.type === 'RIDE'),
    [liveJourney]
  );

  const hasLiveTransfer = liveRideLegs.length >= 2;
  const peak = isPeakHour(nowMinutes);

  const normalizedLegs = useMemo<NormalizedLeg[]>(() => {
    if (hasLiveTransfer) {
      return liveRideLegs.map((leg, idx) => ({
        index: idx,
        lineId: parseShioriLineId(leg.line),
        fromId: leg.from.id.replace('KCI-', ''),
        fromName: leg.from.name,
        toId: leg.to.id.replace('KCI-', ''),
        toName: leg.to.name,
        platformCode: leg.platformCode,
        minChangeS: leg.minChangeS,
        tripId: leg.tripId,
        departureAt: leg.departureAt,
        arrivalAt: leg.arrivalAt,
        headsign: leg.headsign,
        upcomingDepartures: leg.upcomingDepartures,
        stopsCount: Math.max(1, (leg.stationCount ?? 2) - 1),
        isLive: true,
      }));
    }

    if (route && !route.isDirect && route.legs && route.legs.length >= 2) {
      return route.legs.map((leg, idx) => ({
        index: idx,
        lineId: leg.lineId,
        fromId: leg.fromId,
        fromName: STATION_BY_ID[leg.fromId]?.name ?? leg.fromId,
        toId: leg.toId,
        toName: STATION_BY_ID[leg.toId]?.name ?? leg.toId,
        stopsCount: Math.max(1, leg.stops),
        isLive: false,
      }));
    }

    return [];
  }, [hasLiveTransfer, liveRideLegs, route]);

  const isDirectRoute = normalizedLegs.length < 2;

  const transitFareRp = liveJourney?.totalFare ?? route?.fareRp ?? 3000;
  const transitDistanceKm = liveJourney?.totalDistanceM
    ? Number((liveJourney.totalDistanceM / 1000).toFixed(1))
    : route?.distanceKm ?? 0;
  const transitStopsCount =
    normalizedLegs.reduce((sum, leg) => sum + leg.stopsCount, 0) ||
    route?.stopsCount ||
    0;

  const transferHubNames = useMemo(
    () => normalizedLegs.slice(0, -1).map((l) => STATION_BY_ID[l.toId]?.name ?? l.toName),
    [normalizedLegs]
  );

  // Cascade calculations across ALL transfer hubs (supports 1x, 2x, 3x+ transit)
  const { transferSteps, firstLegSummary, estimatedFinalArrivalMin } = useMemo<{
    transferSteps: ComputedTransferStep[];
    firstLegSummary: {
      kaNumber: string;
      departureMin: number;
      departureFormatted: string;
      arrivalMinBase: number;
    } | null;
    estimatedFinalArrivalMin: number | null;
  }>(() => {
    if (normalizedLegs.length < 2) {
      return { transferSteps: [], firstLegSummary: null, estimatedFinalArrivalMin: null };
    }

    const leg0 = normalizedLegs[0];
    let curKa = '';
    let curDepMin = nowMinutes;
    let curArrMinBase = nowMinutes + leg0.stopsCount * 3;

    if (leg0.isLive && leg0.departureAt && leg0.arrivalAt) {
      curKa = leg0.tripId ? `KA ${leg0.tripId}` : 'KA KRL';
      curDepMin = isoToMinutesWib(leg0.departureAt);
      curArrMinBase = unwrapMinutes(isoToMinutesWib(leg0.arrivalAt), curDepMin);
    } else {
      const offlineLeg0 = getDeparturesForStation({
        stationId: leg0.fromId,
        lineId: leg0.lineId,
        towardStationId: leg0.toId,
        nowMinutes,
        count: 2,
        crowdReports,
      })[0];
      if (offlineLeg0) {
        curKa = offlineLeg0.kaNumber;
        curDepMin = offlineLeg0.departureMinutes;
        const stopAtHub = offlineLeg0.stops.find((s) => s.stationId === leg0.toId);
        curArrMinBase = stopAtHub
          ? stopAtHub.timeMinutes
          : offlineLeg0.departureMinutes + Math.max(6, leg0.stopsCount * 3);
      } else {
        curKa = 'KA KRL';
      }
    }

    const leg0Summary = {
      kaNumber: curKa,
      departureMin: curDepMin,
      departureFormatted: formatMinutes(curDepMin),
      arrivalMinBase: curArrMinBase,
    };

    const steps: ComputedTransferStep[] = [];
    const totalTransfers = normalizedLegs.length - 1;
    let curArrMinActual = curArrMinBase + simulatedDelay;
    let refClock = curDepMin;
    let finalArrival: number | null = null;

    for (let tIdx = 0; tIdx < totalTransfers; tIdx++) {
      const inLeg = normalizedLegs[tIdx];
      const outLeg = normalizedLegs[tIdx + 1];
      const hubId = inLeg.toId;
      const hubName = STATION_BY_ID[hubId]?.name ?? inLeg.toName;
      const isFinalLeg = tIdx === totalTransfers - 1;

      const guide = resolveHubGuide(
        hubId,
        inLeg.lineId,
        outLeg.lineId,
        outLeg.platformCode,
        outLeg.toId
      );

      const walkMins =
        outLeg.isLive && outLeg.minChangeS
          ? Math.max(3, Math.ceil(outLeg.minChangeS / 60) + (peak ? 2 : 0))
          : peak
            ? guide.walkMinutesPeak
            : guide.walkMinutesNormal;

      const readyAtPlatformMin = curArrMinActual + walkMins;
      const effectiveDelayAtStep = Math.max(0, curArrMinActual - curArrMinBase);

      // Gather candidate trains for outLeg
      let rawCandidates: Array<{
        train: TrainDeparture;
        arrivalAtNextMin: number;
      }> = [];

      if (outLeg.isLive) {
        const upList: ShioriUpcomingDeparture[] =
          outLeg.upcomingDepartures && outLeg.upcomingDepartures.length > 0
            ? [...outLeg.upcomingDepartures]
            : outLeg.departureAt && outLeg.arrivalAt
              ? [
                  {
                    departureAt: outLeg.departureAt,
                    arrivalAt: outLeg.arrivalAt,
                    tripId: outLeg.tripId ?? '5001',
                    line: `KCI:${outLeg.lineId}`,
                    headsign: outLeg.headsign ?? outLeg.toName,
                  },
                ]
              : [];

        rawCandidates = upList.map((u, uIdx) => {
          const depMin = unwrapMinutes(isoToMinutesWib(u.departureAt), refClock);
          const arrMin = unwrapMinutes(isoToMinutesWib(u.arrivalAt), depMin);
          const lid = parseShioriLineId(u.line);
          return {
            train: {
              id: `shiori-t${tIdx}-${u.tripId}-${uIdx}`,
              kaNumber: `KA ${u.tripId}`,
              lineId: lid,
              originStationId: hubId,
              destinationStationId: outLeg.toId,
              destinationName: u.headsign,
              departureMinutes: depMin,
              departureFormatted: extractHHMM(u.departureAt),
              minutesAway: depMin - curArrMinActual,
              platform: outLeg.platformCode
                ? `Peron ${outLeg.platformCode}`
                : guide.departurePlatform,
              formation: lid === 'B' ? 12 : 10,
              geprekLevel: resolveDensityPattern({
                lineId: lid,
                stationId: hubId,
                towardStationId: outLeg.toId,
                minutesWib: depMin,
              }).level,
              delayMinutes: 0,
              currentPositionText: `Tiba di ${outLeg.toName} pukul ${extractHHMM(u.arrivalAt)} WIB`,
              acStatus: 'Dingin',
              reportCount: 4,
              stops: [],
            },
            arrivalAtNextMin: arrMin,
          };
        });
      }

      // If offline or live list has no remaining departures after delayed ready time, supplement with offline Gapeka
      if (rawCandidates.length === 0) {
        const offlineList = getDeparturesForStation({
          stationId: hubId,
          lineId: outLeg.lineId,
          towardStationId: outLeg.toId,
          nowMinutes: curArrMinActual,
          windowStartMinutes: Math.max(4 * 60 + 15, curArrMinActual - 2),
          count: 6,
          crowdReports,
        });
        rawCandidates = offlineList.map((train) => {
          const stopAtNext = train.stops.find((s) => s.stationId === outLeg.toId);
          const arrMin = stopAtNext
            ? stopAtNext.timeMinutes
            : train.departureMinutes + Math.max(6, outLeg.stopsCount * 3);
          return {
            train: {
              ...train,
              platform: guide.departurePlatform,
              currentPositionText: `Tiba di ${outLeg.toName} pukul ${formatMinutes(arrMin)} WIB`,
            },
            arrivalAtNextMin: arrMin,
          };
        });
      }

      let foundCaught = false;
      const evaluated: CandidateConnection[] = rawCandidates.map(({ train, arrivalAtNextMin }) => {
        const margin = train.departureMinutes - readyAtPlatformMin;
        const status: 'missed' | 'tight' | 'safe' =
          margin < 0 ? 'missed' : margin <= 2 ? 'tight' : 'safe';
        const isRecommendedCaught = !foundCaught && status !== 'missed';
        if (isRecommendedCaught) foundCaught = true;
        return {
          train,
          arrivalAtNextMin,
          arrivalAtNextFormatted: formatMinutes(arrivalAtNextMin),
          margin,
          status,
          isRecommendedCaught,
        };
      });

      const firstSafeConnection = evaluated.find((c) => c.status === 'safe');
      const caughtConnection = evaluated.find((c) => c.isRecommendedCaught);
      const missedCount = evaluated.filter((c) => c.status === 'missed').length;

      // Baseline next-leg arrival (without delay) to show cascaded shift clearly at next hub
      const baseNextLegArr =
        outLeg.isLive && outLeg.arrivalAt
          ? unwrapMinutes(isoToMinutesWib(outLeg.arrivalAt), refClock)
          : evaluated[0]?.arrivalAtNextMin ?? readyAtPlatformMin + Math.max(8, outLeg.stopsCount * 3);

      steps.push({
        stepNumber: tIdx + 1,
        totalSteps: totalTransfers,
        hubId,
        hubName,
        fromLine: inLeg.lineId,
        toLine: outLeg.lineId,
        incomingFromId: inLeg.fromId,
        incomingFromName: STATION_BY_ID[inLeg.fromId]?.name ?? inLeg.fromName,
        outgoingToId: outLeg.toId,
        outgoingToName: STATION_BY_ID[outLeg.toId]?.name ?? outLeg.toName,
        isFinalLeg,
        guide,
        walkMins,
        incomingTrainKa: curKa,
        incomingDepartureFormatted: formatMinutes(curDepMin),
        arrivalAtHubBaseMin: curArrMinBase,
        arrivalAtHubMin: curArrMinActual,
        readyAtPlatformMin,
        effectiveDelayAtStep,
        candidates: evaluated,
        firstSafeConnection,
        caughtConnection,
        missedCount,
      });

      // Propagate caught train to the next transfer hub (or final destination)
      if (caughtConnection) {
        curKa = caughtConnection.train.kaNumber;
        curDepMin = caughtConnection.train.departureMinutes;
        curArrMinActual = caughtConnection.arrivalAtNextMin;
        curArrMinBase = baseNextLegArr;
        refClock = curDepMin;
        if (isFinalLeg) {
          finalArrival = caughtConnection.arrivalAtNextMin;
        }
      } else {
        const estDur = Math.max(8, outLeg.stopsCount * 3);
        const estDep = readyAtPlatformMin + 8;
        curKa = `Kereta ${outLeg.lineId} berikutnya`;
        curDepMin = estDep;
        curArrMinActual = estDep + estDur;
        curArrMinBase = baseNextLegArr;
        refClock = estDep;
        if (isFinalLeg) {
          finalArrival = curArrMinActual;
        }
      }
    }

    return {
      transferSteps: steps,
      firstLegSummary: leg0Summary,
      estimatedFinalArrivalMin: finalArrival,
    };
  }, [normalizedLegs, nowMinutes, crowdReports, simulatedDelay, peak]);

  return (
    <div className="space-y-6">
      {/* Header + Route Picker */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-neutral-800 dark:bg-[#15181E]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-neutral-950 sm:text-2xl dark:text-white">
              Survival Mode Transit Hub
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              Panduan pindah peron, strategi gerbong, dan koneksi cadangan untuk rute 1x maupun multi-transit.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
              Acuan {formatMinutes(nowMinutes)} WIB
            </span>
            <DataSourceInfoButton isOnlineSource={hasLiveTransfer} align="right" />
          </div>
        </div>

        {/* Popular Commuter Transfer Presets */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {POPULAR_TRANSFERS.map((preset) => {
            const active = originId === preset.from && destId === preset.to;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setOriginId(preset.from);
                  setDestId(preset.to);
                  setSimulatedDelay(0);
                }}
                className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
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

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <StationSelect
            label="Stasiun Asal"
            value={originId}
            excludeStationId={destId}
            onChange={(id) => {
              setOriginId(id);
              setSimulatedDelay(0);
            }}
          />
          <button
            type="button"
            onClick={() => {
              const prevOrigin = originId;
              setOriginId(destId);
              setDestId(prevOrigin);
              setSimulatedDelay(0);
            }}
            aria-label="Tukar stasiun asal dan tujuan"
            className="flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-xs font-semibold text-neutral-800 hover:border-neutral-400 sm:h-12 sm:w-12 sm:px-0 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200"
          >
            <ArrowLeftRight className="h-4 w-4" />
            <span className="sm:hidden">Tukar Arah</span>
          </button>
          <StationSelect
            label="Stasiun Tujuan Akhir"
            value={destId}
            excludeStationId={originId}
            onChange={(id) => {
              setDestId(id);
              setSimulatedDelay(0);
            }}
          />
        </div>

        {/* Accurate Transit Tariff, Distance & Full Multi-Transit Chain */}
        {!isDirectRoute && (
          <div className="mt-4 space-y-4 border-t border-neutral-100 pt-4 dark:border-neutral-800">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="text-neutral-500 dark:text-neutral-400">Tarif Resmi KCI</span>
                <span className="font-mono text-sm font-extrabold tabular-nums text-neutral-950 dark:text-white">
                  Rp {transitFareRp.toLocaleString('id-ID')}
                </span>
                <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">·</span>
                <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                  {transitDistanceKm} km · {transitStopsCount} stasiun
                </span>
                <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">·</span>
                <span className="font-semibold text-[#D92B2B]">
                  {transferSteps.length}x Transit ({transferHubNames.join(' → ')})
                </span>
              </div>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Tarif tunggal 1x tap (tanpa tap-out di semua stasiun transit)
              </span>
            </div>

            {/* Visual Multi-Leg Corridor + Shared Cascading Delay Simulator */}
            <div className="rounded-xl border border-neutral-200 bg-neutral-50/80 p-4 dark:border-neutral-800 dark:bg-[#101318]">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-neutral-950 dark:text-white">
                    Alur Perjalanan ({normalizedLegs.length} Kereta · {transferSteps.length} Stasiun Transit)
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
                    {normalizedLegs.map((leg, idx) => {
                      const isLast = idx === normalizedLegs.length - 1;
                      const stepForHub = !isLast ? transferSteps[idx] : null;
                      return (
                        <div key={`${leg.fromId}-${leg.toId}-${idx}`} className="inline-flex items-center gap-1.5">
                          <LineMarker lineId={leg.lineId} size="sm" />
                          <span className="font-medium text-neutral-700 dark:text-neutral-300">
                            {idx === 0 ? leg.fromName : ''}
                          </span>
                          {idx === 0 && <ArrowRight className="h-3 w-3 text-neutral-400" />}
                          {stepForHub ? (
                            <button
                              type="button"
                              onClick={() => {
                                document
                                  .getElementById(`transit-step-${stepForHub.hubId}-${idx}`)
                                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }}
                              className="inline-flex items-center gap-1 font-bold text-[#D92B2B] underline-offset-2 hover:underline"
                            >
                              <span>
                                Transit {idx + 1}: {stepForHub.hubName}
                              </span>
                            </button>
                          ) : (
                            <span className="font-bold text-neutral-950 dark:text-white">
                              {leg.toName}
                            </span>
                          )}
                          {!isLast && <ArrowRight className="h-3 w-3 text-neutral-400" />}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {firstLegSummary && estimatedFinalArrivalMin !== null && (
                  <div className="shrink-0 text-left sm:text-right">
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Estimasi Berangkat → Tiba Akhir
                    </div>
                    <div className="font-mono text-sm font-bold tabular-nums text-neutral-950 dark:text-white">
                      {firstLegSummary.departureFormatted} → {formatMinutes(estimatedFinalArrivalMin)} WIB
                    </div>
                  </div>
                )}
              </div>

              {/* Shared Cascading Delay Control */}
              <div className="mt-3.5 flex flex-col justify-between gap-2.5 border-t border-neutral-200/80 pt-3.5 sm:flex-row sm:items-center dark:border-neutral-800">
                <div>
                  <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Simulasi Tertahan Sinyal Masuk (Kereta Pertama)
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {transferSteps.length > 1
                      ? `Otomatis menghitung dampak delay secara berantai di ${transferHubNames.join(' dan ')}.`
                      : 'Uji skenario keterlambatan kereta pertama untuk melihat koneksi aman berikutnya.'}
                  </p>
                </div>
                <div className="flex items-center gap-1 self-start rounded-lg bg-white p-1 border border-neutral-200 sm:self-auto dark:border-neutral-800 dark:bg-[#15181E]">
                  {DELAY_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSimulatedDelay(d)}
                      className={`min-h-[32px] rounded-md px-2.5 py-1 font-mono text-xs font-semibold whitespace-nowrap transition-colors ${
                        simulatedDelay === d
                          ? d > 0
                            ? 'bg-[#D92B2B] text-white'
                            : 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      {d === 0 ? 'Tepat' : `+${d} mnt`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {isDirectRoute ? (
        <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15181E]">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Rute Langsung Tanpa Transit
              </h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                Perjalanan dari {STATION_BY_ID[originId]?.name} ke {STATION_BY_ID[destId]?.name} terhubung langsung (±{route?.estimatedMinutes ?? 20} menit · Rp {transitFareRp.toLocaleString('id-ID')}). Pilih stasiun di lin berbeda seperti Kebayoran → Bogor atau Depok Baru → Sudirman untuk melihat panduan transit.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-8">
          {transferSteps.map((step, idx) => (
            <section
              key={`${step.hubId}-${step.fromLine}-${step.toLine}-${idx}`}
              id={`transit-step-${step.hubId}-${idx}`}
              className="scroll-mt-20 space-y-4"
            >
              {/* Transfer Step Heading Banner */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#D92B2B] font-mono text-xs font-extrabold text-white">
                    {step.stepNumber}
                  </span>
                  <h2 className="text-base font-extrabold tracking-tight text-neutral-950 sm:text-lg dark:text-white">
                    {step.totalSteps > 1
                      ? `Transit ${step.stepNumber} dari ${step.totalSteps}: Stasiun ${step.hubName}`
                      : `Transit Hub: Stasiun ${step.hubName}`}
                  </h2>
                  <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
                    ({step.hubId})
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                  <LineMarker lineId={step.fromLine} size="sm" />
                  <ArrowRight className="h-3.5 w-3.5 text-neutral-400" />
                  <LineMarker lineId={step.toLine} size="sm" />
                  <span className="hidden sm:inline">
                    · {step.incomingFromName} → {step.hubName} → {step.outgoingToName}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
                {/* Left: Hub Platform Strategy & Incoming Timing */}
                <div className="space-y-4 lg:col-span-7">
                  <div className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-neutral-800 dark:bg-[#15181E]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                        <Repeat2 className="h-3.5 w-3.5 text-[#D92B2B]" />
                        <span>
                          Pindah dari Lin {step.fromLine} ke Lin {step.toLine} di {step.hubName}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJumpToCarGuide(step.hubId)}
                        className="text-xs font-semibold text-[#D92B2B] hover:underline"
                      >
                        Lihat Denah Gerbong {step.hubName} →
                      </button>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 border-y border-neutral-100 py-5 sm:grid-cols-3 dark:border-neutral-800">
                      <div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400">
                          1. Turun Kereta Tahap {step.stepNumber}
                        </div>
                        <div className="mt-1 font-mono text-base font-bold text-neutral-950 dark:text-white">
                          {step.guide.arrivalPlatform}
                        </div>
                        <div className="text-xs text-neutral-600 dark:text-neutral-400">
                          {step.guide.arrivalFloor}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400">
                          2. Waktu Pindah Peron
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 font-mono text-base font-bold text-neutral-950 dark:text-white">
                          <Footprints className="h-4 w-4 text-[#D92B2B]" />
                          {step.walkMins} menit
                        </div>
                        <div className="text-xs text-neutral-600 dark:text-neutral-400">
                          {peak ? 'Estimasi padat jam sibuk' : 'Estimasi kondisi normal'}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400">
                          3. Naik Kereta Tahap {step.stepNumber + 1}
                        </div>
                        <div className="mt-1 font-mono text-base font-bold text-neutral-950 dark:text-white">
                          {step.guide.departurePlatform}
                        </div>
                        <div className="text-xs text-neutral-600 dark:text-neutral-400">
                          {step.guide.departureFloor}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 text-sm">
                      <div className="font-semibold text-neutral-950 dark:text-white">
                        Strategi Gerbong: {step.guide.recommendedCarText}
                      </div>
                      <p className="leading-relaxed text-neutral-600 dark:text-neutral-400">
                        {step.guide.survivalNote}
                      </p>
                    </div>

                    {/* Incoming Train Arrival & Platform Ready Timing */}
                    <div className="mt-5 rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-[#101318]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                        <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                          Tahap {step.stepNumber}: {step.incomingTrainKa} dari {step.incomingFromName} ({step.incomingDepartureFormatted} WIB)
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
                          Tiba {step.hubName}: {formatMinutes(step.arrivalAtHubMin)} WIB
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                        <span>
                          Siap di {step.guide.departurePlatform} pukul{' '}
                          <strong className="font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                            {formatMinutes(step.readyAtPlatformMin)} WIB
                          </strong>{' '}
                          (setelah {step.walkMins} mnt jalan)
                        </span>
                        {step.effectiveDelayAtStep > 0 && (
                          <span className="font-semibold text-[#D92B2B]">
                            {step.stepNumber === 1
                              ? `Termasuk delay +${step.effectiveDelayAtStep} mnt`
                              : `Dampak berantai +${step.effectiveDelayAtStep} mnt`}
                          </span>
                        )}
                      </div>
                    </div>

                    {step.missedCount > 0 && step.firstSafeConnection && (
                      <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-800/70 dark:bg-amber-950/25">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
                        <div className="text-sm">
                          <div className="font-bold text-amber-950 dark:text-amber-200">
                            {step.missedCount} kereta lanjutan awal di {step.hubName} berisiko terlewat
                          </div>
                          <p className="mt-0.5 text-xs leading-relaxed text-amber-900/90 dark:text-amber-300/90">
                            Jangan terburu-buru di tangga. Koneksi aman berikutnya adalah{' '}
                            <strong className="font-mono">{step.firstSafeConnection.train.kaNumber}</strong> pukul{' '}
                            <strong className="font-mono">
                              {step.firstSafeConnection.train.departureFormatted} WIB
                            </strong>{' '}
                            di {step.firstSafeConnection.train.platform} (margin aman +{step.firstSafeConnection.margin} mnt).
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Connection Board for THIS Transfer Hub */}
                <aside className="rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15181E] lg:col-span-5">
                  <div className="border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                        Koneksi dari {step.hubName}
                      </h3>
                      <LineMarker lineId={step.toLine} size="sm" />
                    </div>
                    <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                      {step.isFinalLeg
                        ? `Menuju tujuan akhir ${step.outgoingToName}`
                        : `Menuju transit berikutnya di ${step.outgoingToName}`}{' '}
                      · siap {formatMinutes(step.readyAtPlatformMin)} WIB
                    </p>
                  </div>

                  {step.candidates.length === 0 ? (
                    <div className="px-5 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                      <Clock className="mx-auto mb-2 h-6 w-6 text-neutral-400" />
                      Tidak ada koneksi kereta lanjutan pada jam ini.
                    </div>
                  ) : (
                    <div className="max-h-[420px] divide-y divide-neutral-100 overflow-y-auto dark:divide-neutral-800/80">
                      {step.candidates.map((cand) => (
                        <div
                          key={cand.train.id}
                          className={`px-5 py-3.5 ${
                            cand.status === 'missed'
                              ? 'opacity-50'
                              : cand.isRecommendedCaught
                                ? 'bg-emerald-50/40 dark:bg-emerald-950/15'
                                : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-baseline gap-2.5">
                              <span className="font-mono text-lg font-bold tabular-nums text-neutral-950 dark:text-white">
                                {cand.train.departureFormatted}
                              </span>
                              <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
                                {cand.train.kaNumber} · {cand.train.platform}
                              </span>
                            </div>
                            <span
                              className={`text-xs font-bold whitespace-nowrap ${
                                cand.status === 'safe'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : cand.status === 'tight'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-red-700 dark:text-red-400'
                              }`}
                            >
                              {cand.status === 'safe'
                                ? `Aman (+${cand.margin} mnt)`
                                : cand.status === 'tight'
                                  ? `Mepet (+${cand.margin} mnt)`
                                  : 'Terlewat'}
                            </span>
                          </div>

                          <div className="mt-1 flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                            <span className="min-w-0 truncate">
                              Tiba {step.outgoingToName} {cand.arrivalAtNextFormatted} WIB
                              {cand.isRecommendedCaught && !step.isFinalLeg
                                ? ' · Acuan transit berikut'
                                : ''}
                            </span>
                            <div className="shrink-0">
                              <GeprekMeter level={cand.train.geprekLevel} minimal />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </aside>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
