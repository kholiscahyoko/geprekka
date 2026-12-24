import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageSquarePlus,
  Moon,
  Pencil,
  Plus,
  Radio,
  Repeat2,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Sun,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { KRL_LINES, STATION_BY_ID } from '../data/krlData';
import {
  ShioriTripsApiResult,
  extractHHMM,
  fetchShioriTrips,
  isoToMinutesWib,
  parseShioriLineId,
  pickKciJourney,
} from '../services/shioriApi';
import {
  CrowdReport,
  CustomModeTimes,
  FavoriteRoute,
  FollowedTrain,
  GeprekLevel,
  LineId,
  ScheduledStop,
  TimeSimulationMode,
  TrainDeparture,
} from '../types/krl';
import { resolveDensityPattern } from '../utils/densityMatrixEngine';
import {
  computeRouteSummary,
  formatMinutes,
  formatMinutesAway,
  getDeparturesForStation,
  parseTimeInputToMinutes,
} from '../utils/scheduleEngine';
import { ShareOutcome, ShareTrainPayload } from '../utils/shareTrain';
import { ChickenMascot } from './ChickenMascot';
import { CommuterLineFeedCard } from './CommuterLineFeedCard';
import { DataSourceInfoButton } from './DataSourceInfoButton';
import { DensityPatternStrip } from './DensityPatternStrip';
import { FollowedTrainHomePanel } from './FollowedTrainHomePanel';
import { GeprekMeter, LineMarker, ScaleStyleSwitcher } from './GeprekMeter';
import { ShareTrainButton } from './ShareTrainButton';
import { SiGeprekDock } from './SiGeprekDock';
import { StationSelect } from './StationSelect';

interface CommuteHomeProps {
  homeStationId: string;
  workStationId: string;
  isReturnTrip: boolean;
  onChangeHome: (id: string) => void;
  onChangeWork: (id: string) => void;
  onSwapDirection: () => void;
  onApplyPresetRoute: (homeId: string, workId: string) => void;
  favoriteRoutes: FavoriteRoute[];
  defaultFavoriteRouteId: string | null;
  onSaveFavoriteRoute: (
    payload: Omit<FavoriteRoute, 'id'> & { id?: string },
    setAsDefault: boolean
  ) => void;
  onDeleteFavoriteRoute: (id: string) => void;
  onToggleDefaultFavorite: (id: string) => void;
  nowMinutes: number;
  liveNowMinutes: number;
  timeMode: TimeSimulationMode;
  customModeTimes: CustomModeTimes;
  onChangeTimeMode: (mode: TimeSimulationMode) => void;
  onUpdateModeTime: (key: keyof CustomModeTimes, minutes: number) => void;
  onResetModeTimes: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  crowdReports: CrowdReport[];
  onUpvoteReport: (id: string) => void;
  onOpenReportForTrain: (train: TrainDeparture | null) => void;
  followedTrain: FollowedTrain | null;
  followedKaNumber: string | null;
  onOpenFollowedTracker: () => void;
  onStopFollowingTrain: () => void;
  onFollowTrain: (
    train: TrainDeparture,
    alightStationId?: string,
    arrivalMinutesOverride?: number
  ) => void;
  onJumpToTransit: (originId: string, destId: string) => void;
  onJumpToCarGuide: (stationId: string) => void;
  onShareResult?: (outcome: ShareOutcome, payload: ShareTrainPayload) => void;
}

const MODE_TIME_FIELDS: {
  key: keyof CustomModeTimes;
  label: string;
  shortPrefix: string;
  hint: string;
}[] = [
  {
    key: 'morning_peak',
    label: 'Mode Berangkat',
    shortPrefix: 'Berangkat',
    hint: 'Jam berangkat pagi (arah asal → tujuan)',
  },
  {
    key: 'midday',
    label: 'Mode Siang',
    shortPrefix: 'Siang',
    hint: 'Batas & jadwal perjalanan siang hari',
  },
  {
    key: 'evening_peak',
    label: 'Mode Pulang',
    shortPrefix: 'Pulang',
    hint: 'Jam pulang sore (otomatis tukar arah)',
  },
];

const LABEL_SUGGESTIONS = ['Kerja', 'Kuliah', 'Kantor', 'Rumah', 'Lainnya'];

interface DisplayTrain extends TrainDeparture {
  arrivalFormatted?: string;
  durationMinutes?: number;
  isTerminatingAtDest?: boolean;
  isLiveApi?: boolean;
}

function estimateGeprekForTrip(
  depMin: number,
  lineId: LineId,
  kaNumber: string,
  stationId: string,
  crowdReports: CrowdReport[],
  towardStationId?: string
): GeprekLevel {
  const matched = crowdReports.find(
    (r) =>
      r.kaNumber === kaNumber ||
      (r.lineId === lineId && r.stationId === stationId && r.minutesAgo <= 12)
  );
  if (matched) return matched.geprekLevel;
  return resolveDensityPattern({
    lineId,
    stationId,
    towardStationId,
    minutesWib: depMin,
  }).level;
}

