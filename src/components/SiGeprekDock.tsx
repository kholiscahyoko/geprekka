import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Compass,
  Flame,
  History,
  Lock,
  MapPin,
  ShieldCheck,
  Shirt,
  SlidersHorizontal,
  Target,
  TicketCheck,
  X,
} from 'lucide-react';
import { ECONOMY_COPY, getWibTimeGreeting } from '../data/geprekkaMicrocopy';
import { GeprekLevel } from '../types/krl';
import {
  PET_ITEMS_CATALOG,
  PetLocalDatabase,
  calculateTripReward,
  cancelActiveTripSession,
  checkOfflineStationGeofence,
  completeActiveTripSession,
  computeProgression,
  equipPetCosmetic,
  feedSiGeprek,
  getAntiCheatStatus,
  getCurrentQuests,
  getRequiredTapOutMin,
  getSessionElapsedMonotonicMin,
  loadPetDb,
  purchasePetItem,
  startPetTripSession,
  subscribePetDb,
} from '../utils/petRepository';
import { BadgeCardRenderData } from '../utils/badgeCardCanvas';
import {
  ALL_PET_STATES_META,
  PetStateInput,
  SiGeprekMicroReaction,
  SiGeprekSpriteState,
  pickFeedQuip,
  pickPokeQuip,
  resolveSiGeprekState,
} from '../utils/petStateResolver';
import { loadNotifPrefs, sendPwaNotification } from '../utils/pwaNotifications';
import { BadgeShareModal } from './BadgeShareModal';
import { PassportDrawer, QuestsDrawer } from './QuestsAndPassportDrawers';
import { SiGeprekSprite, SpriteRenderMode } from './SiGeprekSprite';

const STATE_PREVIEW_GROUPS: {
  label: string;
  items: { state: SiGeprekSpriteState; short: string }[];
}[] = [
  {
    label: 'Prioritas 1 · Transit Hub KRL',
    items: [
      { state: 'TRANSIT_01_MANGGARAI', short: 'Manggarai' },
      { state: 'TRANSIT_02_TANAH_ABANG', short: 'Tanah Abang' },
      { state: 'TRANSIT_03_DURI', short: 'Duri' },
      { state: 'TRANSIT_04_KAMPUNG_BANDAN', short: 'KPB / JAKK' },
      { state: 'TRANSIT_05_ARRIVED', short: 'Sampai Gate' },
    ],
  },
  {
    label: 'Prioritas 2 · Urgensi Jadwal',
    items: [
      { state: 'STATUS_HURRY_UP', short: '< 4 Menit' },
      { state: 'STATUS_LONG_WAIT', short: 'Jeda > 15m' },
      { state: 'STATUS_LAST_TRAIN', short: 'Kereta Terakhir' },
    ],
  },
  {
    label: 'Prioritas 3 & 4 · Kepadatan & Dipo',
    items: [
      { state: 'DENSITY_1_SEPI', short: '1 · Sepi' },
      { state: 'DENSITY_2_LONGGAR', short: '2 · Okay' },
      { state: 'DENSITY_3_SEDANG', short: '3 · Ramai' },
      { state: 'DENSITY_4_PADAT', short: '4 · Padat' },
      { state: 'DENSITY_5_GEPREK', short: '5 · Geprek' },
      { state: 'PET_SLEEP_OFF_HOURS', short: 'Tidur 00–04' },
    ],
  },
];

export interface ActiveRouteCheckInContext {
  originCode: string;
  destinationCode: string;
  transitHubs: string[];
  scheduledDepartureMin: number;
  scheduledArrivalMin: number;
  distanceKm: number;
  densityLevel: GeprekLevel;
}

interface SiGeprekDockProps {
  resolverInput: Omit<PetStateInput, 'forcedState'>;
  routeContext?: ActiveRouteCheckInContext | null;
}

