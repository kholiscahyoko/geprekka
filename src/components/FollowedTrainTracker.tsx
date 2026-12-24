import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Flag,
  Maximize2,
  MessageSquarePlus,
  Minus,
  Plus,
  Radio,
  RefreshCw,
  TicketCheck,
  TrainFront,
  Volume2,
  X,
} from 'lucide-react';
import { KRL_LINES, hasStationCarGuide } from '../data/krlData';
import { KRL_STATION_COORDS, haversineMeters } from '../data/krlStationCoords';
import {
  extractHHMM,
  fetchShioriTrips,
  isoToMinutesWib,
} from '../services/shioriApi';
import { FollowedTrain, GeprekLevel } from '../types/krl';
import {
  KRL_TRANSFER_HUB_CODES,
  PetLocalDatabase,
  completeActiveTripSession,
  getRequiredTapOutMin,
  getSessionElapsedMonotonicMin,
  loadPetDb,
  recordFollowedTrainArrival,
  startPetTripSession,
  subscribePetDb,
} from '../utils/petRepository';
import { resolveDensityPattern } from '../utils/densityMatrixEngine';
import { resolveSiGeprekState } from '../utils/petStateResolver';
import { loadNotifPrefs, sendPwaNotification } from '../utils/pwaNotifications';
import { formatMinutes } from '../utils/scheduleEngine';
import {
  ShareOutcome,
  ShareTrainPayload,
  buildFollowedTrainSharePayload,
} from '../utils/shareTrain';
import { DataSourceInfoButton } from './DataSourceInfoButton';
import { LineMarker } from './GeprekMeter';
import { ShareTrainButton } from './ShareTrainButton';
import { SiGeprekSprite } from './SiGeprekSprite';

interface FollowedTrainTrackerProps {
  train: FollowedTrain;
  modalOpen: boolean;
  onModalOpenChange: (open: boolean) => void;
  hideFloatingDock?: boolean;
  onUpdateTrain: (updated: FollowedTrain) => void;
  onReportTrain: (train: FollowedTrain, currentStationId: string) => void;
  onOpenCarGuide: (stationId: string) => void;
  onShareResult?: (outcome: ShareOutcome, payload: ShareTrainPayload) => void;
}

interface LiveJakartaClock {
  minutesFloat: number;
  formattedHms: string;
}

function getRealtimeJakartaClock(): LiveJakartaClock {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    const s = Number(parts.find((p) => p.type === 'second')?.value ?? '0');

    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      minutesFloat: h * 60 + m + s / 60,
      formattedHms: `${pad(h)}:${pad(m)}:${pad(s)}`,
    };
  } catch {
    const now = new Date();
    const h = now.getHours();
    const m = now.getMinutes();
    const s = now.getSeconds();
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      minutesFloat: h * 60 + m + s / 60,
      formattedHms: `${pad(h)}:${pad(m)}:${pad(s)}`,
    };
  }
}

