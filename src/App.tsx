/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { CalendarClock, Compass, Repeat2, TrainFront } from 'lucide-react';
import { CarPositionGuide } from './components/CarPositionGuide';
import { ChickenMascot } from './components/ChickenMascot';
import { CommuteHome } from './components/CommuteHome';
import { FollowedTrainTracker } from './components/FollowedTrainTracker';
import { ScaleStyleProvider } from './components/GeprekMeter';
import { NotificationCenterButton } from './components/NotificationCenterButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportModal } from './components/ReportModal';
import { ScheduleExplorer } from './components/ScheduleExplorer';
import { TransitSurvival } from './components/TransitSurvival';
import { INITIAL_CROWD_REPORTS, LINE_SEQUENCES, STATION_BY_ID } from './data/krlData';
import {
  CrowdReport,
  CustomModeTimes,
  FavoriteRoute,
  FollowedTrain,
  ScheduledStop,
  TimeSimulationMode,
  TrainDeparture,
} from './types/krl';
import {
  DEFAULT_MODE_TIMES,
  formatMinutes,
  getJakartaNowMinutes,
} from './utils/scheduleEngine';
import {
  isFollowedTrainExpired,
  withFreshFollowedTimestamps,
} from './utils/followedTrainLifecycle';
import { recordCrowdReportActivity } from './utils/petRepository';
import {
  ShareOutcome,
  ShareTrainPayload,
  parseSharedTrainFromSearch,
} from './utils/shareTrain';

type TabId = 'home' | 'schedule' | 'cars' | 'transit';

const STORAGE_KEYS = {
  home: 'geprekka_home_station',
  work: 'geprekka_work_station',
  reports: 'geprekka_crowd_reports',
  theme: 'geprekka_theme',
  modeTimes: 'geprekka_mode_times',
  followedTrain: 'geprekka_followed_train',
  favoriteRoutes: 'geprekka_favorite_routes',
  defaultFavoriteRoute: 'geprekka_default_favorite_route',
};

const DEFAULT_FAVORITE_ROUTES: FavoriteRoute[] = [
  { id: 'fav-kerja', label: 'Kerja', fromStationId: 'DPB', toStationId: 'SUD' },
  { id: 'fav-kuliah', label: 'Kuliah', fromStationId: 'KBY', toStationId: 'TGS' },
  { id: 'fav-kantor', label: 'Lainnya', fromStationId: 'BKS', toStationId: 'THB' },
];

function resolveStationId(id: string): string {
  const st = STATION_BY_ID[id];
  return st ? (st.redirectToStationId ?? st.id) : id;
}