export function SiGeprekDock({ resolverInput, routeContext }: SiGeprekDockProps) {
  const [db, setDb] = useState<PetLocalDatabase>(() => loadPetDb());
  const [microReaction, setMicroReaction] = useState<SiGeprekMicroReaction>(null);
  const [pokeKey, setPokeKey] = useState(0);
  const [pokeCount, setPokeCount] = useState(0);
  const [feedCount, setFeedCount] = useState(0);
  const [reactionQuip, setReactionQuip] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [checkingGps, setCheckingGps] = useState(false);
  const [celebratingArrival, setCelebratingArrival] = useState(false);

  const [activeDrawer, setActiveDrawer] = useState<
    'none' | 'quests' | 'passport' | 'shop' | 'ledger' | 'states'
  >('none');
  const [shareCardData, setShareCardData] = useState<BadgeCardRenderData | null>(null);
  const [previewState, setPreviewState] = useState<SiGeprekSpriteState | null>(null);
  const [renderMode, setRenderMode] = useState<SpriteRenderMode>('illustrated');
  const [tickNow, setTickNow] = useState(0);

  const reactionTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const tapOutNotifiedSessionRef = useRef<string | null>(null);

  useEffect(() => {
    return subscribePetDb(() => {
      setDb(loadPetDb());
    });
  }, []);

  const activeSession = useMemo(
    () => db.pet_trip_sessions.find((s) => s.status === 'ACTIVE') ?? null,
    [db.pet_trip_sessions]
  );

  // Tick every 15s while a trip session is active so monotonic Tap-Out progress updates smoothly
  useEffect(() => {
    if (!activeSession) return;
    const id = window.setInterval(() => setTickNow((t) => t + 1), 15_000);
    return () => window.clearInterval(id);
  }, [activeSession]);

  useEffect(() => {
    return () => {
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showNotice = (msg: string) => {
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    setStatusNotice(msg);
    noticeTimerRef.current = window.setTimeout(() => setStatusNotice(null), 4500);
  };

  const pet = db.user_pet;
  const ownedSlugs = useMemo(
    () => new Set(db.user_pet_items.map((u) => u.item_slug)),
    [db.user_pet_items]
  );
  const progression = useMemo(() => computeProgression(pet.total_xp), [pet.total_xp]);
  const antiCheat = useMemo(() => getAntiCheatStatus(db), [db, tickNow]);
  const claimableQuestCount = useMemo(() => getCurrentQuests(db).claimableCount, [db]);

  const resolved = useMemo(
    () =>
      resolveSiGeprekState({
        ...resolverInput,
        isArrivedAtDestination: celebratingArrival || resolverInput.isArrivedAtDestination,
        forcedState: previewState,
      }),
    [resolverInput, celebratingArrival, previewState]
  );

  const checkInPreview = useMemo(() => {
    if (!routeContext) return null;
    return {
      gps: calculateTripReward({
        distanceKm: routeContext.distanceKm,
        densityLevel: routeContext.densityLevel,
        transitHubs: routeContext.transitHubs,
        departureMinutesWib: routeContext.scheduledDepartureMin,
        gpsVerified: true,
        hungerScore: pet.hunger_score,
      }),
      schedule: calculateTripReward({
        distanceKm: routeContext.distanceKm,
        densityLevel: routeContext.densityLevel,
        transitHubs: routeContext.transitHubs,
        departureMinutesWib: routeContext.scheduledDepartureMin,
        gpsVerified: false,
        hungerScore: pet.hunger_score,
      }),
    };
  }, [routeContext, pet.hunger_score]);

  const activeSessionProgress = useMemo(() => {
    if (!activeSession) return null;
    const elapsedMin = getSessionElapsedMonotonicMin(activeSession);
    const requiredMin = getRequiredTapOutMin(activeSession);
    const ready = elapsedMin >= requiredMin;
    const remainingMin = Math.max(0, Math.ceil(requiredMin - elapsedMin));
    const pct = Math.min(100, Math.round((elapsedMin / Math.max(1, requiredMin)) * 100));
    return { elapsedMin, requiredMin, ready, remainingMin, pct };
  }, [activeSession, tickNow]);

  // Send OS push alert once when an active trip session unlocks Tap Out
  useEffect(() => {
    if (
      activeSession &&
      activeSessionProgress?.ready &&
      tapOutNotifiedSessionRef.current !== activeSession.id
    ) {
      tapOutNotifiedSessionRef.current = activeSession.id;
      const prefs = loadNotifPrefs();
      if (prefs.tapOutAlert) {
        void sendPwaNotification({
          title: 'Si Geprek · Siap Tap Out (+XP)!',
          body: `Perjalanan ${activeSession.origin_code} → ${activeSession.destination_code} siap diklaim. Tap Out sekarang untuk dapat XP & Jagung!`,
          tag: `geprekka-tapout-${activeSession.id}`,
          url: '/',
        });
      }
    }
  }, [activeSession, activeSessionProgress?.ready]);

  const triggerPoke = () => {
    if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
    const nextCount = pokeCount + 1;
    setPokeCount(nextCount);
    setPokeKey((k) => k + 1);
    setMicroReaction('PET_POKE_REACT');
    setReactionQuip(pickPokeQuip(nextCount));
    reactionTimerRef.current = window.setTimeout(() => {
      setMicroReaction(null);
      setReactionQuip(null);
    }, 2400);
  };

  const triggerFeed = () => {
    const res = feedSiGeprek();
    setDb(res.db);
    if (!res.ok) {
      showNotice(res.message);
      return;
    }
    if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
    const nextCount = feedCount + 1;
    setFeedCount(nextCount);
    setPokeKey((k) => k + 1);
    setMicroReaction('PET_FEED_JAGUNG');
    setReactionQuip(pickFeedQuip(nextCount));
    reactionTimerRef.current = window.setTimeout(() => {
      setMicroReaction(null);
      setReactionQuip(null);
    }, 2600);
  };

  const handleStartCheckIn = async (withGps: boolean) => {
    if (!routeContext) return;
    let gpsVerified = false;
    let gpsDistM: number | null = null;

    if (withGps) {
      setCheckingGps(true);
      const geo = await checkOfflineStationGeofence(routeContext.originCode);
      setCheckingGps(false);
      gpsVerified = geo.verified;
      gpsDistM = geo.distanceM;
      if (!geo.verified) {
        showNotice(ECONOMY_COPY.gpsFallback(geo.reason));
        return;
      }
    }

    const res = startPetTripSession({
      originCode: routeContext.originCode,
      destinationCode: routeContext.destinationCode,
      transitHubs: routeContext.transitHubs,
      scheduledDepartureMin: routeContext.scheduledDepartureMin,
      scheduledArrivalMin: routeContext.scheduledArrivalMin,
      distanceKm: routeContext.distanceKm,
      densityLevel: routeContext.densityLevel,
      gpsVerified,
      gpsOriginDistanceM: gpsDistM,
    });
    setDb(res.db);
    showNotice(res.message);
  };

  const handleTapOut = async (bypassForDemo = false) => {
    if (!activeSession) return;
    let gpsDestVerified = false;
    let gpsDestDistM: number | null = null;

    if (activeSession.gps_verified && !bypassForDemo) {
      setCheckingGps(true);
      const geo = await checkOfflineStationGeofence(activeSession.destination_code);
      setCheckingGps(false);
      gpsDestVerified = geo.verified;
      gpsDestDistM = geo.distanceM;
    } else if (activeSession.gps_verified && bypassForDemo) {
      gpsDestVerified = true;
    }

    const res = completeActiveTripSession({
      gpsDestVerified,
      gpsDestDistanceM: gpsDestDistM,
      bypassMonotonicForDemo: bypassForDemo,
    });
    setDb(res.db);
    showNotice(res.message);
    if (res.ok) {
      setCelebratingArrival(true);
      setPokeKey((k) => k + 1);
      window.setTimeout(() => setCelebratingArrival(false), 3800);
    }
  };

  const handleItemAction = (slug: string, slot: 'head' | 'prop' | 'perch') => {
    if (ownedSlugs.has(slug)) {
      const res = equipPetCosmetic(slot, slug);
      setDb(res.db);
      return;
    }
    const res = purchasePetItem(slug);
    setDb(res.db);
    showNotice(res.message);
  };

  const slotSections: { slot: 'head' | 'prop' | 'perch'; label: string }[] = [
    { slot: 'head', label: 'Kepala (Head_Slot)' },
    { slot: 'prop', label: 'Dada (Chest_Prop_Slot)' },
    { slot: 'perch', label: 'Tenggeran (Perch_Slot)' },
  ];

  return (
    <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15181E]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h2 className="text-sm font-bold text-neutral-950 dark:text-white">
              {pet.name}
            </h2>
            <span className="font-mono text-xs font-bold text-[#D92B2B]">
              Lv.{progression.level}
            </span>
            <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">
              ·
            </span>
            <span className="font-mono text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
              Sambal {pet.sambal_level}/10
            </span>
          </div>
          <div className="mt-0.5 truncate text-[11px] text-neutral-500 dark:text-neutral-400">
            {progression.rankTitle} · Streak {pet.weekday_streak}h ·{' '}
            <span className="font-mono font-semibold text-neutral-800 dark:text-neutral-200">
              {pet.jagung_balance} Jagung
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={triggerFeed}
          disabled={pet.jagung_balance <= 0}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-[#D92B2B] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C] disabled:opacity-50"
        >
          <Flame className="h-3.5 w-3.5" />
          <span>Beri Jagung</span>
        </button>
      </div>

      {/* Main Reactive Stage */}
      <div className="p-4 sm:p-5">
        <div className="flex items-start gap-4">
          <SiGeprekSprite
            state={resolved.state}
            headSlot={pet.equipped_head_slug}
            chestPropSlot={pet.equipped_prop_slug}
            perchSlot={pet.equipped_perch_slug}
            renderMode={renderMode}
            microReaction={microReaction}
            pokeKey={pokeKey}
            size={112}
            onPoke={triggerPoke}
          />

          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                {getWibTimeGreeting(resolverInput.nowMinutesWib)}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs font-bold text-neutral-950 dark:text-white">
                <span>{resolved.title}</span>
                {previewState && (
                  <span className="font-normal text-[#D92B2B]">· Pratinjau</span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                {reactionQuip ?? resolved.quip}
              </p>
              {!reactionQuip && (
                <p className="mt-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Tip: {resolved.actionHint}
                </p>
              )}
            </div>

            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                <span>XP Level {progression.level}</span>
                <span className="font-mono tabular-nums">
                  {progression.currentLevelXp}/{progression.nextLevelXp}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                <div
                  className="h-full rounded-full bg-[#D92B2B] transition-all duration-300"
                  style={{ width: `${progression.percent}%` }}
                />
              </div>

              <div className="flex items-center justify-between pt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                <span>
                  Kenyang {pet.hunger_score}%{pet.hunger_score >= 80 ? ' · +10% XP' : ''}
                </span>
                <span className="font-mono tabular-nums">
                  {antiCheat.completedToday}/{antiCheat.dailyCap} trip
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Inline Feedback Notice */}
        {statusNotice && (
          <div
            role="status"
            className="mt-3 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-800 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200"
          >
            {statusNotice}
          </div>
        )}

        {/* Dual-Mode Trip Check-In / Tap-Out Engine */}
        {activeSession && activeSessionProgress ? (
          <div className="mt-3.5 space-y-2.5 rounded-xl border border-neutral-200 bg-neutral-50/80 p-3 dark:border-neutral-800 dark:bg-[#101318]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-950 dark:text-white">
                  <TicketCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="truncate">
                    Trip Aktif: {activeSession.origin_code} → {activeSession.destination_code}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                  {activeSession.gps_verified ? 'Mode GPS (100%)' : 'Check-In Jadwal (60%)'} ·{' '}
                  {activeSessionProgress.ready
                    ? 'Siap Tap Out!'
                    : `Tap Out terbuka ${activeSessionProgress.remainingMin} mnt lagi`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDb(cancelActiveTripSession());
                  showNotice('Sesi perjalanan dibatalkan.');
                }}
                aria-label="Batalkan sesi perjalanan"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-200 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${activeSessionProgress.pct}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={checkingGps || !activeSessionProgress.ready}
                onClick={() => handleTapOut(false)}
                className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-neutral-800 disabled:opacity-45 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <TicketCheck className="h-3.5 w-3.5" />
                <span>
                  {checkingGps
                    ? 'Cek GPS...'
                    : activeSessionProgress.ready
                      ? 'Tap Out & Klaim Hadiah'
                      : `Tunggu ${activeSessionProgress.remainingMin}m (Monotonik)`}
                </span>
              </button>

              {!activeSessionProgress.ready && (
                <button
                  type="button"
                  onClick={() => handleTapOut(true)}
                  className="min-h-[36px] rounded-xl border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-600 hover:border-neutral-400 hover:text-neutral-950 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-300"
                >
                  Simulasi Tiba
                </button>
              )}
            </div>
          </div>
        ) : routeContext && checkInPreview ? (
          <div className="mt-3.5 space-y-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3 dark:border-neutral-800 dark:bg-[#101318]">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                Check-In {routeContext.originCode} → {routeContext.destinationCode}
              </span>
              <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                +{checkInPreview.schedule.totalXp}–{checkInPreview.gps.totalXp} XP
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              <span>{routeContext.distanceKm} km</span>
              {checkInPreview.gps.isPeakHour && <span>· Peak 1.25x</span>}
              {checkInPreview.gps.densityBonusXp > 0 && (
                <span>· Geprek +{checkInPreview.gps.densityBonusXp} XP</span>
              )}
              {checkInPreview.gps.transitHubBonusXp > 0 && (
                <span>· Hub +{checkInPreview.gps.transitHubBonusXp} XP</span>
              )}
            </div>

            {antiCheat.isDailyCapReached ? (
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>Batas hadiah harian {antiCheat.dailyCap}/{antiCheat.dailyCap} trip tercapai hari ini.</span>
              </div>
            ) : antiCheat.isCooldownActive ? (
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>Jeda anti-cheat 20 menit · sisa {antiCheat.cooldownRemainingMin} menit.</span>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={checkingGps}
                  onClick={() => handleStartCheckIn(true)}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-neutral-900 bg-neutral-900 px-2.5 py-1.5 text-[11px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-neutral-800 disabled:opacity-50 dark:border-white dark:bg-white dark:text-neutral-950"
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>{checkingGps ? 'Cek GPS...' : 'GPS 100%'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStartCheckIn(false)}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-neutral-800 whitespace-nowrap transition-colors hover:border-neutral-900 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-200 dark:hover:border-white"
                >
                  <TicketCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>Jadwal 60%</span>
                </button>
              </div>
            )}
          </div>
        ) : null}

        {/* Compact Drawer Toggles */}
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-neutral-100 pt-3 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => setActiveDrawer((d) => (d === 'quests' ? 'none' : 'quests'))}
            className={`inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              activeDrawer === 'quests'
                ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-300'
            }`}
          >
            <Target className="h-3.5 w-3.5 shrink-0" />
            <span>
              Misi{claimableQuestCount > 0 ? ` (${claimableQuestCount})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer((d) => (d === 'passport' ? 'none' : 'passport'))}
            className={`inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              activeDrawer === 'passport'
                ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-300'
            }`}
          >
            <Compass className="h-3.5 w-3.5 shrink-0" />
            <span>Paspor</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer((d) => (d === 'shop' ? 'none' : 'shop'))}
            className={`inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              activeDrawer === 'shop'
                ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-300'
            }`}
          >
            <Shirt className="h-3.5 w-3.5 shrink-0" />
            <span>Toko</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer((d) => (d === 'ledger' ? 'none' : 'ledger'))}
            className={`inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              activeDrawer === 'ledger'
                ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-300'
            }`}
          >
            <History className="h-3.5 w-3.5 shrink-0" />
            <span>Riwayat</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer((d) => (d === 'states' ? 'none' : 'states'))}
            aria-label="Uji tampilan state Si Geprek"
            title="Uji State"
            className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              activeDrawer === 'states' || previewState
                ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-300'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Uji State</span>
          </button>
        </div>

        {/* Drawer: Daily & Weekly Casual Quests */}
        {activeDrawer === 'quests' && (
          <QuestsDrawer
            db={db}
            onDbChange={(nextDb, msg) => {
              setDb(nextDb);
              showNotice(msg);
            }}
          />
        )}

        {/* Drawer: Station Collector Passport & Badges */}
        {activeDrawer === 'passport' && (
          <PassportDrawer
            db={db}
            onOpenShareCard={(card) => setShareCardData(card)}
          />
        )}

        {/* Drawer 1: Cosmetic Shop, Wardrobe & Mastery Unlocks */}
        {activeDrawer === 'shop' && (
          <div className="mt-3 max-h-[340px] space-y-3.5 overflow-y-auto border-t border-neutral-100 pt-3 pr-1 dark:border-neutral-800">
            {/* Render Style Switcher: Illustrated Sprites vs Live 4-Layer Vector Rig */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200/80 bg-neutral-50/70 px-3 py-2 dark:border-neutral-800 dark:bg-[#0D0F12]">
              <span className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                Gaya Tampilan Sprite
              </span>
              <div className="inline-flex items-center gap-0.5 rounded-lg bg-neutral-200/70 p-0.5 dark:bg-[#15181E]">
                <button
                  type="button"
                  onClick={() => setRenderMode('illustrated')}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    renderMode === 'illustrated'
                      ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#232833] dark:text-white'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  Ilustrasi
                </button>
                <button
                  type="button"
                  onClick={() => setRenderMode('vector4layer')}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    renderMode === 'vector4layer'
                      ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#232833] dark:text-white'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  Rig 4-Layer
                </button>
              </div>
            </div>

            {slotSections.map(({ slot, label }) => {
              const items = PET_ITEMS_CATALOG.filter((i) => i.slot === slot);
              const equippedSlug =
                slot === 'head'
                  ? pet.equipped_head_slug
                  : slot === 'prop'
                    ? pet.equipped_prop_slug
                    : pet.equipped_perch_slug;

              return (
                <div key={slot}>
                  <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                    {label}
                  </div>
                  <div className="mt-1.5 space-y-1.5">
                    {items.map((item) => {
                      const isOwned = ownedSlugs.has(item.slug);
                      const isEquipped = equippedSlug === item.slug;
                      const hubProgress = item.mastery_hub_code
                        ? pet.hub_transit_counts[item.mastery_hub_code] ?? 0
                        : 0;
                      const canBuy =
                        !isOwned &&
                        item.unlock_source === 'SHOP_JAGUNG' &&
                        (item.jagung_price ?? 0) <= pet.jagung_balance;

                      return (
                        <div
                          key={item.slug}
                          className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200/80 bg-neutral-50/70 px-3 py-2 dark:border-neutral-800 dark:bg-[#0D0F12]"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                              {item.name}
                            </div>
                            <div className="truncate text-[10px] text-neutral-500 dark:text-neutral-400">
                              {isOwned
                                ? item.description
                                : item.unlock_source === 'SHOP_JAGUNG'
                                  ? `Harga ${item.jagung_price} Jagung`
                                  : item.unlock_source === 'STATION_MASTERY'
                                    ? `Mastery ${item.mastery_hub_code}: ${hubProgress}/${item.mastery_target_count} transit`
                                    : `Terbuka di Level ${item.required_level}`}
                            </div>
                          </div>

                          {isOwned ? (
                            <button
                              type="button"
                              onClick={() => handleItemAction(item.slug, slot)}
                              className={`inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                                isEquipped
                                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                                  : 'border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-900 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-200'
                              }`}
                            >
                              {isEquipped && <Check className="h-3 w-3" />}
                              <span>{isEquipped ? 'Dipakai' : 'Pakai'}</span>
                            </button>
                          ) : item.unlock_source === 'SHOP_JAGUNG' ? (
                            <button
                              type="button"
                              disabled={!canBuy}
                              onClick={() => handleItemAction(item.slug, slot)}
                              className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg bg-[#D92B2B] px-2.5 py-1 font-mono text-[11px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C] disabled:opacity-40"
                            >
                              Beli {item.jagung_price}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-400">
                              <Lock className="h-3 w-3" />
                              <span>Terkunci</span>
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Drawer 2: Idempotent Reward Ledger, Hub Mastery & Guardrails */}
        {activeDrawer === 'ledger' && (
          <div className="mt-3 max-h-[340px] space-y-3 overflow-y-auto border-t border-neutral-100 pt-3 pr-1 dark:border-neutral-800">
            <div>
              <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                Mastery Stasiun Transit KRL
              </div>
              <div className="mt-1.5 grid grid-cols-5 gap-1.5 text-center">
                {(['MRI', 'THB', 'DU', 'KPB', 'JAKK'] as const).map((code) => (
                  <div
                    key={code}
                    className="rounded-lg border border-neutral-200/80 bg-neutral-50 py-1.5 dark:border-neutral-800 dark:bg-[#0D0F12]"
                  >
                    <div className="font-mono text-xs font-bold text-neutral-950 dark:text-white">
                      {pet.hub_transit_counts[code] ?? 0}
                    </div>
                    <div className="font-mono text-[10px] text-neutral-500">{code}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/70 p-2.5 text-[11px] text-neutral-600 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-400">
              <div className="flex items-center gap-1.5 font-semibold text-neutral-800 dark:text-neutral-200">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Guardrail Offline Aktif</span>
              </div>
              <p className="mt-1 leading-relaxed">
                Jam monotonik perangkat aktif · Jeda 20 mnt antar trip · Kuota{' '}
                <span className="font-mono font-semibold">
                  {antiCheat.completedToday}/{antiCheat.dailyCap}
                </span>{' '}
                trip/hari · Streak weekday (Sabtu/Minggu freeze).
              </p>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                Catatan Hadiah Lokal (Ledger)
              </div>
              <div className="mt-1.5 divide-y divide-neutral-100 rounded-xl border border-neutral-200/80 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#0D0F12]">
                {db.pet_reward_ledger.slice(0, 8).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]"
                  >
                    <span className="truncate text-neutral-700 dark:text-neutral-300">
                      {entry.description}
                    </span>
                    <span className="shrink-0 font-mono font-semibold tabular-nums">
                      {entry.xp_delta > 0 && (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          +{entry.xp_delta}XP
                        </span>
                      )}
                      {entry.xp_delta > 0 && entry.jagung_delta !== 0 ? ' ' : ''}
                      {entry.jagung_delta !== 0 && (
                        <span
                          className={
                            entry.jagung_delta > 0
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-neutral-500'
                          }
                        >
                          {entry.jagung_delta > 0 ? `+${entry.jagung_delta}` : entry.jagung_delta}J
                        </span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Drawer 3: Deterministic Priority State Tester */}
        {activeDrawer === 'states' && (
          <div className="mt-3 space-y-3 border-t border-neutral-100 pt-3 dark:border-neutral-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                Mode Resolver
              </span>
              <button
                type="button"
                onClick={() => setPreviewState(null)}
                className={`min-h-[28px] rounded-lg px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                  previewState === null
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300'
                }`}
              >
                Otomatis (Jadwal)
              </button>
            </div>

            {STATE_PREVIEW_GROUPS.map((group) => (
              <div key={group.label}>
                <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  {group.label}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {group.items.map((item) => {
                    const active = previewState === item.state;
                    return (
                      <button
                        key={item.state}
                        type="button"
                        onClick={() => setPreviewState(item.state)}
                        title={ALL_PET_STATES_META[item.state].title}
                        className={`min-h-[30px] rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                          active
                            ? 'border-[#D92B2B] bg-[#D92B2B] text-white'
                            : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-300'
                        }`}
                      >
                        {item.short}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Shareable PNG Badge & Passport Card Modal */}
      <BadgeShareModal
        data={shareCardData}
        onClose={() => setShareCardData(null)}
      />
    </section>
  );
}