function formatCountdown(diffMinutes: number): string {
  const totalSec = Math.max(0, Math.round(diffMinutes * 60));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}j ${pad(mins)}m`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

function playTransitChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    // Classic 4-tone station PA chime (TOA-style C5 - E5 - G5 - C6)
    const notes: Array<{ freq: number; offset: number; decay: number }> = [
      { freq: 523.25, offset: 0.0, decay: 0.48 },   // C5
      { freq: 659.25, offset: 0.24, decay: 0.48 },  // E5
      { freq: 783.99, offset: 0.48, decay: 0.48 },  // G5
      { freq: 1046.5, offset: 0.72, decay: 0.95 },  // C6 (resonant final bell)
    ];

    const startBase = ctx.currentTime + 0.02;
    notes.forEach(({ freq, offset, decay }) => {
      const t0 = startBase + offset;

      // Fundamental chime tone
      const oscMain = ctx.createOscillator();
      const gainMain = ctx.createGain();
      oscMain.type = 'sine';
      oscMain.frequency.setValueAtTime(freq, t0);
      gainMain.gain.setValueAtTime(0.0001, t0);
      gainMain.gain.linearRampToValueAtTime(0.16, t0 + 0.015);
      gainMain.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
      oscMain.connect(gainMain);
      gainMain.connect(ctx.destination);
      oscMain.start(t0);
      oscMain.stop(t0 + decay + 0.04);

      // Subtle harmonic bell overtone for station PA clarity
      const oscHarmonic = ctx.createOscillator();
      const gainHarmonic = ctx.createGain();
      oscHarmonic.type = 'triangle';
      oscHarmonic.frequency.setValueAtTime(freq * 2, t0);
      gainHarmonic.gain.setValueAtTime(0.0001, t0);
      gainHarmonic.gain.linearRampToValueAtTime(0.035, t0 + 0.01);
      gainHarmonic.gain.exponentialRampToValueAtTime(0.0001, t0 + decay * 0.55);
      oscHarmonic.connect(gainHarmonic);
      gainHarmonic.connect(ctx.destination);
      oscHarmonic.start(t0);
      oscHarmonic.stop(t0 + decay * 0.6);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 2000);
  } catch {
    // Ignore audio restriction if user hasn't interacted
  }
}

/** Animated triple green chevrons pointing right (horizontal live motion / direction) */
function GreenChevronStreamX({
  active = true,
  size = 'md',
}: {
  active?: boolean;
  size?: 'sm' | 'md';
}) {
  const iconCls = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center -space-x-1.5 text-emerald-600 dark:text-emerald-400"
    >
      {[0, 1, 2].map((idx) => (
        <ChevronRight
          key={idx}
          strokeWidth={2.75}
          className={`${iconCls} ${active ? 'animate-chevron-x' : 'opacity-60'}`}
          style={active ? { animationDelay: `${idx * 160}ms` } : undefined}
        />
      ))}
    </span>
  );
}

/** Animated stacked green chevrons pointing down (vertical rail timeline direction) */
function GreenChevronStreamY({ active = true }: { active?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="flex flex-col items-center -space-y-2 py-0.5 text-emerald-600 dark:text-emerald-400"
    >
      {[0, 1, 2].map((idx) => (
        <ChevronDown
          key={idx}
          strokeWidth={2.75}
          className={`h-3.5 w-3.5 ${active ? 'animate-chevron-y' : 'opacity-65'}`}
          style={active ? { animationDelay: `${idx * 150}ms` } : undefined}
        />
      ))}
    </span>
  );
}

const DELAY_PRESETS = [0, 2, 5, 10];

export function FollowedTrainTracker({
  train,
  modalOpen,
  onModalOpenChange,
  hideFloatingDock = false,
  onUpdateTrain,
  onReportTrain,
  onOpenCarGuide,
  onShareResult,
}: FollowedTrainTrackerProps) {
  const setModalOpen = onModalOpenChange;
  const [clock, setClock] = useState<LiveJakartaClock>(() => getRealtimeJakartaClock());
  const [syncing, setSyncing] = useState<boolean>(false);
  const [lastSyncedHms, setLastSyncedHms] = useState<string>(() => getRealtimeJakartaClock().formattedHms);
  const [syncSourceLabel, setSyncSourceLabel] = useState<string>('Jadwal lokal');
  const [chimePreviewing, setChimePreviewing] = useState<boolean>(false);

  const chimePlayedRef = useRef<string | null>(null);
  const pushAlertSentRef = useRef<string | null>(null);
  const departurePushSentRef = useRef<string | null>(null);
  const arrivalRecordedRef = useRef<string | null>(null);
  const stopRowRefs = useRef<Record<number, HTMLLIElement | null>>({});
  const trainRef = useRef<FollowedTrain>(train);
  trainRef.current = train;

  const delayOffset = train.delayOffsetMinutes ?? 0;

  // Compute delay-adjusted stops for real-time tracking
  const liveStops = useMemo(
    () =>
      train.stops.map((st) => {
        const adjustedMin = st.timeMinutes + delayOffset;
        return {
          ...st,
          scheduledFormatted: st.timeFormatted,
          effectiveTimeMinutes: adjustedMin,
          effectiveTimeFormatted: formatMinutes(adjustedMin),
        };
      }),
    [train.stops, delayOffset]
  );

  const firstStopMin = liveStops[0]?.effectiveTimeMinutes ?? train.departureMinutes + delayOffset;
  const lastStopMin =
    liveStops[liveStops.length - 1]?.effectiveTimeMinutes ??
    Math.max(firstStopMin + 10, train.arrivalMinutes + delayOffset);
  const totalRouteSpan = Math.max(1, lastStopMin - firstStopMin);

  // Reset chime alert guard whenever the followed train changes
  useEffect(() => {
    chimePlayedRef.current = null;
    pushAlertSentRef.current = null;
    departurePushSentRef.current = null;
  }, [train.id, train.followedAtMs]);

  // Real-time 1-second Jakarta (WIB) clock ticker
  useEffect(() => {
    setClock(getRealtimeJakartaClock());
    const timer = window.setInterval(() => {
      setClock(getRealtimeJakartaClock());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Close/minimize modal on Escape key
  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  // Live Shiori Labs trip sync (keeps platform & stopTimes fresh in real time)
  const syncLiveTrip = useCallback(
    async (forceRefresh = false) => {
      const current = trainRef.current;
      if (!current.originStationId || !current.destinationStationId) return;
      setSyncing(true);
      try {
        const data = await fetchShioriTrips(
          current.originStationId,
          current.destinationStationId,
          undefined,
          forceRefresh
        );
        const nowHms = getRealtimeJakartaClock().formattedHms;
        setLastSyncedHms(nowHms);

        if (data && data.journeys.length > 0) {
          const rideLeg = data.journeys[0].legs.find((l) => l.type === 'RIDE');
          const cleanKa = current.kaNumber.replace(/^KA\s*/i, '').trim();
          const tripIdMatches = rideLeg?.tripId && rideLeg.tripId.endsWith(cleanKa);

          if (
            tripIdMatches &&
            rideLeg?.stops &&
            rideLeg.stopTimes &&
            rideLeg.stops.length >= 2 &&
            rideLeg.stops.length === rideLeg.stopTimes.length
          ) {
            const refreshedStops = rideLeg.stops.map((st, idx) => {
              const iso = rideLeg.stopTimes?.[idx];
              const tMin = isoToMinutesWib(iso);
              return {
                stationId: st.id.replace('KCI-', ''),
                stationName: st.name,
                stationCode: st.id.replace('KCI-', ''),
                timeMinutes: tMin,
                timeFormatted: extractHHMM(iso),
              };
            });

            // Normalize monotonic order across midnight if needed
            for (let i = 1; i < refreshedStops.length; i++) {
              if (refreshedStops[i].timeMinutes < refreshedStops[i - 1].timeMinutes - 720) {
                refreshedStops[i].timeMinutes += 1440;
              }
            }

            const nextPlatform = rideLeg.platformCode
              ? `Peron ${rideLeg.platformCode}`
              : current.platform;

            onUpdateTrain({
              ...current,
              platform: nextPlatform,
              departureMinutes: refreshedStops[0].timeMinutes,
              arrivalMinutes: refreshedStops[refreshedStops.length - 1].timeMinutes,
              stops: refreshedStops,
            });
            setSyncSourceLabel('Jadwal tersinkron');
          } else {
            setSyncSourceLabel('Jadwal tersimpan');
          }
        }
      } finally {
        setSyncing(false);
      }
    },
    [onUpdateTrain]
  );

  // Auto-sync on train change and every 60s
  useEffect(() => {
    void syncLiveTrip(false);
    const interval = window.setInterval(() => {
      void syncLiveTrip(true);
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [train.id, syncLiveTrip]);

  // Handle late-night midnight wrap smoothly relative to route departure
  const effectiveNowFloat = useMemo(() => {
    if (firstStopMin >= 22 * 60 && clock.minutesFloat < 4 * 60) {
      return clock.minutesFloat + 1440;
    }
    return clock.minutesFloat;
  }, [clock.minutesFloat, firstStopMin]);

  const lineName = KRL_LINES[train.lineId].name;

  // Compute live real-time stop progress & inter-station interpolation
  const progress = useMemo(() => {
    const rawAlightIdx = liveStops.findIndex((s) => s.stationId === train.alightStationId);
    const alightIdx = rawAlightIdx >= 0 ? rawAlightIdx : Math.max(0, liveStops.length - 1);
    const alightStop = liveStops[alightIdx] ?? null;

    if (liveStops.length === 0) {
      return {
        status: 'waiting' as const,
        currentStopIdx: -1,
        nextStopIdx: 0,
        alightIdx: 0,
        stopsRemainingToAlight: 0,
        minutesToAlightFloat: Math.max(0, train.arrivalMinutes + delayOffset - effectiveNowFloat),
        minutesToNextStopFloat: 0,
        segmentPercent: 0,
        percentToAlight: 0,
        percentOverall: 0,
        alightStop: null,
        currentStopName: train.originName,
        nextStopName: train.destinationName,
        currentStationId: train.originStationId,
        isAlertTriggered: false,
      };
    }

    const alightTime = alightStop?.effectiveTimeMinutes ?? lastStopMin;
    const overallPct = Math.max(
      0,
      Math.min(100, ((effectiveNowFloat - firstStopMin) / totalRouteSpan) * 100)
    );

    // Waiting for departure at origin station
    if (effectiveNowFloat < firstStopMin) {
      return {
        status: 'waiting' as const,
        currentStopIdx: -1,
        nextStopIdx: 0,
        alightIdx,
        stopsRemainingToAlight: Math.max(1, alightIdx),
        minutesToAlightFloat: Math.max(0, alightTime - effectiveNowFloat),
        minutesToNextStopFloat: Math.max(0, firstStopMin - effectiveNowFloat),
        segmentPercent: 0,
        percentToAlight: 0,
        percentOverall: 0,
        alightStop,
        currentStopName: liveStops[0].stationName,
        nextStopName: liveStops[Math.min(1, liveStops.length - 1)].stationName,
        currentStationId: liveStops[0].stationId,
        isAlertTriggered: false,
      };
    }

    // Arrived at or passed alight station
    if (effectiveNowFloat >= alightTime) {
      let passedIdx = alightIdx;
      for (let i = alightIdx; i < liveStops.length; i++) {
        if (liveStops[i].effectiveTimeMinutes <= effectiveNowFloat) {
          passedIdx = i;
        } else {
          break;
        }
      }
      const isFinishedEntireRoute = effectiveNowFloat > lastStopMin + 2;
      return {
        status: isFinishedEntireRoute ? ('completed' as const) : ('arrived' as const),
        currentStopIdx: passedIdx,
        nextStopIdx: Math.min(liveStops.length - 1, passedIdx),
        alightIdx,
        stopsRemainingToAlight: 0,
        minutesToAlightFloat: 0,
        minutesToNextStopFloat: 0,
        segmentPercent: 100,
        percentToAlight: 100,
        percentOverall: overallPct,
        alightStop,
        currentStopName: alightStop?.stationName ?? train.destinationName,
        nextStopName: alightStop?.stationName ?? train.destinationName,
        currentStationId: alightStop?.stationId ?? train.alightStationId,
        isAlertTriggered: !isFinishedEntireRoute,
      };
    }

    // Actively enroute in real time
    let passedIdx = 0;
    for (let i = 0; i < liveStops.length; i++) {
      if (liveStops[i].effectiveTimeMinutes <= effectiveNowFloat) {
        passedIdx = i;
      } else {
        break;
      }
    }
    const nextIdx = Math.min(liveStops.length - 1, passedIdx + 1);
    const curStop = liveStops[passedIdx];
    const nxtStop = liveStops[nextIdx];
    const segSpan = Math.max(0.5, nxtStop.effectiveTimeMinutes - curStop.effectiveTimeMinutes);
    const segPct = Math.max(
      0,
      Math.min(100, Math.round(((effectiveNowFloat - curStop.effectiveTimeMinutes) / segSpan) * 100))
    );
    const stopsRemaining = Math.max(0, alightIdx - passedIdx);
    const alightSpan = Math.max(1, alightTime - firstStopMin);
    const pctToAlight = Math.max(
      0,
      Math.min(100, Math.round(((effectiveNowFloat - firstStopMin) / alightSpan) * 100))
    );

    return {
      status: 'enroute' as const,
      currentStopIdx: passedIdx,
      nextStopIdx: nextIdx,
      alightIdx,
      stopsRemainingToAlight: stopsRemaining,
      minutesToAlightFloat: Math.max(0, alightTime - effectiveNowFloat),
      minutesToNextStopFloat: Math.max(0, nxtStop.effectiveTimeMinutes - effectiveNowFloat),
      segmentPercent: segPct,
      percentToAlight: pctToAlight,
      percentOverall: overallPct,
      alightStop,
      currentStopName: curStop.stationName,
      nextStopName: nxtStop.stationName,
      currentStationId: curStop.stationId,
      isAlertTriggered: stopsRemaining > 0 && stopsRemaining <= train.alertStopsBefore,
    };
  }, [liveStops, train, delayOffset, effectiveNowFloat, firstStopMin, lastStopMin, totalRouteSpan]);

  // Auto-scroll active stop into view when station changes
  useEffect(() => {
    if (!modalOpen || progress.currentStopIdx < 0) return;
    const el = stopRowRefs.current[progress.currentStopIdx];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [progress.currentStopIdx, modalOpen]);

  // Record followed arrival once per train for Station Passport & casual quests
  useEffect(() => {
    const key = `${train.id}-${train.alightStationId}`;
    if (progress.status === 'arrived' && arrivalRecordedRef.current !== key) {
      arrivalRecordedRef.current = key;
      recordFollowedTrainArrival(train.alightStationId);
    }
  }, [progress.status, train.id, train.alightStationId]);

  // Trigger chime, vibration & OS push notification once when entering alert zone in real time
  useEffect(() => {
    const alertKey = `${train.id}-${train.alightStationId}-${progress.status}-${progress.stopsRemainingToAlight}`;
    if (progress.isAlertTriggered && pushAlertSentRef.current !== alertKey) {
      pushAlertSentRef.current = alertKey;
      const prefs = loadNotifPrefs();
      if (prefs.alightAlert) {
        const targetName = progress.alightStop?.stationName ?? train.destinationName;
        void sendPwaNotification({
          title:
            progress.status === 'arrived'
              ? `Kereta Anda sudah tiba di tujuan (${targetName})`
              : `Siap Turun · ${progress.stopsRemainingToAlight} Stasiun ke ${targetName}`,
          body:
            progress.status === 'arrived'
              ? `${train.kaNumber} sudah tiba di ${targetName}. Siapkan kartu KMT untuk tap-out.`
              : `${train.kaNumber} mendekati ${targetName}. Geser dekat pintu keluar sekarang!`,
          tag: `geprekka-alight-${train.id}`,
          url: '/',
        });
      }
    }

    if (
      progress.isAlertTriggered &&
      train.soundEnabled &&
      chimePlayedRef.current !== alertKey
    ) {
      chimePlayedRef.current = alertKey;
      playTransitChime();
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([180, 90, 180]);
        } catch {
          // Ignore vibration permission issues
        }
      }
    }
  }, [
    progress.isAlertTriggered,
    progress.status,
    progress.stopsRemainingToAlight,
    progress.alightStop?.stationName,
    train.id,
    train.kaNumber,
    train.destinationName,
    train.alightStationId,
    train.soundEnabled,
  ]);

  // Trigger OS push notification when followed train is <= 5 minutes from departure
  useEffect(() => {
    if (
      progress.status === 'waiting' &&
      progress.minutesToNextStopFloat > 0 &&
      progress.minutesToNextStopFloat <= 5 &&
      departurePushSentRef.current !== train.id
    ) {
      departurePushSentRef.current = train.id;
      const prefs = loadNotifPrefs();
      if (prefs.departureAlert) {
        const mins = Math.max(1, Math.ceil(progress.minutesToNextStopFloat));
        void sendPwaNotification({
          title: `${train.kaNumber} Berangkat ±${mins} Menit Lagi`,
          body: `Segera menuju ${train.platform} Stasiun ${train.originName} tujuan ${train.destinationName}.`,
          tag: `geprekka-dep-${train.id}`,
          url: '/',
        });
      }
    }
  }, [
    progress.status,
    progress.minutesToNextStopFloat,
    train.id,
    train.kaNumber,
    train.platform,
    train.originName,
    train.destinationName,
  ]);

  const handleSetDelayOffset = (nextDelay: number) => {
    const clamped = Math.max(-5, Math.min(45, nextDelay));
    onUpdateTrain({
      ...train,
      delayOffsetMinutes: clamped,
    });
  };

  const handleTestAlarm = () => {
    playTransitChime();
    setChimePreviewing(true);
    window.setTimeout(() => setChimePreviewing(false), 2200);
  };

  const isMovingRealtime = progress.status === 'enroute';
  const hasExitCarGuide = hasStationCarGuide(train.alightStationId);
  const statusTagLabel =
    progress.status === 'waiting'
      ? 'Menunggu'
      : progress.status === 'enroute'
        ? 'Berjalan'
        : progress.status === 'arrived'
          ? 'Tiba'
          : 'Selesai';

  // Deterministic Si Geprek state for active ride (Priority 1: Transit Hubs MRI/THB/DU/KPB/JAKK & Arrival)
  const ridePetState = useMemo(() => {
    const HUB_CODES = new Set(['MRI', 'THB', 'DU', 'KPB', 'JAKK']);
    const nextStopCode = liveStops[progress.nextStopIdx]?.stationId?.toUpperCase() ?? null;
    const curStopCode = progress.currentStationId?.toUpperCase() ?? null;
    const alightCode = train.alightStationId?.toUpperCase() ?? null;

    let activeHub: string | null = null;
    let stopsUntilHub: number | null = null;

    if (nextStopCode && HUB_CODES.has(nextStopCode)) {
      activeHub = nextStopCode;
      stopsUntilHub = 1;
    } else if (curStopCode && HUB_CODES.has(curStopCode) && progress.status === 'enroute') {
      activeHub = curStopCode;
      stopsUntilHub = 0;
    } else if (alightCode && HUB_CODES.has(alightCode) && progress.stopsRemainingToAlight <= 1) {
      activeHub = alightCode;
      stopsUntilHub = progress.stopsRemainingToAlight;
    }

    const nowMin = Math.floor(clock.minutesFloat);
    const estDensity: GeprekLevel = resolveDensityPattern({
      lineId: train.lineId,
      stationId: progress.currentStationId || train.originStationId,
      towardStationId: train.alightStationId,
      minutesWib: nowMin,
    }).level;

    return resolveSiGeprekState({
      nowMinutesWib: nowMin,
      densityLevel: estDensity,
      minutesToDeparture:
        progress.status === 'waiting' ? Math.floor(progress.minutesToNextStopFloat) : null,
      activeTransitHubCode: activeHub,
      stopsUntilTransitHub: stopsUntilHub,
      isArrivedAtDestination:
        progress.status === 'arrived' || progress.status === 'completed',
    });
  }, [liveStops, progress, train.alightStationId, clock.minutesFloat]);

  const [petDb, setPetDb] = useState<PetLocalDatabase>(() => loadPetDb());
  const [tripFeedback, setTripFeedback] = useState<string | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return subscribePetDb(() => {
      setPetDb(loadPetDb());
    });
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const showTripFeedback = (msg: string) => {
    setTripFeedback(msg);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setTripFeedback(null), 4500);
  };

  const activePetSession = useMemo(
    () => petDb.pet_trip_sessions.find((s) => s.status === 'ACTIVE') ?? null,
    [petDb.pet_trip_sessions]
  );

  const trackerDistanceKm = useMemo(() => {
    const a = KRL_STATION_COORDS[train.originStationId.toUpperCase()];
    const b = KRL_STATION_COORDS[train.alightStationId.toUpperCase()];
    if (a && b) {
      return Math.max(1.2, Number((haversineMeters(a, b) / 1000).toFixed(1)));
    }
    return Math.max(2.5, Number(((progress.alightIdx || 3) * 2.1).toFixed(1)));
  }, [train.originStationId, train.alightStationId, progress.alightIdx]);

  const trackerTransitHubs = useMemo(() => {
    const hubs = new Set<string>();
    const endIdx = Math.max(0, progress.alightIdx);
    for (let i = 0; i <= endIdx && i < liveStops.length; i++) {
      const code = liveStops[i].stationId.toUpperCase();
      if (KRL_TRANSFER_HUB_CODES.has(code)) {
        hubs.add(code);
      }
    }
    return Array.from(hubs);
  }, [liveStops, progress.alightIdx]);

  const handleTrackerCheckIn = () => {
    const nowMin = Math.floor(clock.minutesFloat);
    const estDensity: GeprekLevel = resolveDensityPattern({
      lineId: train.lineId,
      stationId: progress.currentStationId || train.originStationId,
      towardStationId: train.alightStationId,
      minutesWib: nowMin,
    }).level;
    const res = startPetTripSession({
      originCode: train.originStationId,
      destinationCode: train.alightStationId,
      transitHubs: trackerTransitHubs,
      scheduledDepartureMin: firstStopMin,
      scheduledArrivalMin: progress.alightStop?.effectiveTimeMinutes ?? lastStopMin,
      distanceKm: trackerDistanceKm,
      densityLevel: estDensity,
      gpsVerified: false,
      gpsOriginDistanceM: null,
    });
    setPetDb(res.db);
    showTripFeedback(res.message);
  };

  const handleTrackerTapOut = () => {
    const isArrived = progress.status === 'arrived' || progress.status === 'completed';
    const res = completeActiveTripSession({
      bypassMonotonicForDemo: isArrived,
    });
    setPetDb(res.db);
    showTripFeedback(res.message);
  };

  const tapOutRemainingMin = activePetSession
    ? Math.max(
        0,
        Math.ceil(
          getRequiredTapOutMin(activePetSession) -
            getSessionElapsedMonotonicMin(activePetSession)
        )
      )
    : 0;
  const canTapOutNow =
    Boolean(activePetSession) &&
    (progress.status === 'arrived' ||
      progress.status === 'completed' ||
      tapOutRemainingMin <= 0);

  const equippedCosmetics = {
    head: petDb.user_pet.equipped_head_slug,
    prop: petDb.user_pet.equipped_prop_slug,
  };

  return (
    <>
      {/* 1. Compact Floating Dock Bar (when modal is minimized on non-Home tabs) */}
      {!modalOpen && !hideFloatingDock && (
        <div className="fixed right-3 bottom-16 left-3 z-40 mx-auto max-w-xl md:right-6 md:bottom-5 md:left-auto md:w-[440px]">
          <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white/95 shadow-xl backdrop-blur-md dark:border-neutral-700 dark:bg-[#15181E]/95">
            {/* Top Emerald Progress Hairline */}
            <div className="h-1 w-full bg-neutral-100 dark:bg-neutral-800">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${progress.percentToAlight}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <LineMarker lineId={train.lineId} size="lg" />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-mono font-bold text-neutral-950 dark:text-white">
                      {train.kaNumber}
                    </span>
                    <GreenChevronStreamX active={isMovingRealtime} size="sm" />
                    <span className="truncate font-semibold text-emerald-700 dark:text-emerald-400">
                      {progress.status === 'waiting'
                        ? `Berangkat ${formatCountdown(progress.minutesToNextStopFloat)}`
                        : progress.status === 'arrived' || progress.status === 'completed'
                          ? `Tiba ${progress.alightStop?.stationName ?? train.destinationName}`
                          : progress.nextStopName}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                    {progress.status === 'arrived' || progress.status === 'completed' ? (
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">
                        Kereta sudah tiba di tujuan
                      </span>
                    ) : (
                      <>
                        {(progress.status === 'waiting' ||
                          progress.nextStopName !==
                            (progress.alightStop?.stationName ?? train.destinationName)) && (
                          <>
                            <span>
                              Turun {progress.alightStop?.stationName ?? train.destinationName}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="font-mono tabular-nums">
                          {progress.stopsRemainingToAlight} stasiun ·{' '}
                          {formatCountdown(progress.minutesToAlightFloat)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </button>

              <div className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  aria-label="Buka popup pelacak kereta"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Pantau</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Rich Interactive Real-Time Journey Popup / Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Estimasi Perjalanan ${train.kaNumber}`}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs md:items-center md:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-neutral-200 bg-white shadow-2xl md:max-h-[88vh] md:max-w-2xl md:rounded-2xl dark:border-neutral-800 dark:bg-[#15181E]">
            {/* Mobile Sheet Grab Handle */}
            <div className="flex justify-center pt-2.5 pb-1 md:hidden">
              <div className="h-1.5 w-10 rounded-full bg-neutral-300 dark:bg-neutral-700" />
            </div>

            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
              <div className="flex min-w-0 items-center gap-3">
                <LineMarker lineId={train.lineId} size="lg" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <h2 className="font-mono text-base font-extrabold tracking-tight text-neutral-950 dark:text-white">
                      {train.kaNumber}
                    </h2>
                    <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">
                      ·
                    </span>
                    <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                      {lineName}
                    </span>
                    <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">
                      ·
                    </span>
                    <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      {train.platform}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-neutral-600 dark:text-neutral-300">
                    {train.originName} → {train.destinationName}
                  </p>
                </div>
              </div>

              <div className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Tutup tampilan pelacak"
                  title="Tutup tampilan"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* High-Contrast Alight Alert / Arrived Banner */}
              {(progress.isAlertTriggered ||
                chimePreviewing ||
                progress.status === 'arrived' ||
                progress.status === 'completed') && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-white ${
                    (progress.status === 'arrived' || progress.status === 'completed') &&
                    !chimePreviewing
                      ? 'bg-emerald-700'
                      : 'bg-[#D92B2B]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <BellRing className="h-5 w-5 shrink-0" />
                    <div className="text-xs font-bold leading-snug">
                      {chimePreviewing && !progress.isAlertTriggered
                        ? `Tes alarm berbunyi · Pengingat akan aktif ${train.alertStopsBefore} stasiun sebelum ${progress.alightStop?.stationName ?? train.destinationName}.`
                        : progress.status === 'arrived' || progress.status === 'completed'
                          ? hasExitCarGuide
                            ? `Kereta Anda sudah tiba di tujuan (${progress.alightStop?.stationName})! Siapkan kartu tap-out dan cek pintu keluar.`
                            : `Kereta Anda sudah tiba di tujuan (${progress.alightStop?.stationName})! Siapkan kartu KMT untuk tap-out.`
                          : `Siap-siap turun! Tinggal ${progress.stopsRemainingToAlight} stasiun lagi menuju ${progress.alightStop?.stationName}.`}
                    </div>
                  </div>
                  {hasExitCarGuide && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalOpen(false);
                        onOpenCarGuide(train.alightStationId);
                      }}
                      className={`min-h-[36px] rounded-xl bg-white px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                        (progress.status === 'arrived' || progress.status === 'completed') &&
                        !chimePreviewing
                          ? 'text-emerald-800 hover:bg-emerald-50'
                          : 'text-[#D92B2B] hover:bg-red-50'
                      }`}
                    >
                      Cek Gerbong Keluar
                    </button>
                  )}
                </div>
              )}

              {/* Reactive Si Geprek Ride Companion Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-neutral-50/70 px-3.5 py-2.5 dark:border-neutral-800 dark:bg-[#101318]">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <SiGeprekSprite
                    state={ridePetState.state}
                    headSlot={equippedCosmetics.head}
                    chestPropSlot={equippedCosmetics.prop}
                    perchSlot={petDb.user_pet.equipped_perch_slug}
                    size={60}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold text-neutral-900 dark:text-neutral-100">
                      <span>Si Geprek · {ridePetState.title}</span>
                      <span className="font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                        Lv.{petDb.user_pet.level}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-neutral-600 dark:text-neutral-400">
                      {tripFeedback ?? ridePetState.quip}
                    </p>
                  </div>
                </div>

                {!activePetSession ? (
                  <button
                    type="button"
                    onClick={handleTrackerCheckIn}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 transition-colors hover:border-[#D92B2B]/40 hover:text-[#D92B2B] dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-200"
                  >
                    <TicketCheck className="h-3.5 w-3.5 text-[#D92B2B]" />
                    <span>Check-In XP</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleTrackerTapOut}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                      canTapOutNow
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'border border-amber-300/70 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300'
                    }`}
                  >
                    <TicketCheck className="h-3.5 w-3.5" />
                    <span>
                      {canTapOutNow ? 'Tap Out (+XP)' : `Tap Out ±${tapOutRemainingMin}m`}
                    </span>
                  </button>
                )}
              </div>

              {/* Live Real-Time Corridor Display with Green Chevrons */}
              <section className="rounded-2xl border border-neutral-200 bg-neutral-50/90 p-4 dark:border-neutral-800 dark:bg-[#101318]">
                {/* Active Station -> Green Chevron Stream -> Next Station + Live WIB Clock */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                        {progress.status === 'waiting'
                          ? 'Stasiun Keberangkatan'
                          : progress.status === 'arrived' || progress.status === 'completed'
                            ? 'Stasiun Tujuan'
                            : 'Estimasi Posisi'}
                      </div>
                      <div className="truncate text-sm font-bold text-neutral-950 dark:text-white">
                        {progress.currentStopName}
                      </div>
                    </div>

                    {/* Prominent Green Chevron Direction Indicator */}
                    <div className="flex shrink-0 items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 dark:border-emerald-900/60 dark:bg-emerald-950/40">
                      <GreenChevronStreamX active={isMovingRealtime} size="md" />
                    </div>

                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        {progress.status === 'arrived'
                          ? 'Tiba sekarang'
                          : progress.status === 'completed'
                            ? 'Jadwal hari ini selesai'
                            : progress.status === 'waiting'
                              ? `Berangkat ${formatCountdown(progress.minutesToNextStopFloat)}`
                              : `Berikutnya · ${formatCountdown(progress.minutesToNextStopFloat)}`}
                      </div>
                      <div className="truncate text-sm font-bold text-neutral-950 dark:text-white">
                        {progress.nextStopName}
                      </div>
                    </div>
                  </div>

                  {/* Real-Time Ticking WIB Clock */}
                  <div className="text-right shrink-0">
                    <div className="flex items-center justify-end gap-1 font-mono text-lg font-extrabold tabular-nums text-neutral-950 dark:text-white">
                      <span>{clock.formattedHms}</span>
                      <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                        WIB
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      {statusTagLabel}
                    </div>
                  </div>
                </div>

                {/* Horizontal Visual Progress Corridor */}
                <div className="mt-5">
                  <div className="relative flex h-6 items-center">
                    {/* Base Track */}
                    <div className="h-2 w-full rounded-full bg-neutral-200 dark:bg-neutral-800" />

                    {/* Completed Green Rail */}
                    <div
                      className="absolute left-0 h-2 rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${progress.percentOverall}%` }}
                    />

                    {/* Clickable Station Tick Markers */}
                    {liveStops.map((st, idx) => {
                      const posPct =
                        totalRouteSpan > 0
                          ? ((st.effectiveTimeMinutes - firstStopMin) / totalRouteSpan) * 100
                          : 0;
                      const isAlight = st.stationId === train.alightStationId;
                      const isDone = effectiveNowFloat >= st.effectiveTimeMinutes;
                      return (
                        <button
                          key={`${st.stationId}-tick-${idx}`}
                          type="button"
                          title={`${st.stationName} (${st.effectiveTimeFormatted} WIB)`}
                          onClick={() =>
                            onUpdateTrain({ ...train, alightStationId: st.stationId })
                          }
                          className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform hover:scale-125 ${
                            isAlight
                              ? 'z-10 h-3.5 w-3.5 border-2 border-white bg-[#D92B2B] shadow-xs dark:border-[#101318]'
                              : isDone
                                ? 'h-2.5 w-2.5 border border-white bg-emerald-600 dark:border-[#101318]'
                                : 'h-2 w-2 bg-neutral-400 dark:bg-neutral-600'
                          }`}
                          style={{ left: `${Math.max(1, Math.min(99, posPct))}%` }}
                        />
                      );
                    })}

                    {/* Live Train Position Marker with Green Forward Chevron */}
                    <div
                      className="pointer-events-none absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
                      style={{
                        left: `${Math.max(3, Math.min(97, progress.percentOverall))}%`,
                      }}
                    >
                      <div className="flex items-center gap-0.5 rounded-lg bg-emerald-600 px-1.5 py-1 text-white shadow-md ring-2 ring-white dark:ring-[#101318]">
                        <TrainFront className="h-3.5 w-3.5" />
                        <ChevronRight className="h-3 w-3 -ml-0.5" strokeWidth={3} />
                      </div>
                    </div>
                  </div>

                  {/* Corridor Endpoints Caption */}
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span className="truncate font-medium">
                      {liveStops[0]?.stationName ?? train.originName}{' '}
                      <span className="font-mono tabular-nums">
                        ({formatMinutes(firstStopMin)})
                      </span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                      {progress.percentToAlight}% ke tujuan
                    </span>
                    <span className="truncate text-right font-semibold text-[#D92B2B]">
                      Turun: {progress.alightStop?.stationName ?? train.destinationName}{' '}
                      <span className="font-mono tabular-nums">
                        ({progress.alightStop?.effectiveTimeFormatted ?? formatMinutes(lastStopMin)})
                      </span>
                    </span>
                  </div>
                </div>

                {/* 2-Column Live Telemetry Strip (non-redundant with corridor endpoints above) */}
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-neutral-200 pt-3.5 dark:border-neutral-800">
                  <div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Sisa Stasiun
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-neutral-950 dark:text-white">
                      {progress.status === 'arrived' || progress.status === 'completed'
                        ? 'Sudah tiba'
                        : `${progress.stopsRemainingToAlight} stasiun`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Sisa Waktu ke Tujuan
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-neutral-950 dark:text-white">
                      {progress.minutesToAlightFloat > 0
                        ? formatCountdown(progress.minutesToAlightFloat)
                        : 'Sudah tiba'}
                    </div>
                  </div>
                </div>
              </section>

              {/* Real-Time Sync & Signal Delay Adjustment Panel */}
              <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#15181E]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Radio className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <h3 className="text-xs font-bold text-neutral-950 dark:text-white">
                          Sinkronisasi Jadwal
                        </h3>
                        <DataSourceInfoButton
                          isOnlineSource={syncSourceLabel.includes('tersinkron')}
                          detailNote="Posisi kereta dihitung dari jadwal per stasiun + koreksi antre sinyal (bukan GPS langsung)."
                          align="left"
                        />
                      </div>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {syncSourceLabel} · Dicek{' '}
                        <span className="font-mono tabular-nums">{lastSyncedHms} WIB</span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void syncLiveTrip(true)}
                    disabled={syncing}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-semibold text-neutral-800 whitespace-nowrap transition-colors hover:border-neutral-400 disabled:opacity-60 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    {syncing ? 'Menyinkronkan...' : 'Segarkan'}
                  </button>
                </div>

                {/* Signal Delay / Antre Sinyal Real-Time Adjustment */}
                <div className="mt-3.5 border-t border-neutral-100 pt-3.5 dark:border-neutral-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                      <Clock className="h-3.5 w-3.5 text-neutral-500" />
                      <span>Koreksi Antre Sinyal / Keterlambatan</span>
                    </div>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        delayOffset > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : delayOffset < 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {delayOffset === 0
                        ? 'Tepat waktu'
                        : delayOffset > 0
                          ? `Telat +${delayOffset} mnt`
                          : `Lebih cepat ${Math.abs(delayOffset)} mnt`}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {DELAY_PRESETS.map((preset) => {
                        const active = delayOffset === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleSetDelayOffset(preset)}
                            className={`min-h-[36px] rounded-xl px-3 py-1.5 font-mono text-xs font-semibold whitespace-nowrap transition-colors ${
                              active
                                ? 'bg-emerald-600 text-white'
                                : 'border border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200'
                            }`}
                          >
                            {preset === 0 ? 'Normal' : `+${preset} mnt`}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleSetDelayOffset(delayOffset - 1)}
                        aria-label="Kurangi keterlambatan 1 menit"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetDelayOffset(delayOffset + 1)}
                        aria-label="Tambah keterlambatan 1 menit"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Alarm Configuration Row */}
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-neutral-50/70 px-4 py-3 dark:border-neutral-800 dark:bg-[#101318]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    Pengingat Turun:
                  </span>
                  <div className="flex items-center gap-0.5 rounded-xl bg-neutral-200/70 p-0.5 dark:bg-[#15181E]">
                    {[1, 2].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() =>
                          onUpdateTrain({
                            ...train,
                            alertStopsBefore: count as 1 | 2,
                          })
                        }
                        className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                          train.alertStopsBefore === count
                            ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-white'
                            : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                        }`}
                      >
                        {count} stasiun sblm
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTrain({ ...train, soundEnabled: !train.soundEnabled })
                    }
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      train.soundEnabled
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-neutral-200 bg-white text-neutral-500 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-400'
                    }`}
                  >
                    {train.soundEnabled ? (
                      <>
                        <Bell className="h-3.5 w-3.5" />
                        Suara Aktif
                      </>
                    ) : (
                      <>
                        <BellOff className="h-3.5 w-3.5" />
                        Suara Mati
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleTestAlarm}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 whitespace-nowrap transition-colors hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-200"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    Tes Alarm
                  </button>
                </div>
              </section>

              {/* Stop-by-Stop Vertical Rail Timeline with Green Chevrons */}
              <section>
                <div className="mb-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-neutral-900 dark:text-neutral-100">
                    Daftar Stasiun Rute ({liveStops.length} stasiun)
                  </span>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Ketuk stasiun mana saja untuk ubah tujuan turun
                  </span>
                </div>

                <ol className="space-y-1">
                  {liveStops.map((stop, idx) => {
                    const isPassed =
                      progress.status === 'arrived' || progress.status === 'completed'
                        ? idx < progress.currentStopIdx
                        : progress.status === 'enroute' && idx < progress.currentStopIdx;
                    const isCurrent =
                      (progress.status === 'enroute' || progress.status === 'arrived') &&
                      idx === progress.currentStopIdx;
                    const isNextStop =
                      (progress.status === 'enroute' && idx === progress.nextStopIdx) ||
                      (progress.status === 'waiting' && idx === 0);
                    const isAlightTarget = stop.stationId === train.alightStationId;
                    const isLast = idx === liveStops.length - 1;
                    const showGreenFlowBelow =
                      !isLast &&
                      progress.status === 'enroute' &&
                      idx === progress.currentStopIdx;

                    return (
                      <li
                        key={`${stop.stationId}-${idx}`}
                        ref={(el) => {
                          stopRowRefs.current[idx] = el;
                        }}
                        className="relative"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTrain({ ...train, alightStationId: stop.stationId })
                          }
                          className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-colors ${
                            isCurrent
                              ? 'border-emerald-300 bg-emerald-50/80 dark:border-emerald-800 dark:bg-emerald-950/35'
                              : isAlightTarget
                                ? 'border-red-200 bg-red-50/80 dark:border-red-900/60 dark:bg-red-950/30'
                                : isNextStop
                                  ? 'border-emerald-200/70 bg-white dark:border-emerald-900/40 dark:bg-[#15181E]'
                                  : 'border-transparent hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {/* Rail Node */}
                            <div className="flex w-6 shrink-0 flex-col items-center">
                              <span
                                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
                                  isCurrent
                                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                                    : isPassed
                                      ? 'border-emerald-500 bg-emerald-500 text-white'
                                      : isAlightTarget
                                        ? 'border-[#D92B2B] bg-[#D92B2B] text-white'
                                        : isNextStop
                                          ? 'border-emerald-500 bg-white text-emerald-600 dark:bg-[#15181E] dark:text-emerald-400'
                                          : 'border-neutral-300 bg-white dark:border-neutral-600 dark:bg-[#15181E]'
                                }`}
                              >
                                {isCurrent ? (
                                  <TrainFront className="h-3.5 w-3.5" />
                                ) : isPassed ? (
                                  <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
                                ) : isAlightTarget ? (
                                  <Flag className="h-3 w-3" />
                                ) : isNextStop ? (
                                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.75} />
                                ) : null}
                              </span>
                            </div>

                            {/* Station Label & Real-Time Inline Status */}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span
                                  className={`truncate text-sm ${
                                    isPassed
                                      ? 'font-medium text-neutral-400 line-through dark:text-neutral-500'
                                      : isCurrent
                                        ? 'font-extrabold text-emerald-900 dark:text-emerald-200'
                                        : isAlightTarget
                                          ? 'font-bold text-[#D92B2B]'
                                          : 'font-semibold text-neutral-900 dark:text-neutral-100'
                                  }`}
                                >
                                  {stop.stationName}
                                </span>
                                <span className="font-mono text-[11px] text-neutral-400 dark:text-neutral-500">
                                  {stop.stationCode}
                                </span>
                              </div>

                              {(isCurrent || isNextStop || isAlightTarget) && (
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px]">
                                  {isCurrent && progress.status === 'enroute' && (
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      Posisi saat ini
                                    </span>
                                  )}
                                  {isCurrent && progress.status === 'arrived' && (
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      Kereta tiba di sini
                                    </span>
                                  )}
                                  {isNextStop && progress.status === 'waiting' && (
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      Berangkat · {formatCountdown(progress.minutesToNextStopFloat)}
                                    </span>
                                  )}
                                  {isNextStop && progress.status === 'enroute' && (
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      Stasiun berikutnya · {formatCountdown(progress.minutesToNextStopFloat)}
                                    </span>
                                  )}
                                  {isAlightTarget && (
                                    <span className="font-bold text-[#D92B2B]">
                                      {isCurrent || isNextStop ? '· ' : ''}Turun di sini
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Right Real-Time ETA */}
                          <div className="flex flex-col items-end shrink-0">
                            <span
                              className={`font-mono text-xs tabular-nums ${
                                isPassed
                                  ? 'text-neutral-400 dark:text-neutral-600'
                                  : isCurrent
                                    ? 'font-extrabold text-emerald-800 dark:text-emerald-300'
                                    : isAlightTarget
                                      ? 'font-bold text-[#D92B2B]'
                                      : 'font-semibold text-neutral-600 dark:text-neutral-300'
                              }`}
                            >
                              {stop.effectiveTimeFormatted}
                            </span>
                            {delayOffset !== 0 && !isPassed && (
                              <span className="font-mono text-[10px] tabular-nums text-neutral-400 line-through dark:text-neutral-500">
                                {stop.scheduledFormatted}
                              </span>
                            )}
                          </div>
                        </button>

                        {/* Visual Segment Progress Connector between current stop and next stop */}
                        {showGreenFlowBelow && (
                          <div className="flex items-center gap-3 px-3 py-0.5">
                            <div className="flex w-6 shrink-0 justify-center">
                              <GreenChevronStreamY active={true} />
                            </div>
                            <div className="flex flex-1 items-center gap-2.5">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-950/60">
                                <div
                                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                                  style={{ width: `${progress.segmentPercent}%` }}
                                />
                              </div>
                              <span
                                aria-label={`Progres segmen ${progress.segmentPercent} persen`}
                                className="min-w-[34px] shrink-0 text-right font-mono text-[11px] font-bold tabular-nums text-emerald-700 dark:text-emerald-400"
                              >
                                {progress.segmentPercent}%
                              </span>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>

            {/* Sticky Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 bg-neutral-50/90 px-5 py-3 dark:border-neutral-800 dark:bg-[#101318]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    onReportTrain(train, progress.currentStationId);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 whitespace-nowrap transition-colors hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-100"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  Lapor Kondisi KA
                </button>
                <ShareTrainButton
                  getPayload={() => buildFollowedTrainSharePayload(train)}
                  onShareResult={onShareResult}
                  className="min-h-[42px] px-3.5 py-2 dark:bg-[#15181E]"
                />
              </div>

              {hasExitCarGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    onOpenCarGuide(train.alightStationId);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D92B2B] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C]"
                >
                  <Compass className="h-4 w-4" />
                  Gerbong Keluar {progress.alightStop?.stationName ?? ''}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