export function CommuteHome({
  homeStationId,
  workStationId,
  isReturnTrip,
  onChangeHome,
  onChangeWork,
  onSwapDirection,
  onApplyPresetRoute,
  favoriteRoutes,
  defaultFavoriteRouteId,
  onSaveFavoriteRoute,
  onDeleteFavoriteRoute,
  onToggleDefaultFavorite,
  nowMinutes,
  liveNowMinutes,
  timeMode,
  customModeTimes,
  onChangeTimeMode,
  onUpdateModeTime,
  onResetModeTimes,
  darkMode,
  onToggleDarkMode,
  crowdReports,
  onUpvoteReport,
  onOpenReportForTrain,
  followedTrain,
  followedKaNumber,
  onOpenFollowedTracker,
  onStopFollowingTrain,
  onFollowTrain,
  onJumpToTransit,
  onJumpToCarGuide,
  onShareResult,
}: CommuteHomeProps) {
  const [expandedTrainId, setExpandedTrainId] = useState<string | null>(null);
  const [reportFilter, setReportFilter] = useState<'route' | 'all'>('all');
  const [shioriData, setShioriData] = useState<ShioriTripsApiResult | null>(null);
  const [isLoadingApi, setIsLoadingApi] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [settingsTab, setSettingsTab] = useState<'routes' | 'times'>('routes');
  const [editingRouteId, setEditingRouteId] = useState<string | 'new' | null>(null);
  const [draftLabel, setDraftLabel] = useState<string>('');
  const [draftFrom, setDraftFrom] = useState<string>(homeStationId);
  const [draftTo, setDraftTo] = useState<string>(workStationId);
  const [draftDefault, setDraftDefault] = useState<boolean>(false);

  const openNewFavoriteForm = () => {
    setSettingsOpen(true);
    setSettingsTab('routes');
    setEditingRouteId('new');
    setDraftLabel('');
    setDraftFrom(homeStationId);
    setDraftTo(workStationId);
    setDraftDefault(favoriteRoutes.length === 0);
  };

  const openEditFavoriteForm = (fav: FavoriteRoute) => {
    setEditingRouteId(fav.id);
    setDraftLabel(fav.label);
    setDraftFrom(fav.fromStationId);
    setDraftTo(fav.toStationId);
    setDraftDefault(defaultFavoriteRouteId === fav.id);
  };

  const handleSubmitFavorite = () => {
    if (!draftFrom || !draftTo || draftFrom === draftTo) return;
    onSaveFavoriteRoute(
      {
        id: editingRouteId && editingRouteId !== 'new' ? editingRouteId : undefined,
        label: draftLabel.trim() || 'Rute Favorit',
        fromStationId: draftFrom,
        toStationId: draftTo,
      },
      draftDefault
    );
    setEditingRouteId(null);
  };

  const originId = isReturnTrip ? workStationId : homeStationId;
  const destId = isReturnTrip ? homeStationId : workStationId;

  const originStation = STATION_BY_ID[originId];
  const destStation = STATION_BY_ID[destId];

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingApi(true);
    setShioriData(null);

    fetchShioriTrips(originId, destId, controller.signal).then((result) => {
      if (!controller.signal.aborted) {
        setShioriData(result);
        setIsLoadingApi(false);
      }
    });

    return () => controller.abort();
  }, [originId, destId]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
        setEditingRouteId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen]);

  const fallbackRoute = useMemo(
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

  const activeLineId: LineId = liveRideLegs[0]?.line
    ? parseShioriLineId(liveRideLegs[0].line)
    : fallbackRoute?.firstLegLine ?? originStation?.lines[0] ?? 'B';

  const secondLineId: LineId | undefined = liveRideLegs[1]?.line
    ? parseShioriLineId(liveRideLegs[1].line)
    : fallbackRoute?.secondLegLine;

  const isDirectRoute = liveJourney
    ? liveRideLegs.length <= 1
    : fallbackRoute?.isDirect ?? true;

  const transferHubCode = liveRideLegs[0]?.to?.id
    ? liveRideLegs[0].to.id.replace('KCI-', '')
    : fallbackRoute?.transferHubId;

  const routeChainLegs = useMemo<Array<{ lineId: LineId; toHubId?: string; toHubName?: string }>>(() => {
    if (liveRideLegs.length > 0) {
      return liveRideLegs.map((l, idx) => {
        const isLast = idx === liveRideLegs.length - 1;
        const hubId = l.to.id.replace('KCI-', '');
        return {
          lineId: parseShioriLineId(l.line),
          toHubId: isLast ? undefined : hubId,
          toHubName: isLast ? undefined : (STATION_BY_ID[hubId]?.name ?? l.to.name),
        };
      });
    }
    if (fallbackRoute?.legs && fallbackRoute.legs.length > 0) {
      return fallbackRoute.legs.map((l, idx) => {
        const isLast = idx === fallbackRoute.legs!.length - 1;
        return {
          lineId: l.lineId,
          toHubId: isLast ? undefined : l.toId,
          toHubName: isLast ? undefined : (STATION_BY_ID[l.toId]?.name ?? l.toId),
        };
      });
    }
    return [{ lineId: activeLineId }];
  }, [liveRideLegs, fallbackRoute, activeLineId]);

  const allTransferHubNames = useMemo(
    () =>
      routeChainLegs
        .map((l) => l.toHubName)
        .filter((name): name is string => Boolean(name)),
    [routeChainLegs]
  );

  const targetFirstLegId = isDirectRoute ? destId : transferHubCode ?? destId;

  // Build departures list: prioritize real Shiori Labs fullDayDirectTrips / liveJourney, else offline Gapeka
  const { departures, dataSourceLabel } = useMemo<{
    departures: DisplayTrain[];
    dataSourceLabel: string;
  }>(() => {
    const firstLeg = liveRideLegs[0];
    const primaryStops: ScheduledStop[] =
      firstLeg?.stops && firstLeg?.stopTimes
        ? firstLeg.stops.map((st, idx) => {
            const hhmm = extractHHMM(firstLeg.stopTimes?.[idx]);
            return {
              stationId: st.id.replace('KCI-', ''),
              stationName: st.name,
              stationCode: st.id.replace('KCI-', ''),
              timeMinutes: isoToMinutesWib(firstLeg.stopTimes?.[idx]),
              timeFormatted: hhmm,
            };
          })
        : [];

    // 1. If we have full-day matched direct trips from Shiori Labs (e.g. all 65 KBY -> TGS trips!)
    if (shioriData && shioriData.fullDayDirectTrips.length > 0 && isDirectRoute) {
      const upcoming = shioriData.fullDayDirectTrips.filter(
        (t) => t.departureMinutes >= nowMinutes - 1
      );
      const list = upcoming.slice(0, 8).map((t, idx): DisplayTrain => {
        const lid = parseShioriLineId(t.lineCode);
        const kaNumber = `KA ${t.tripNumber}`;
        const matchesPrimaryLive = firstLeg?.tripId === t.tripNumber;
        const stopsForTrain: ScheduledStop[] =
          matchesPrimaryLive && primaryStops.length > 0
            ? primaryStops
            : primaryStops.length > 0
              ? primaryStops.map((s, sIdx) => {
                  const baseDep = primaryStops[0].timeMinutes;
                  const delta = s.timeMinutes - baseDep;
                  const estMin = t.departureMinutes + Math.max(0, delta);
                  return {
                    ...s,
                    timeMinutes: estMin,
                    timeFormatted:
                      sIdx === primaryStops.length - 1
                        ? t.arrivalTime
                        : formatMinutes(estMin),
                  };
                })
              : [];

        return {
          id: `shiori-day-${t.tripNumber}-${idx}`,
          kaNumber,
          lineId: lid,
          originStationId: originId,
          destinationStationId: destId,
          destinationName: t.boundFor,
          departureMinutes: t.departureMinutes,
          departureFormatted: t.departureTime,
          arrivalFormatted: t.arrivalTime,
          durationMinutes: t.durationMinutes,
          minutesAway: t.departureMinutes - liveNowMinutes,
          platform: firstLeg?.platformCode ? `Peron ${firstLeg.platformCode}` : 'Peron 1',
          formation: lid === 'B' ? 12 : 10,
          geprekLevel: estimateGeprekForTrip(
            t.departureMinutes,
            lid,
            kaNumber,
            originId,
            crowdReports,
            destId
          ),
          delayMinutes: 0,
          currentPositionText: t.isTerminatingAtDest
            ? `Kereta tujuan akhir ${destStation?.name ?? destId}`
            : `Lanjut hingga ${t.boundFor}`,
          acStatus: 'Dingin',
          reportCount: 4,
          stops: stopsForTrain,
          isTerminatingAtDest: t.isTerminatingAtDest,
          isLiveApi: true,
        };
      });

      if (list.length > 0) {
        return {
          departures: list,
          dataSourceLabel: `${shioriData.fullDayDirectTrips.length} kereta langsung/hari`,
        };
      }
    }

    // 2. If multi-leg journey (e.g. DPB -> SUD via Manggarai) in live mode, use Shiori Labs live upcomingDepartures
    if (shioriData && firstLeg && timeMode === 'live') {
      const upList =
        firstLeg.upcomingDepartures && firstLeg.upcomingDepartures.length > 0
          ? firstLeg.upcomingDepartures
          : [
              {
                departureAt: firstLeg.departureAt ?? '',
                arrivalAt: firstLeg.arrivalAt ?? '',
                tripId: firstLeg.tripId ?? '',
                line: firstLeg.line ?? 'KCI:B',
                headsign: firstLeg.headsign ?? destStation?.name ?? destId,
              },
            ];

      const list = upList
        .map((u, idx): DisplayTrain => {
          const lid = parseShioriLineId(u.line);
          const depMin = isoToMinutesWib(u.departureAt);
          // For multi-leg trips, match full-journey arrival from moreDepartures if available
          const journeyArrIso =
            idx === 0
              ? liveJourney?.arrivalAt ?? u.arrivalAt
              : liveJourney?.moreDepartures?.[idx - 1]?.arrivalAt ?? u.arrivalAt;
          const arrMin = isoToMinutesWib(journeyArrIso);
          const dur = arrMin > depMin ? arrMin - depMin : Math.max(5, arrMin + 1440 - depMin);
          const kaNumber = u.tripId ? `KA ${u.tripId}` : 'KA KRL';

          return {
            id: `shiori-live-${u.tripId || idx}-${idx}`,
            kaNumber,
            lineId: lid,
            originStationId: originId,
            destinationStationId: destId,
            destinationName: u.headsign,
            departureMinutes: depMin,
            departureFormatted: extractHHMM(u.departureAt),
            arrivalFormatted: extractHHMM(journeyArrIso),
            durationMinutes: dur,
            minutesAway: depMin - liveNowMinutes,
            platform: firstLeg.platformCode ? `Peron ${firstLeg.platformCode}` : 'Peron 1',
            formation: lid === 'B' ? 12 : 10,
            geprekLevel: estimateGeprekForTrip(
              depMin,
              lid,
              kaNumber,
              originId,
              crowdReports,
              targetFirstLegId
            ),
            delayMinutes: 0,
            currentPositionText:
              idx === 0 && !isDirectRoute && transferHubCode
                ? `Transit di ${STATION_BY_ID[transferHubCode]?.name ?? transferHubCode} pukul ${extractHHMM(firstLeg.arrivalAt)}`
                : `Arah ${u.headsign}`,
            acStatus: 'Dingin',
            reportCount: 5,
            stops: idx === 0 ? primaryStops : [],
            isLiveApi: true,
          };
        })
        .filter((item) => item.departureMinutes >= liveNowMinutes - 1);

      if (list.length > 0) {
        return {
          departures: list,
          dataSourceLabel: '',
        };
      }
    }

    // 2b. For transit routes in Berangkat/Siang/Pulang mode, use real full-day Leg 1 Shiori timetable
    if (
      shioriData &&
      !isDirectRoute &&
      shioriData.fullDayFirstLegTrips &&
      shioriData.fullDayFirstLegTrips.length > 0
    ) {
      const hubName =
        shioriData.firstLegHub?.name ??
        (transferHubCode ? STATION_BY_ID[transferHubCode]?.name : undefined) ??
        'Stasiun Transit';
      const extraAfterHubMin = Math.max(
        10,
        (fallbackRoute?.estimatedMinutes ?? 35) -
          (shioriData.fullDayFirstLegTrips[0]?.durationMinutes ?? 15)
      );
      const upcomingLeg1 = shioriData.fullDayFirstLegTrips.filter(
        (t) => t.departureMinutes >= nowMinutes - 1
      );
      const list = upcomingLeg1.slice(0, 8).map((t, idx): DisplayTrain => {
        const lid = parseShioriLineId(t.lineCode);
        const kaNumber = `KA ${t.tripNumber}`;
        const estFinalArrMin = t.arrivalMinutes + extraAfterHubMin;
        const stopsForTrain: ScheduledStop[] =
          primaryStops.length > 0
            ? primaryStops.map((s, sIdx) => {
                const baseDep = primaryStops[0].timeMinutes;
                const delta = s.timeMinutes - baseDep;
                const estMin = t.departureMinutes + Math.max(0, delta);
                return {
                  ...s,
                  timeMinutes: estMin,
                  timeFormatted:
                    sIdx === primaryStops.length - 1
                      ? t.arrivalTime
                      : formatMinutes(estMin),
                };
              })
            : [];

        return {
          id: `shiori-leg1-${t.tripNumber}-${idx}`,
          kaNumber,
          lineId: lid,
          originStationId: originId,
          destinationStationId: targetFirstLegId,
          destinationName: t.boundFor,
          departureMinutes: t.departureMinutes,
          departureFormatted: t.departureTime,
          arrivalFormatted: formatMinutes(estFinalArrMin),
          durationMinutes: estFinalArrMin - t.departureMinutes,
          minutesAway: t.departureMinutes - liveNowMinutes,
          platform: firstLeg?.platformCode ? `Peron ${firstLeg.platformCode}` : 'Peron 1',
          formation: lid === 'B' ? 12 : 10,
          geprekLevel: estimateGeprekForTrip(
            t.departureMinutes,
            lid,
            kaNumber,
            originId,
            crowdReports,
            targetFirstLegId
          ),
          delayMinutes: 0,
          currentPositionText: `Tiba transit ${hubName} ${t.arrivalTime} WIB`,
          acStatus: 'Dingin',
          reportCount: 4,
          stops: stopsForTrain,
          isLiveApi: true,
        };
      });

      if (list.length > 0) {
        return {
          departures: list,
          dataSourceLabel: '',
        };
      }
    }

    // 3. Offline Gapeka Fallback
    const offline = getDeparturesForStation({
      stationId: originId,
      lineId: activeLineId,
      towardStationId: targetFirstLegId,
      nowMinutes,
      count: 8,
      crowdReports,
    }).map((t): DisplayTrain => {
      const destStop = t.stops.find((s) => s.stationId === destId);
      const estArrMin =
        destStop?.timeMinutes ??
        t.departureMinutes + (fallbackRoute?.estimatedMinutes ?? 30);
      return {
        ...t,
        minutesAway: t.departureMinutes - liveNowMinutes,
        arrivalFormatted: formatMinutes(estArrMin),
        durationMinutes: estArrMin - t.departureMinutes,
        isLiveApi: false,
      };
    });

    return {
      departures: offline,
      dataSourceLabel: isLoadingApi
        ? 'Menyinkronkan jadwal...'
        : 'Mode offline',
    };
  }, [
    shioriData,
    liveRideLegs,
    liveJourney,
    isDirectRoute,
    nowMinutes,
    liveNowMinutes,
    originId,
    destId,
    destStation,
    crowdReports,
    timeMode,
    transferHubCode,
    activeLineId,
    targetFirstLegId,
    fallbackRoute,
    isLoadingApi,
  ]);

  const nextTrain = departures[0] ?? null;
  const upcomingTrains = departures.slice(1);

  const displayFare = liveJourney?.totalFare ?? fallbackRoute?.fareRp ?? 3000;
  const displayDistanceKm = liveJourney?.totalDistanceM
    ? Number((liveJourney.totalDistanceM / 1000).toFixed(1))
    : fallbackRoute?.distanceKm ?? 15;
  const displayDurationMin =
    nextTrain?.durationMinutes ?? fallbackRoute?.estimatedMinutes ?? 30;
  const displayStopsCount = liveRideLegs.reduce(
    (sum, leg) => sum + (leg.stationCount ? leg.stationCount - 1 : 0),
    0
  ) || fallbackRoute?.stopsCount || 8;

  const visibleReports = useMemo(() => {
    if (reportFilter === 'all') return crowdReports;
    return crowdReports.filter(
      (r) =>
        r.lineId === activeLineId ||
        r.lineId === secondLineId ||
        r.stationId === originId ||
        r.stationId === destId
    );
  }, [crowdReports, reportFilter, activeLineId, secondLineId, originId, destId]);

  const timePeriodText =
    timeMode === 'morning_peak'
      ? 'Mode Berangkat'
      : timeMode === 'midday'
        ? 'Mode Siang'
        : timeMode === 'evening_peak'
          ? 'Mode Pulang'
          : nowMinutes < customModeTimes.midday
            ? 'Mode Berangkat'
            : nowMinutes < customModeTimes.evening_peak
              ? 'Mode Siang'
              : 'Mode Pulang';

  const dynamicTimeModes: { id: TimeSimulationMode; desktopLabel: string; mobileLabel: string }[] = [
    { id: 'live', desktopLabel: 'Live WIB', mobileLabel: 'Live' },
    {
      id: 'morning_peak',
      desktopLabel: `Berangkat ${formatMinutes(customModeTimes.morning_peak)}`,
      mobileLabel: formatMinutes(customModeTimes.morning_peak),
    },
    {
      id: 'midday',
      desktopLabel: `Siang ${formatMinutes(customModeTimes.midday)}`,
      mobileLabel: formatMinutes(customModeTimes.midday),
    },
    {
      id: 'evening_peak',
      desktopLabel: `Pulang ${formatMinutes(customModeTimes.evening_peak)}`,
      mobileLabel: formatMinutes(customModeTimes.evening_peak),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Panel: Kereta yang Anda Ikuti (persists across reloads until 2h after arrival) */}
      {followedTrain && (
        <FollowedTrainHomePanel
          train={followedTrain}
          onOpenTracker={onOpenFollowedTracker}
          onStopFollowing={onStopFollowingTrain}
          onOpenCarGuide={onJumpToCarGuide}
          onShareResult={onShareResult}
        />
      )}

      {/* Workspace context bar: Auto-direction route picker + Time mode simulation */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 dark:border-neutral-800 dark:bg-[#15181E]">
        <div className="flex flex-col gap-3 border-b border-neutral-100 pb-4 md:flex-row md:items-center md:justify-between dark:border-neutral-800/80">
          <div className="flex items-start justify-between gap-3 md:items-center">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                {timeMode === 'live'
                  ? timePeriodText
                  : `${timePeriodText} (mulai ${formatMinutes(nowMinutes)})`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-medium tabular-nums text-neutral-700 dark:text-neutral-300">
                {timeMode === 'live'
                  ? `${formatMinutes(liveNowMinutes)} WIB`
                  : `Sekarang ${formatMinutes(liveNowMinutes)} WIB`}
              </span>
              {dataSourceLabel && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span className="text-[11px] sm:text-xs">{dataSourceLabel}</span>
                </>
              )}
              <DataSourceInfoButton
                isOnlineSource={Boolean(shioriData && (shioriData.fullDayDirectTrips.length > 0 || liveJourney))}
                align="left"
              />
            </div>

            <div className="flex items-center gap-1.5 md:hidden shrink-0">
              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                aria-label="Atur rute favorit dan jam mode"
                aria-expanded={settingsOpen}
                className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
                  settingsOpen
                    ? 'border-[#D92B2B] bg-[#D92B2B] text-white'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:bg-neutral-800'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 transition-colors hover:bg-neutral-50 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex w-full items-center gap-2 md:w-auto">
            <div className="grid w-full grid-cols-4 gap-1 rounded-lg bg-neutral-100 p-1 md:flex md:w-auto md:items-center md:gap-0.5 dark:bg-[#0D0F12]">
              {dynamicTimeModes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeTimeMode(m.id)}
                  className={`min-h-[36px] rounded-md px-2 py-1 text-center text-xs font-medium whitespace-nowrap transition-colors md:min-h-[32px] md:px-2.5 ${
                    timeMode === m.id
                      ? 'bg-white text-neutral-900 shadow-xs dark:bg-[#1E222A] dark:text-white'
                      : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                  }`}
                >
                  <span className="sm:hidden font-mono">{m.mobileLabel}</span>
                  <span className="hidden sm:inline">{m.desktopLabel}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              aria-label="Atur rute favorit dan jam mode"
              aria-expanded={settingsOpen}
              title="Atur rute favorit & jam mode"
              className={`hidden h-10 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors md:inline-flex ${
                settingsOpen
                  ? 'border-[#D92B2B] bg-[#D92B2B] text-white'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:bg-neutral-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Atur Mode</span>
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 transition-colors hover:bg-neutral-50 md:flex dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mode Settings Modal: Favorite Routes + Adjustable Mode Times */}
        {settingsOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[2px] sm:p-4"
              onClick={() => {
                setSettingsOpen(false);
                setEditingRouteId(null);
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Pengaturan Mode Beranda"
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-[#15181E]"
              >
                {/* Modal Header */}
                <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
                  <div>
                    <h2 className="text-base font-extrabold tracking-tight text-neutral-950 dark:text-white">
                      Pengaturan Mode Beranda
                    </h2>
                    <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                      Kelola rute favorit rutin & sesuaikan jam mode komuter harianmu.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsOpen(false);
                      setEditingRouteId(null);
                    }}
                    aria-label="Tutup pengaturan mode"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Modal Tab Bar + Primary Action */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50/70 px-5 py-3 dark:border-neutral-800 dark:bg-[#101318]">
                  <div className="flex items-center gap-1 rounded-lg bg-neutral-200/70 p-0.5 dark:bg-[#15181E]">
                    <button
                      type="button"
                      onClick={() => setSettingsTab('routes')}
                      className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                        settingsTab === 'routes'
                          ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#222630] dark:text-white'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      Rute Favorit ({favoriteRoutes.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettingsTab('times')}
                      className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                        settingsTab === 'times'
                          ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#222630] dark:text-white'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      Jam Mode
                    </button>
                  </div>

                  {settingsTab === 'routes' ? (
                    <button
                      type="button"
                      onClick={openNewFavoriteForm}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Rute
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onResetModeTimes}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 transition-colors hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Default
                    </button>
                  )}
                </div>

                {/* Modal Scrollable Body */}
                <div className="flex-1 overflow-y-auto p-5">

            {settingsTab === 'routes' ? (
              <div className="mt-3 space-y-3">
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Simpan rute rutin seperti Kerja, Kuliah, atau lainnya dengan label bebas. Rute bertanda bintang otomatis dimuat saat membuka Beranda.
                </p>

                {/* Add / Edit Favorite Route Form */}
                {editingRouteId !== null && (
                  <div className="rounded-xl border border-neutral-300 bg-white p-3.5 space-y-3 dark:border-neutral-700 dark:bg-[#15181E]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-neutral-950 dark:text-white">
                        {editingRouteId === 'new' ? 'Tambah Rute Favorit' : 'Ubah Rute Favorit'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingRouteId(null)}
                        className="text-xs text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
                      >
                        Batal
                      </button>
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="fav-route-label"
                        className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-400"
                      >
                        Nama Label
                      </label>
                      <input
                        id="fav-route-label"
                        type="text"
                        maxLength={28}
                        value={draftLabel}
                        onChange={(e) => setDraftLabel(e.target.value)}
                        placeholder="Misal: Kerja, Kuliah, Rumah Ortu..."
                        className="h-10 w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-sm font-medium text-neutral-950 placeholder:text-neutral-400 focus:border-[#D92B2B] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-white"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {LABEL_SUGGESTIONS.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => setDraftLabel(sug)}
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                              draftLabel.trim().toLowerCase() === sug.toLowerCase()
                                ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                                : 'border-neutral-200 bg-neutral-50 text-neutral-600 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-300'
                            }`}
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <StationSelect
                        label="Stasiun Berangkat"
                        value={draftFrom}
                        excludeStationId={draftTo}
                        onChange={setDraftFrom}
                      />
                      <StationSelect
                        label="Stasiun Tujuan"
                        value={draftTo}
                        excludeStationId={draftFrom}
                        onChange={setDraftTo}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                        <input
                          type="checkbox"
                          checked={draftDefault}
                          onChange={(e) => setDraftDefault(e.target.checked)}
                          className="h-4 w-4 rounded border-neutral-300 accent-[#D92B2B]"
                        />
                        <span>Jadikan rute default saat buka Beranda</span>
                      </label>

                      <button
                        type="button"
                        onClick={handleSubmitFavorite}
                        disabled={!draftFrom || !draftTo || draftFrom === draftTo}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D92B2B] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Simpan Rute
                      </button>
                    </div>
                  </div>
                )}

                {/* Saved Favorite Routes List */}
                {favoriteRoutes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-5 text-center text-xs text-neutral-500 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-400">
                    Belum ada rute favorit. Klik <strong>Tambah Rute</strong> untuk menyimpan rute rutinmu.
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-200/80 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#15181E]">
                    {favoriteRoutes.map((fav) => {
                      const isDef = defaultFavoriteRouteId === fav.id;
                      const isCurrent =
                        homeStationId === fav.fromStationId && workStationId === fav.toStationId;
                      const fromName = STATION_BY_ID[fav.fromStationId]?.name ?? fav.fromStationId;
                      const toName = STATION_BY_ID[fav.toStationId]?.name ?? fav.toStationId;

                      return (
                        <div
                          key={fav.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => onApplyPresetRoute(fav.fromStationId, fav.toStationId)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="text-xs font-bold text-neutral-950 dark:text-white">
                                {fav.label}
                              </span>
                              {isDef && (
                                <span className="text-[11px] font-semibold text-[#D92B2B]">
                                  · Default
                                </span>
                              )}
                              {isCurrent && (
                                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                  · Aktif
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                              {fromName}{' '}
                              <span className="font-mono">({fav.fromStationId})</span> → {toName}{' '}
                              <span className="font-mono">({fav.toStationId})</span>
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onToggleDefaultFavorite(fav.id)}
                              aria-label={
                                isDef
                                  ? `Hapus ${fav.label} sebagai default`
                                  : `Jadikan ${fav.label} sebagai default`
                              }
                              title={isDef ? 'Rute default aktif' : 'Jadikan rute default'}
                              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                                isDef
                                  ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300'
                                  : 'border-neutral-200 bg-neutral-50 text-neutral-600 hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-300'
                              }`}
                            >
                              <Star className={`h-3.5 w-3.5 ${isDef ? 'fill-current' : ''}`} />
                              <span className="hidden sm:inline">
                                {isDef ? 'Default' : 'Set Default'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditFavoriteForm(fav)}
                              aria-label={`Edit rute ${fav.label}`}
                              title="Edit label atau stasiun"
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-600 hover:border-neutral-400 hover:text-neutral-900 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-300 dark:hover:text-white"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteFavoriteRoute(fav.id)}
                              aria-label={`Hapus rute ${fav.label}`}
                              title="Hapus rute"
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-500 hover:border-red-300 hover:text-[#D92B2B] dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-400 dark:hover:border-red-800"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Ubah jam untuk Mode Berangkat, Mode Siang, dan Mode Pulang sesuai jadwal harianmu (WIB).
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {MODE_TIME_FIELDS.map((field) => {
                    const currentMins = customModeTimes[field.key];
                    const isActive = timeMode === field.key;
                    return (
                      <div
                        key={field.key}
                        className={`rounded-xl border p-3 transition-colors ${
                          isActive
                            ? 'border-neutral-900 bg-white dark:border-neutral-500 dark:bg-[#15181E]'
                            : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15181E]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`mode-time-${field.key}`}
                            className="text-xs font-bold text-neutral-900 dark:text-neutral-100"
                          >
                            {field.label}
                          </label>
                          <button
                            type="button"
                            onClick={() => onChangeTimeMode(field.key)}
                            className={`text-[11px] font-semibold ${
                              isActive
                                ? 'text-[#D92B2B]'
                                : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                            }`}
                          >
                            {isActive ? 'Aktif' : 'Pakai'}
                          </button>
                        </div>
                        <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                          {field.hint}
                        </p>

                        <div className="mt-2.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateModeTime(field.key, currentMins - 15);
                              onChangeTimeMode(field.key);
                            }}
                            aria-label={`Kurangi 15 menit untuk ${field.label}`}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 font-mono text-xs font-semibold text-neutral-800 hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200"
                          >
                            -15
                          </button>

                          <input
                            id={`mode-time-${field.key}`}
                            type="time"
                            value={formatMinutes(currentMins)}
                            onChange={(e) => {
                              const parsed = parseTimeInputToMinutes(e.target.value);
                              if (parsed !== null) {
                                onUpdateModeTime(field.key, parsed);
                                onChangeTimeMode(field.key);
                              }
                            }}
                            className="h-10 min-w-0 flex-1 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 text-center font-mono text-sm font-bold tabular-nums text-neutral-950 focus:border-[#D92B2B] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-white"
                          />

                          <button
                            type="button"
                            onClick={() => {
                              onUpdateModeTime(field.key, currentMins + 15);
                              onChangeTimeMode(field.key);
                            }}
                            aria-label={`Tambah 15 menit untuk ${field.label}`}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 font-mono text-xs font-semibold text-neutral-800 hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200"
                          >
                            +15
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
                </div>

                {/* Modal Footer */}
                <div className="flex items-center justify-end border-t border-neutral-200 bg-neutral-50/70 px-5 py-3 dark:border-neutral-800 dark:bg-[#101318]">
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsOpen(false);
                      setEditingRouteId(null);
                    }}
                    className="min-h-[38px] rounded-xl bg-neutral-900 px-5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                  >
                    Selesai
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}

        {/* Origin / Destination Commute Selector */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <StationSelect
            label={isReturnTrip ? 'Stasiun Asal (Pulang)' : 'Stasiun Asal (Berangkat)'}
            value={originId}
            excludeStationId={destId}
            onChange={(id) => (isReturnTrip ? onChangeWork(id) : onChangeHome(id))}
          />

          <button
            type="button"
            onClick={onSwapDirection}
            aria-label="Tukar arah perjalanan"
            className="flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-xs font-semibold text-neutral-800 transition-colors hover:border-neutral-400 hover:bg-neutral-100 sm:h-12 sm:w-12 sm:px-0 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <ArrowLeftRight className="h-4 w-4" />
            <span className="sm:hidden">Tukar Arah</span>
          </button>

          <StationSelect
            label={isReturnTrip ? 'Stasiun Tujuan (Rumah)' : 'Stasiun Tujuan'}
            value={destId}
            excludeStationId={originId}
            onChange={(id) => (isReturnTrip ? onChangeHome(id) : onChangeWork(id))}
          />
        </div>

        {/* Customizable Favorite Routes Bar */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {favoriteRoutes.map((fav) => {
            const active =
              homeStationId === fav.fromStationId && workStationId === fav.toStationId;
            const isDef = defaultFavoriteRouteId === fav.id;
            return (
              <button
                key={fav.id}
                type="button"
                onClick={() => onApplyPresetRoute(fav.fromStationId, fav.toStationId)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-300'
                }`}
              >
                {isDef && (
                  <Star
                    className={`h-3 w-3 shrink-0 fill-current ${
                      active ? 'text-amber-400 dark:text-amber-600' : 'text-amber-500'
                    }`}
                  />
                )}
                <span className="font-semibold">{fav.label}</span>
                <span
                  className={`font-mono text-[11px] ${
                    active
                      ? 'text-neutral-300 dark:text-neutral-600'
                      : 'text-neutral-400 dark:text-neutral-500'
                  }`}
                >
                  {fav.fromStationId}→{fav.toStationId}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={openNewFavoriteForm}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-dashed border-neutral-300 px-2.5 py-1 text-xs font-semibold text-neutral-600 whitespace-nowrap transition-colors hover:border-neutral-900 hover:text-neutral-950 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-neutral-400 dark:hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Rute Favorit</span>
          </button>
        </div>

        {/* Route summary strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-3 text-xs text-neutral-600 dark:border-neutral-800/80 dark:text-neutral-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {routeChainLegs.map((leg, idx) => (
              <span key={`${leg.lineId}-${leg.toHubId ?? 'end'}-${idx}`} className="inline-flex items-center gap-2">
                <LineMarker lineId={leg.lineId} showName={routeChainLegs.length <= 2} />
                {leg.toHubName && (
                  <>
                    <ArrowRight className="h-3.5 w-3.5 text-neutral-400" />
                    <span className="font-medium text-neutral-800 dark:text-neutral-200">
                      Transit {leg.toHubName}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-neutral-400" />
                  </>
                )}
              </span>
            ))}
            <span aria-hidden="true">·</span>
            <span className="font-mono font-medium tabular-nums text-neutral-900 dark:text-neutral-100">
              Rp {displayFare.toLocaleString('id-ID')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {displayDistanceKm} km · ±{displayDurationMin} mnt ({displayStopsCount} stasiun)
            </span>
          </div>

          <div className="flex items-center gap-4">
            {!isDirectRoute && (
              <button
                type="button"
                onClick={() => onJumpToTransit(originId, destId)}
                className="font-semibold text-[#D92B2B] hover:underline whitespace-nowrap"
              >
                Buka Panduan Transit →
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onJumpToCarGuide(
                  isDirectRoute ? destId : transferHubCode ?? 'MRI'
                )
              }
              className="font-semibold text-neutral-800 hover:underline whitespace-nowrap dark:text-neutral-200"
            >
              Cek Posisi Gerbong →
            </button>
          </div>
        </div>
      </section>

      {/* Main 2-column Desktop Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-8">
          {/* Focal Anchor: Hero Next Train Departure & Arrival Board */}
          {nextTrain ? (
            <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15181E]">
              <div className="p-5 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-neutral-500 dark:text-neutral-400">
                    <LineMarker lineId={nextTrain.lineId} showName />
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-neutral-800 dark:text-neutral-200">
                      {nextTrain.kaNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{nextTrain.platform}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">SF {nextTrain.formation}</span>
                  </div>
                  <div className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    {nextTrain.currentPositionText}
                  </div>
                </div>

                {/* Big Glanceable Departure -> Arrival + Countdown */}
                <div className="mt-5 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
                  <div>
                    <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      Kereta berikutnya dari {originStation?.name} ({originId}) → {destStation?.name} ({destId})
                    </div>
                    <h1 className="mt-1 flex flex-wrap items-baseline gap-x-3 text-2xl font-extrabold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
                      <span className="font-mono tabular-nums">{nextTrain.departureFormatted}</span>
                      <span className="text-neutral-400 font-normal">→</span>
                      <span className="font-mono tabular-nums">{nextTrain.arrivalFormatted ?? '--:--'}</span>
                      <span className="text-sm font-semibold text-neutral-500 dark:text-neutral-400">
                        WIB
                      </span>
                    </h1>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-600 dark:text-neutral-300">
                      <span>
                        Arah akhir <strong className="text-neutral-950 dark:text-white">{nextTrain.destinationName}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Durasi {nextTrain.durationMinutes ?? displayDurationMin} mnt
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>AC {nextTrain.acStatus}</span>
                    </div>
                  </div>

                  {(() => {
                    const countdown = formatMinutesAway(
                      nextTrain.minutesAway,
                      timeMode !== 'live'
                    );
                    const isWideValue = countdown.value.length >= 4;
                    return (
                      <div className="flex flex-col sm:items-end">
                        <div className="flex items-baseline gap-1.5 sm:text-right">
                          <span
                            className={`font-mono font-bold tracking-tighter tabular-nums ${
                              countdown.isPastToday
                                ? 'text-3xl text-neutral-700 sm:text-4xl dark:text-neutral-200'
                                : isWideValue
                                  ? 'text-4xl text-[#D92B2B] sm:text-5xl'
                                  : 'text-5xl text-[#D92B2B] sm:text-6xl'
                            }`}
                          >
                            {countdown.value}
                          </span>
                          {countdown.unit && (
                            <span className="text-base font-semibold text-neutral-600 dark:text-neutral-400">
                              {countdown.unit}
                            </span>
                          )}
                        </div>
                        {timeMode !== 'live' && (
                          <span className="mt-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                            {countdown.isPastToday
                              ? `Sudah lewat hari ini · jadwal ${formatMinutes(nowMinutes)}+`
                              : `Dari jam sekarang ${formatMinutes(liveNowMinutes)} WIB`}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Expandable Stop-by-Stop Times for Hero Train */}
                {nextTrain.stops.length > 0 && (
                  <div className="mt-5 border-t border-neutral-100 pt-4 dark:border-neutral-800/80">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTrainId(
                          expandedTrainId === 'hero' ? null : 'hero'
                        )
                      }
                      className="flex w-full items-center justify-between text-xs font-semibold text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
                    >
                      <span>
                        {isDirectRoute
                          ? `Lihat rincian waktu tiba di ${nextTrain.stops.length} stasiun (${originId} → ${destId})`
                          : `Lihat rincian Segmen 1: ${nextTrain.stops.length} stasiun (${originId} → ${transferHubCode ?? destId})`}
                      </span>
                      {expandedTrainId === 'hero' ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>

                    {expandedTrainId === 'hero' && (
                      <div className="mt-3 space-y-3">
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3 md:grid-cols-4">
                          {nextTrain.stops.map((st, idx) => (
                            <div
                              key={`hero-${st.stationId}-${idx}`}
                              className="flex items-center justify-between border-b border-neutral-100 py-1.5 text-xs dark:border-neutral-800"
                            >
                              <span
                                className={`truncate pr-2 ${
                                  st.stationId === originId ||
                                  st.stationId === (isDirectRoute ? destId : transferHubCode)
                                    ? 'font-bold text-[#D92B2B]'
                                    : 'text-neutral-700 dark:text-neutral-300'
                                }`}
                              >
                                {st.stationName}
                              </span>
                              <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                                {st.timeFormatted}
                              </span>
                            </div>
                          ))}
                        </div>

                        {!isDirectRoute && (
                          <div className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50/90 p-3.5 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#101318]">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                                <Repeat2 className="h-3.5 w-3.5 shrink-0 text-[#D92B2B]" />
                                <span>
                                  {allTransferHubNames.length > 1
                                    ? `${allTransferHubNames.length}x transit di ${allTransferHubNames.join(' → ')} menuju ${destStation?.name ?? destId}`
                                    : `Rute transit di ${allTransferHubNames[0] ?? 'stasiun hub'} menuju ${destStation?.name ?? destId}`}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                                Lihat rincian kereta lanjutan, pindah peron, estimasi jalan kaki, dan opsi cadangan di menu Transit.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onJumpToTransit(originId, destId)}
                              className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#D92B2B] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C]"
                            >
                              <span>Buka Menu Transit</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Integrated Geprek-ometer Strip with Live Chicken Mascot */}
                <div className="mt-5 flex flex-col justify-between gap-4 border-t border-neutral-100 pt-5 sm:flex-row sm:items-center dark:border-neutral-800/80">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <ChickenMascot
                      geprekLevel={nextTrain.geprekLevel}
                      size="md"
                    />
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                        <span>
                          Geprek-ometer saat ini · {nextTrain.reportCount} laporan anker
                        </span>
                        <ScaleStyleSwitcher />
                      </div>
                      <GeprekMeter
                        level={nextTrain.geprekLevel}
                        showDescription
                        lineId={nextTrain.lineId}
                        targetStationName={
                          isDirectRoute
                            ? destStation?.name
                            : (transferHubCode ? STATION_BY_ID[transferHubCode]?.name : destStation?.name)
                        }
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onFollowTrain(
                          nextTrain,
                          isDirectRoute ? destId : targetFirstLegId,
                          nextTrain.durationMinutes
                            ? nextTrain.departureMinutes + nextTrain.durationMinutes
                            : undefined
                        )
                      }
                      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                        followedKaNumber === nextTrain.kaNumber
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                          : 'bg-[#D92B2B] text-white hover:bg-[#B91C1C]'
                      }`}
                    >
                      <Radio className="h-4 w-4" />
                      {followedKaNumber === nextTrain.kaNumber
                        ? 'Sedang Diikuti'
                        : 'Ikuti Kereta'}
                    </button>
                    <ShareTrainButton
                      getPayload={() => {
                        const targetDestId = isDirectRoute ? destId : targetFirstLegId;
                        const targetDestName =
                          STATION_BY_ID[targetDestId]?.name ?? nextTrain.destinationName;
                        const arrMin = nextTrain.durationMinutes
                          ? nextTrain.departureMinutes + nextTrain.durationMinutes
                          : undefined;
                        return {
                          kaNumber: nextTrain.kaNumber,
                          lineId: nextTrain.lineId,
                          originStationId: originId,
                          originName: originStation?.name ?? originId,
                          destinationStationId: targetDestId,
                          destinationName: targetDestName,
                          departureMinutes: nextTrain.departureMinutes,
                          departureFormatted: nextTrain.departureFormatted,
                          arrivalMinutes: arrMin,
                          arrivalFormatted:
                            nextTrain.arrivalFormatted ??
                            (arrMin !== undefined ? formatMinutes(arrMin) : undefined),
                          platform: nextTrain.platform,
                        };
                      }}
                      onShareResult={onShareResult}
                      className="min-h-[44px] border-neutral-300 px-3.5 py-2 text-neutral-900 dark:border-neutral-700"
                    />
                    <button
                      type="button"
                      onClick={() => onOpenReportForTrain(nextTrain)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-900 whitespace-nowrap transition-colors hover:border-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-100 dark:hover:border-neutral-500"
                    >
                      <MessageSquarePlus className="h-4 w-4" />
                      Lapor
                    </button>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border border-neutral-200 bg-white p-8 text-center dark:border-neutral-800 dark:bg-[#15181E]">
              <ChickenMascot mood="chill" size="lg" className="mx-auto" />
              <h2 className="mt-4 text-base font-bold text-neutral-900 dark:text-neutral-100">
                Operasional KRL selesai untuk hari ini
              </h2>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Kereta pertama besok mulai beroperasi pukul 04:15 WIB. Pilih simulasi Pagi 07:38 atau Sore 18:12 untuk melihat jadwal sibuk.
              </p>
              <button
                type="button"
                onClick={() => onChangeTimeMode('morning_peak')}
                className="mt-4 min-h-[44px] rounded-xl bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-900"
              >
                Simulasi Jam Sibuk 07:38
              </button>
            </section>
          )}

          {/* 5-Level Offline Common Density Pattern Strip */}
          <DensityPatternStrip
            lineId={activeLineId}
            stationId={originId}
            towardStationId={targetFirstLegId}
            activeMinutesWib={timeMode === 'live' ? liveNowMinutes : nowMinutes}
          />

          {/* Upcoming Departures & Arrivals Table */}
          <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15181E]">
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
              <div>
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  Keberangkatan & Kedatangan Berikutnya
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Jam berangkat dari {originStation?.name} dan estimasi tiba di {destStation?.name}.
                </p>
              </div>
              <LineMarker lineId={activeLineId} showName size="sm" />
            </div>

            {upcomingTrains.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                Tidak ada jadwal keberangkatan lagi di rentang waktu ini.
              </div>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                {upcomingTrains.map((train) => {
                  const isExpanded = expandedTrainId === train.id;
                  return (
                    <div key={train.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTrainId(isExpanded ? null : train.id)
                        }
                        className="flex min-h-[64px] w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/40"
                      >
                        <div className="flex min-w-0 items-center gap-4">
                          <div className="w-28 shrink-0">
                            <div className="font-mono text-sm font-bold tabular-nums text-neutral-950 dark:text-white">
                              {train.departureFormatted} → {train.arrivalFormatted ?? '--:--'}
                            </div>
                            <div className="font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                              {formatMinutesAway(train.minutesAway, timeMode !== 'live').compact}
                              {train.durationMinutes ? ` · ${train.durationMinutes}m` : ''}
                            </div>
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                                {train.destinationName}
                              </span>
                              {train.isTerminatingAtDest && (
                                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                                  · Berakhir di tujuan
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-neutral-500 dark:text-neutral-400">
                              <span className="font-mono">{train.kaNumber}</span>
                              <span aria-hidden="true">·</span>
                              <span>{train.platform}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">SF {train.formation}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="hidden sm:block">
                            <GeprekMeter level={train.geprekLevel} compact />
                          </div>
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4 text-neutral-400" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-neutral-400" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="border-t border-neutral-100 bg-neutral-50/70 px-5 py-4 dark:border-neutral-800/80 dark:bg-[#101318]">
                          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
                            <GeprekMeter level={train.geprekLevel} />
                            <div className="flex flex-wrap items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onFollowTrain(
                                    train,
                                    isDirectRoute ? destId : targetFirstLegId,
                                    train.durationMinutes
                                      ? train.departureMinutes + train.durationMinutes
                                      : undefined
                                  )
                                }
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
                              >
                                <Radio className="h-3.5 w-3.5" />
                                {followedKaNumber === train.kaNumber
                                  ? 'Sedang Diikuti'
                                  : `Ikuti ${train.kaNumber}`}
                              </button>
                              <ShareTrainButton
                                compact
                                getPayload={() => {
                                  const targetDestId = isDirectRoute ? destId : targetFirstLegId;
                                  const targetDestName =
                                    STATION_BY_ID[targetDestId]?.name ?? train.destinationName;
                                  const arrMin = train.durationMinutes
                                    ? train.departureMinutes + train.durationMinutes
                                    : undefined;
                                  return {
                                    kaNumber: train.kaNumber,
                                    lineId: train.lineId,
                                    originStationId: originId,
                                    originName: originStation?.name ?? originId,
                                    destinationStationId: targetDestId,
                                    destinationName: targetDestName,
                                    departureMinutes: train.departureMinutes,
                                    departureFormatted: train.departureFormatted,
                                    arrivalMinutes: arrMin,
                                    arrivalFormatted:
                                      train.arrivalFormatted ??
                                      (arrMin !== undefined ? formatMinutes(arrMin) : undefined),
                                    platform: train.platform,
                                  };
                                }}
                                onShareResult={onShareResult}
                              />
                              <button
                                type="button"
                                onClick={() => onOpenReportForTrain(train)}
                                className="text-xs font-semibold text-[#D92B2B] hover:underline"
                              >
                                Lapor kondisi
                              </button>
                            </div>
                          </div>
                          {train.stops.length > 0 ? (
                            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 md:grid-cols-4">
                              {train.stops.map((stop, idx) => {
                                const isEnd =
                                  stop.stationId === destId ||
                                  stop.stationId === originId;
                                return (
                                  <div
                                    key={`${train.id}-${stop.stationId}-${idx}`}
                                    className="flex items-center justify-between border-b border-neutral-200/70 py-1.5 text-xs dark:border-neutral-800"
                                  >
                                    <span
                                      className={`truncate pr-2 ${
                                        isEnd
                                          ? 'font-bold text-[#D92B2B]'
                                          : 'text-neutral-700 dark:text-neutral-300'
                                      }`}
                                    >
                                      {stop.stationName}
                                    </span>
                                    <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                                      {stop.timeFormatted}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-xs text-neutral-500 dark:text-neutral-400">
                              Berangkat {train.departureFormatted} WIB dari {originStation?.name}, tiba estimasi {train.arrivalFormatted} WIB di {destStation?.name}.
                            </p>
                          )}

                          {!isDirectRoute && (
                            <div className="mt-3 flex flex-col justify-between gap-2.5 border-t border-neutral-200/80 pt-3 sm:flex-row sm:items-center dark:border-neutral-800">
                              <div className="flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                                <Repeat2 className="h-3.5 w-3.5 shrink-0 text-[#D92B2B]" />
                                <span>
                                  Perlu transit di{' '}
                                  <strong className="text-neutral-900 dark:text-white">
                                    {allTransferHubNames.length > 0
                                      ? allTransferHubNames.join(' → ')
                                      : 'stasiun hub'}
                                  </strong>{' '}
                                  untuk lanjut ke {destStation?.name ?? destId}.
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => onJumpToTransit(originId, destId)}
                                className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#D92B2B] px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C]"
                              >
                                <span>Buka Panduan Transit</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Si Geprek V-Pet Companion + Live Community Geprek Reports */}
        <aside className="space-y-6 lg:col-span-4">
          <SiGeprekDock
            resolverInput={{
              nowMinutesWib: timeMode === 'live' ? liveNowMinutes : nowMinutes,
              densityLevel: nextTrain?.geprekLevel ?? null,
              minutesToDeparture:
                timeMode === 'live' && nextTrain ? nextTrain.minutesAway : null,
              headwayGapMinutes:
                nextTrain && upcomingTrains[0]
                  ? Math.max(
                      0,
                      upcomingTrains[0].departureMinutes - nextTrain.departureMinutes
                    )
                  : null,
            }}
            routeContext={
              nextTrain
                ? {
                    originCode: originId,
                    destinationCode: destId,
                    transitHubs: routeChainLegs
                      .map((l) => l.toHubId)
                      .filter((id): id is string => Boolean(id)),
                    scheduledDepartureMin: nextTrain.departureMinutes,
                    scheduledArrivalMin:
                      nextTrain.departureMinutes +
                      (nextTrain.durationMinutes ?? displayDurationMin),
                    distanceKm: displayDistanceKm,
                    densityLevel: nextTrain.geprekLevel,
                  }
                : null
            }
          />

          <CommuterLineFeedCard />

          <section className="rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15181E]">
          <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
            <div>
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Laporan Anker
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Laporan AC, sinyal & kepadatan dari anker
              </p>
            </div>
            <div className="flex items-center gap-0.5 rounded-lg bg-neutral-100 p-0.5 dark:bg-[#0D0F12]">
              <button
                type="button"
                onClick={() => setReportFilter('all')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  reportFilter === 'all'
                    ? 'bg-white text-neutral-900 shadow-xs dark:bg-[#1E222A] dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => setReportFilter('route')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  reportFilter === 'route'
                    ? 'bg-white text-neutral-900 shadow-xs dark:bg-[#1E222A] dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Rute Ini
              </button>
            </div>
          </div>

          <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
            {visibleReports.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm text-neutral-500 dark:text-neutral-400">
                  Belum ada laporan terbaru untuk rute ini.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenReportForTrain(nextTrain)}
                  className="mt-3 min-h-[40px] rounded-xl bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-900"
                >
                  Jadi Pelapor Pertama
                </button>
              </div>
            ) : (
              visibleReports.map((rep) => (
                <article key={rep.id} className="space-y-2.5 px-5 py-4">
                  <div className="flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                    <div className="flex min-w-0 items-center gap-2">
                      <LineMarker lineId={rep.lineId} />
                      <span className="font-mono font-semibold text-neutral-800 dark:text-neutral-200">
                        {rep.kaNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{rep.stationName}</span>
                    </div>
                    <span className="shrink-0 tabular-nums">
                      {rep.minutesAgo === 0 ? 'Baru saja' : `${rep.minutesAgo} mnt lalu`}
                    </span>
                  </div>

                  <GeprekMeter level={rep.geprekLevel} compact />

                  <p className="text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
                    {rep.note}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    <div className="truncate">
                      {rep.carNumber ? `Gerbong ${rep.carNumber} · ` : ''}
                      {rep.tags.join(' · ')}
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpvoteReport(rep.id)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      <span className="tabular-nums">{rep.helpfulCount}</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