const NAV_ITEMS: { id: TabId; label: string; icon: typeof TrainFront }[] = [
  { id: 'home', label: 'Beranda', icon: TrainFront },
  { id: 'schedule', label: 'Jadwal', icon: CalendarClock },
  { id: 'cars', label: 'Gerbong', icon: Compass },
  { id: 'transit', label: 'Transit', icon: Repeat2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('home');

  const [favoriteRoutes, setFavoriteRoutes] = useState<FavoriteRoute[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.favoriteRoutes);
      if (raw) {
        const parsed = JSON.parse(raw) as FavoriteRoute[];
        if (Array.isArray(parsed)) {
          return parsed
            .filter(
              (r) =>
                r &&
                typeof r.id === 'string' &&
                typeof r.label === 'string' &&
                STATION_BY_ID[r.fromStationId] &&
                STATION_BY_ID[r.toStationId]
            )
            .map((r) => ({
              ...r,
              fromStationId: resolveStationId(r.fromStationId),
              toStationId: resolveStationId(r.toStationId),
            }));
        }
      }
    } catch {
      // Fallback to starter favorites
    }
    return DEFAULT_FAVORITE_ROUTES;
  });

  const [defaultFavoriteRouteId, setDefaultFavoriteRouteId] = useState<string | null>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.defaultFavoriteRoute);
    return saved || null;
  });

  const [homeStationId, setHomeStationId] = useState<string>(() => {
    const defId = localStorage.getItem(STORAGE_KEYS.defaultFavoriteRoute);
    if (defId) {
      const defRoute = favoriteRoutes.find((r) => r.id === defId);
      if (defRoute) return defRoute.fromStationId;
    }
    const saved = localStorage.getItem(STORAGE_KEYS.home);
    const st = saved ? STATION_BY_ID[saved] : undefined;
    return st ? (st.redirectToStationId ?? st.id) : 'KBY';
  });

  const [workStationId, setWorkStationId] = useState<string>(() => {
    const defId = localStorage.getItem(STORAGE_KEYS.defaultFavoriteRoute);
    if (defId) {
      const defRoute = favoriteRoutes.find((r) => r.id === defId);
      if (defRoute) return defRoute.toStationId;
    }
    const saved = localStorage.getItem(STORAGE_KEYS.work);
    const st = saved ? STATION_BY_ID[saved] : undefined;
    return st ? (st.redirectToStationId ?? st.id) : 'TGS';
  });

  const [customModeTimes, setCustomModeTimes] = useState<CustomModeTimes>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.modeTimes);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CustomModeTimes>;
        if (
          typeof parsed.morning_peak === 'number' &&
          typeof parsed.midday === 'number' &&
          typeof parsed.evening_peak === 'number'
        ) {
          return {
            morning_peak: parsed.morning_peak,
            midday: parsed.midday,
            evening_peak: parsed.evening_peak,
          };
        }
      }
    } catch {
      // Fallback to defaults
    }
    return DEFAULT_MODE_TIMES;
  });

  const [timeMode, setTimeMode] = useState<TimeSimulationMode>('live');
  const [liveNowMinutes, setLiveNowMinutes] = useState<number>(() =>
    getJakartaNowMinutes('live')
  );
  const nowMinutes =
    timeMode === 'live' ? liveNowMinutes : customModeTimes[timeMode];

  // Default to Home -> Work on initial load, user can swap anytime
  const [isReturnTrip, setIsReturnTrip] = useState<boolean>(false);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_KEYS.theme) === 'dark';
  });

  const [crowdReports, setCrowdReports] = useState<CrowdReport[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.reports);
      if (raw) {
        const parsed = JSON.parse(raw) as CrowdReport[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to initial bundled reports
    }
    return INITIAL_CROWD_REPORTS;
  });

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportTargetTrain, setReportTargetTrain] = useState<TrainDeparture | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [followedTrain, setFollowedTrain] = useState<FollowedTrain | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.followedTrain);
      if (raw) {
        const parsed = JSON.parse(raw) as FollowedTrain;
        if (parsed && parsed.kaNumber && Array.isArray(parsed.stops)) {
          const normalized = withFreshFollowedTimestamps(parsed);
          if (isFollowedTrainExpired(normalized)) {
            localStorage.removeItem(STORAGE_KEYS.followedTrain);
            return null;
          }
          return normalized;
        }
      }
    } catch {
      // Ignore storage error
    }
    return null;
  });
  const [trackerModalOpen, setTrackerModalOpen] = useState<boolean>(false);

  // Contextual deep links between tabs
  const [carGuideStationId, setCarGuideStationId] = useState<string>('MRI');
  const [transitPair, setTransitPair] = useState<{ origin: string; dest: string }>({
    origin: 'DPB',
    dest: 'SUD',
  });

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem(STORAGE_KEYS.theme, 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem(STORAGE_KEYS.theme, 'light');
    }
  }, [darkMode]);

  // Persist Home / Work stations
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.home, homeStationId);
  }, [homeStationId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.work, workStationId);
  }, [workStationId]);

  // Persist user reports
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.reports, JSON.stringify(crowdReports.slice(0, 25)));
  }, [crowdReports]);

  // Persist custom mode times
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.modeTimes, JSON.stringify(customModeTimes));
  }, [customModeTimes]);

  // Persist followed train & auto-expire 2 hours after arrival
  useEffect(() => {
    if (followedTrain) {
      if (isFollowedTrainExpired(followedTrain)) {
        setFollowedTrain(null);
        setTrackerModalOpen(false);
        localStorage.removeItem(STORAGE_KEYS.followedTrain);
        return;
      }
      localStorage.setItem(STORAGE_KEYS.followedTrain, JSON.stringify(followedTrain));
    } else {
      localStorage.removeItem(STORAGE_KEYS.followedTrain);
    }
  }, [followedTrain]);

  useEffect(() => {
    if (!followedTrain) return;
    const timer = window.setInterval(() => {
      if (isFollowedTrainExpired(followedTrain)) {
        setFollowedTrain(null);
        setTrackerModalOpen(false);
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [followedTrain]);

  // Persist favorite routes & default favorite route
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.favoriteRoutes, JSON.stringify(favoriteRoutes));
  }, [favoriteRoutes]);

  useEffect(() => {
    if (defaultFavoriteRouteId) {
      localStorage.setItem(STORAGE_KEYS.defaultFavoriteRoute, defaultFavoriteRouteId);
    } else {
      localStorage.removeItem(STORAGE_KEYS.defaultFavoriteRoute);
    }
  }, [defaultFavoriteRouteId]);

  // Keep real Jakarta clock synced continuously (even while previewing Berangkat/Siang/Pulang modes)
  useEffect(() => {
    const updateClock = () => {
      setLiveNowMinutes(getJakartaNowMinutes('live'));
    };
    updateClock();
    const timer = window.setInterval(updateClock, 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleChangeTimeMode = (mode: TimeSimulationMode) => {
    setTimeMode(mode);
    const liveMin = getJakartaNowMinutes('live');
    setLiveNowMinutes(liveMin);
    if (mode === 'morning_peak') {
      setIsReturnTrip(false);
    } else if (mode === 'evening_peak') {
      setIsReturnTrip(true);
    } else if (mode === 'live') {
      setIsReturnTrip(liveMin >= customModeTimes.evening_peak);
    }
  };

  const handleUpdateModeTime = (
    key: keyof CustomModeTimes,
    minutes: number
  ) => {
    const clamped = ((minutes % 1440) + 1440) % 1440;
    setCustomModeTimes((prev) => ({ ...prev, [key]: clamped }));
  };

  const handleResetModeTimes = () => {
    setCustomModeTimes(DEFAULT_MODE_TIMES);
  };

  const handleSaveFavoriteRoute = (
    payload: Omit<FavoriteRoute, 'id'> & { id?: string },
    setAsDefault: boolean
  ) => {
    const cleanLabel = payload.label.trim() || 'Rute Favorit';
    const fromId = resolveStationId(payload.fromStationId);
    const toId = resolveStationId(payload.toStationId);
    if (fromId === toId) return;

    const targetId = payload.id ?? `fav-${Date.now()}`;
    setFavoriteRoutes((prev) => {
      const exists = prev.some((r) => r.id === targetId);
      if (exists) {
        return prev.map((r) =>
          r.id === targetId
            ? { ...r, label: cleanLabel, fromStationId: fromId, toStationId: toId }
            : r
        );
      }
      return [...prev, { id: targetId, label: cleanLabel, fromStationId: fromId, toStationId: toId }];
    });

    if (setAsDefault) {
      setDefaultFavoriteRouteId(targetId);
      setHomeStationId(fromId);
      setWorkStationId(toId);
      setIsReturnTrip(false);
    } else if (defaultFavoriteRouteId === targetId) {
      setDefaultFavoriteRouteId(null);
    }
    setToastMessage(
      setAsDefault
        ? `Rute "${cleanLabel}" disimpan & dijadikan default.`
        : `Rute "${cleanLabel}" tersimpan.`
    );
    window.setTimeout(() => setToastMessage(null), 3000);
  };

  const handleDeleteFavoriteRoute = (id: string) => {
    setFavoriteRoutes((prev) => prev.filter((r) => r.id !== id));
    if (defaultFavoriteRouteId === id) {
      setDefaultFavoriteRouteId(null);
    }
  };

  const handleToggleDefaultFavorite = (id: string) => {
    if (defaultFavoriteRouteId === id) {
      setDefaultFavoriteRouteId(null);
      setToastMessage('Rute default dinonaktifkan.');
      window.setTimeout(() => setToastMessage(null), 2500);
      return;
    }
    const target = favoriteRoutes.find((r) => r.id === id);
    if (!target) return;
    setDefaultFavoriteRouteId(id);
    setHomeStationId(target.fromStationId);
    setWorkStationId(target.toStationId);
    setIsReturnTrip(false);
    setToastMessage(`"${target.label}" diatur sebagai rute default.`);
    window.setTimeout(() => setToastMessage(null), 3000);
  };

  const handleOpenReport = (train: TrainDeparture | null) => {
    setReportTargetTrain(train);
    setReportModalOpen(true);
  };

  const handleSubmitReport = (
    payload: Omit<CrowdReport, 'id' | 'timestampMs' | 'minutesAgo' | 'helpfulCount'>
  ) => {
    const newReport: CrowdReport = {
      ...payload,
      id: `user-${Date.now()}`,
      timestampMs: Date.now(),
      minutesAgo: 0,
      helpfulCount: 1,
    };
    setCrowdReports((prev) => [newReport, ...prev]);
    recordCrowdReportActivity();
    setToastMessage(`Laporan ${payload.kaNumber} terkirim. Terima kasih infonya!`);
    window.setTimeout(() => setToastMessage(null), 3500);
  };

  const handleUpvoteReport = (id: string) => {
    setCrowdReports((prev) =>
      prev.map((r) => (r.id === id ? { ...r, helpfulCount: r.helpfulCount + 1 } : r))
    );
  };

  const handleFollowTrain = (
    train: TrainDeparture,
    alightStationId?: string,
    arrivalMinutesOverride?: number
  ) => {
    const targetAlightId = alightStationId || train.destinationStationId;
    let stops: ScheduledStop[] = (train.stops ?? []).map((s) => ({ ...s }));

    // Synthesize stop-by-stop timeline along the line if train.stops has fewer than 2 stops
    if (stops.length < 2) {
      let segmentIds: string[] = [];
      const candidateLines = [
        LINE_SEQUENCES[train.lineId] ?? [],
        ...Object.values(LINE_SEQUENCES),
      ];

      for (const seq of candidateLines) {
        const i1 = seq.indexOf(train.originStationId);
        const i2 = seq.indexOf(targetAlightId);
        if (i1 !== -1 && i2 !== -1 && i1 !== i2) {
          const step = i2 > i1 ? 1 : -1;
          for (let idx = i1; step > 0 ? idx <= i2 : idx >= i2; idx += step) {
            segmentIds.push(seq[idx]);
          }
          break;
        }
      }

      // Final safety net if origin and target are on different lines
      if (segmentIds.length < 2) {
        segmentIds =
          train.originStationId !== targetAlightId
            ? [train.originStationId, targetAlightId]
            : [train.originStationId, train.destinationStationId];
      }

      const rawDur =
        arrivalMinutesOverride !== undefined
          ? arrivalMinutesOverride >= train.departureMinutes
            ? arrivalMinutesOverride - train.departureMinutes
            : arrivalMinutesOverride + 1440 - train.departureMinutes
          : (segmentIds.length - 1) * 4;
      const totalDur = Math.max((segmentIds.length - 1) * 2, rawDur);

      stops = segmentIds.map((stId, idx) => {
        const frac = segmentIds.length > 1 ? idx / (segmentIds.length - 1) : 0;
        const tMin = Math.round(train.departureMinutes + frac * totalDur);
        const st = STATION_BY_ID[stId];
        return {
          stationId: stId,
          stationName: st?.name ?? stId,
          stationCode: st?.code ?? stId,
          timeMinutes: tMin,
          timeFormatted: formatMinutes(tMin),
        };
      });
    } else {
      // Ensure existing stops have strictly increasing timeMinutes (even across midnight or coarse data)
      for (let i = 1; i < stops.length; i++) {
        if (stops[i].timeMinutes < stops[i - 1].timeMinutes - 720) {
          stops[i].timeMinutes += 1440;
        }
        if (stops[i].timeMinutes <= stops[i - 1].timeMinutes) {
          stops[i].timeMinutes = stops[i - 1].timeMinutes + 2;
        }
        if (!stops[i].timeFormatted || stops[i].timeFormatted === '--:--') {
          stops[i].timeFormatted = formatMinutes(stops[i].timeMinutes);
        }
      }
    }

    const lastStop = stops[stops.length - 1];
    const resolvedAlightId = stops.some((s) => s.stationId === targetAlightId)
      ? targetAlightId
      : lastStop?.stationId ?? targetAlightId;

    // If user clicks the exact same train already being followed, just re-open its tracker
    if (
      followedTrain &&
      followedTrain.kaNumber === train.kaNumber &&
      followedTrain.originStationId === train.originStationId &&
      followedTrain.departureMinutes === (stops[0]?.timeMinutes ?? train.departureMinutes)
    ) {
      setTrackerModalOpen(true);
      return;
    }

    const previousKa = followedTrain?.kaNumber ?? null;

    const nextFollowed = withFreshFollowedTimestamps({
      id: `${train.kaNumber}-${train.originStationId}-${train.departureMinutes}`,
      kaNumber: train.kaNumber,
      lineId: train.lineId,
      originStationId: train.originStationId,
      originName: STATION_BY_ID[train.originStationId]?.name ?? train.originStationId,
      destinationStationId: train.destinationStationId,
      destinationName: train.destinationName,
      alightStationId: resolvedAlightId,
      platform: train.platform,
      departureMinutes: stops[0]?.timeMinutes ?? train.departureMinutes,
      arrivalMinutes:
        lastStop?.timeMinutes ??
        arrivalMinutesOverride ??
        train.departureMinutes + 30,
      stops,
      alertStopsBefore: 1,
      soundEnabled: true,
      followedAtMs: Date.now(),
      delayOffsetMinutes: train.delayMinutes || 0,
    });

    setFollowedTrain(nextFollowed);
    setTrackerModalOpen(true);
    const alightName = STATION_BY_ID[resolvedAlightId]?.name ?? resolvedAlightId;
    setToastMessage(
      previousKa
        ? `Mengganti ${previousKa} → mengikuti ${train.kaNumber} (Turun ${alightName})`
        : `Mengikuti ${train.kaNumber} · Alarm aktif untuk ${alightName}`
    );
    window.setTimeout(() => setToastMessage(null), 3500);
  };

  const handleShareResult = (outcome: ShareOutcome, payload: ShareTrainPayload) => {
    if (outcome === 'cancelled') return;
    if (outcome === 'copied') {
      setToastMessage(`Jadwal ${payload.kaNumber} & tautan disalin ke clipboard.`);
    } else if (outcome === 'shared') {
      setToastMessage(`Berhasil membagikan ${payload.kaNumber}.`);
    } else {
      setToastMessage('Tidak dapat menyalin jadwal saat ini.');
    }
    window.setTimeout(() => setToastMessage(null), 3000);
  };

  // Open shared train / schedule directly when arriving from a Geprekka share link (?share=1&...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const parsed = parseSharedTrainFromSearch(window.location.search);
    if (!parsed) return;

    setHomeStationId(parsed.originStationId);
    setWorkStationId(parsed.destinationStationId);
    setIsReturnTrip(false);
    setActiveTab('home');

    const destName =
      STATION_BY_ID[parsed.destinationStationId]?.name ?? parsed.destinationStationId;
    handleFollowTrain(
      {
        id: `shared-${parsed.kaNumber}-${parsed.originStationId}-${parsed.departureMinutes}`,
        kaNumber: parsed.kaNumber,
        lineId: parsed.lineId,
        originStationId: parsed.originStationId,
        destinationStationId: parsed.destinationStationId,
        destinationName: destName,
        departureMinutes: parsed.departureMinutes,
        departureFormatted: formatMinutes(parsed.departureMinutes),
        minutesAway: parsed.departureMinutes - liveNowMinutes,
        platform: parsed.platform,
        formation: parsed.lineId === 'B' ? 12 : 10,
        geprekLevel: 3,
        delayMinutes: parsed.delayOffsetMinutes,
        currentPositionText: '',
        acStatus: 'Dingin',
        reportCount: 1,
        stops: [],
      },
      parsed.destinationStationId,
      parsed.arrivalMinutes
    );

    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {
      // Ignore history API restrictions in embedded frames
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdateFollowedTrain = (updated: FollowedTrain) => {
    setFollowedTrain(withFreshFollowedTimestamps(updated));
  };

  const handleStopFollowingTrain = () => {
    setFollowedTrain(null);
    setTrackerModalOpen(false);
    setToastMessage('Berhenti mengikuti kereta.');
    window.setTimeout(() => setToastMessage(null), 2500);
  };

  const activeOriginId = isReturnTrip ? workStationId : homeStationId;
  const activeDefaultLine = STATION_BY_ID[activeOriginId]?.lines[0] ?? 'B';

  return (
    <ScaleStyleProvider>
    <div className="min-h-screen bg-[#F6F6F4] text-[#111315] dark:bg-[#0D0F12] dark:text-[#F3F4F6]">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 h-[56px] border-b border-neutral-200 bg-white/95 backdrop-blur-md dark:border-neutral-800 dark:bg-[#15181E]/95">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand mark with chicken mascot emblem */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="inline-flex items-center gap-2 text-xl font-extrabold tracking-tight text-neutral-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D92B2B] dark:text-white"
          >
            <ChickenMascot mood="chill" size="xs" alt="Maskot ayam Geprekka" />
            <span>
              geprek<span className="text-[#D92B2B]">ka</span>
            </span>
          </button>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-7 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative flex h-[56px] items-center text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'text-neutral-950 dark:text-white'
                      : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#D92B2B]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: PWA Install, Push Notifications & Primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <NotificationCenterButton />
            <button
              type="button"
              onClick={() => handleOpenReport(null)}
              className="min-h-[40px] rounded-xl bg-[#D92B2B] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#B91C1C] active:scale-[0.98] sm:px-4"
            >
              Lapor Geprek
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-6xl px-4 pt-6 pb-24 sm:px-6 md:pb-12">
        {activeTab === 'home' && (
          <CommuteHome
            homeStationId={homeStationId}
            workStationId={workStationId}
            isReturnTrip={isReturnTrip}
            onChangeHome={setHomeStationId}
            onChangeWork={setWorkStationId}
            onSwapDirection={() => setIsReturnTrip((prev) => !prev)}
            onApplyPresetRoute={(fromId, toId) => {
              setIsReturnTrip(false);
              setHomeStationId(fromId);
              setWorkStationId(toId);
            }}
            favoriteRoutes={favoriteRoutes}
            defaultFavoriteRouteId={defaultFavoriteRouteId}
            onSaveFavoriteRoute={handleSaveFavoriteRoute}
            onDeleteFavoriteRoute={handleDeleteFavoriteRoute}
            onToggleDefaultFavorite={handleToggleDefaultFavorite}
            nowMinutes={nowMinutes}
            liveNowMinutes={liveNowMinutes}
            timeMode={timeMode}
            customModeTimes={customModeTimes}
            onChangeTimeMode={handleChangeTimeMode}
            onUpdateModeTime={handleUpdateModeTime}
            onResetModeTimes={handleResetModeTimes}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            crowdReports={crowdReports}
            onUpvoteReport={handleUpvoteReport}
            onOpenReportForTrain={handleOpenReport}
            followedTrain={followedTrain}
            followedKaNumber={followedTrain?.kaNumber ?? null}
            onOpenFollowedTracker={() => setTrackerModalOpen(true)}
            onStopFollowingTrain={handleStopFollowingTrain}
            onFollowTrain={(train, alightId, arrMin) =>
              handleFollowTrain(train, alightId, arrMin)
            }
            onJumpToTransit={(orig, dst) => {
              setTransitPair({ origin: orig, dest: dst });
              setActiveTab('transit');
            }}
            onJumpToCarGuide={(stId) => {
              setCarGuideStationId(stId);
              setActiveTab('cars');
            }}
            onShareResult={handleShareResult}
          />
        )}

        {activeTab === 'schedule' && (
          <ScheduleExplorer
            nowMinutes={liveNowMinutes}
            crowdReports={crowdReports}
            onOpenReportForTrain={handleOpenReport}
            followedKaNumber={followedTrain?.kaNumber ?? null}
            onFollowTrain={(train, alightId, arrMin) =>
              handleFollowTrain(train, alightId, arrMin)
            }
            onJumpToTransit={(orig, dst) => {
              setTransitPair({ origin: orig, dest: dst });
              setActiveTab('transit');
            }}
            onShareResult={handleShareResult}
          />
        )}

        {activeTab === 'cars' && (
          <CarPositionGuide
            key={carGuideStationId}
            initialStationId={carGuideStationId}
          />
        )}

        {activeTab === 'transit' && (
          <TransitSurvival
            key={`${transitPair.origin}-${transitPair.dest}`}
            initialOriginId={transitPair.origin}
            initialDestId={transitPair.dest}
            nowMinutes={nowMinutes}
            crowdReports={crowdReports}
            onJumpToCarGuide={(stId) => {
              setCarGuideStationId(stId);
              setActiveTab('cars');
            }}
          />
        )}
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden border-t border-neutral-200 py-6 md:block dark:border-neutral-800/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 text-xs text-neutral-500 dark:text-neutral-400">
          <span className="inline-flex items-center gap-2">
            <ChickenMascot mood="chill" size="xs" alt="Maskot ayam Geprekka" />
            <span>geprekka · Jadwal alternatif KRL Commuter Line Jabodetabek</span>
          </span>
          <span>Data Gapeka tersimpan lokal · Tanpa login</span>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (56px height, keeping total sticky <= 15%) */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed right-0 bottom-0 left-0 z-30 grid h-14 grid-cols-4 border-t border-neutral-200 bg-white/95 backdrop-blur-md md:hidden dark:border-neutral-800 dark:bg-[#15181E]/95"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive
                  ? 'text-[#D92B2B]'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Live Real-Time Followed Train Tracker */}
      {followedTrain && (
        <FollowedTrainTracker
          train={followedTrain}
          modalOpen={trackerModalOpen}
          onModalOpenChange={setTrackerModalOpen}
          hideFloatingDock={activeTab === 'home'}
          onUpdateTrain={handleUpdateFollowedTrain}
          onReportTrain={(ft, currentStId) => {
            handleOpenReport({
              id: ft.id,
              kaNumber: ft.kaNumber,
              lineId: ft.lineId,
              originStationId: currentStId,
              destinationStationId: ft.destinationStationId,
              destinationName: ft.destinationName,
              departureMinutes: ft.departureMinutes,
              departureFormatted: formatMinutes(ft.departureMinutes),
              minutesAway: 0,
              platform: ft.platform,
              formation: 10,
              geprekLevel: 3,
              delayMinutes: 0,
              currentPositionText: '',
              acStatus: 'Dingin',
              reportCount: 1,
              stops: ft.stops,
            });
          }}
          onOpenCarGuide={(stId) => {
            setCarGuideStationId(stId);
            setActiveTab('cars');
          }}
          onShareResult={handleShareResult}
        />
      )}

      {/* 1-Tap Crowd Report Modal */}
      <ReportModal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        defaultTrain={reportTargetTrain}
        defaultStationId={activeOriginId}
        defaultLineId={activeDefaultLine}
        onSubmitReport={handleSubmitReport}
      />

      {/* Offline-first status pill (only visible when disconnected) */}
      <OfflineIndicator />

      {/* Non-blocking submission toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed right-4 bottom-20 z-50 rounded-xl bg-neutral-900 px-4 py-3 text-xs font-semibold text-white shadow-lg md:bottom-6 dark:bg-white dark:text-neutral-950"
        >
          {toastMessage}
        </div>
      )}
    </div>
    </ScaleStyleProvider>
  );
}
