import { ECONOMY_COPY } from '../data/geprekkaMicrocopy';
import { STATIONS } from '../data/krlData';
import { KRL_STATION_COORDS, haversineMeters } from '../data/krlStationCoords';
import { GeprekLevel, LineId } from '../types/krl';
import {
  ALL_LINE_IDS,
  COMMUTER_BADGES,
  CommuterBadgeDef,
  DAILY_QUEST_POOL,
  QuestMetric,
  QuestTemplate,
  WEEKLY_QUEST_POOL,
  getIsoWeekKey,
  pickQuestsForPeriod,
} from './gamificationCatalog';
import { ChestPropSlug, HeadCosmeticSlug } from './petStateResolver';

export type PerchCosmeticSlug =
  | 'peron_kuning'
  | 'bangku_stasiun'
  | 'eskalator_mri'
  | 'dipo_krl';

export type PetItemSlot = 'head' | 'prop' | 'perch';
export type PetUnlockSource = 'STARTER' | 'SHOP_JAGUNG' | 'STATION_MASTERY' | 'LEVEL_MILESTONE';
export type PetSessionStatus = 'ACTIVE' | 'COMPLETED' | 'EXPIRED';
export type PetRewardSourceType =
  | 'TRIP_COMPLETE'
  | 'FEED_JAGUNG'
  | 'SHOP_PURCHASE'
  | 'MASTERY_UNLOCK'
  | 'DAILY_BONUS'
  | 'QUEST_CLAIM'
  | 'BADGE_BONUS';

export interface VisitedStationStamp {
  station_code: string;
  visit_count: number;
  first_visited_at: string; // ISO string
  last_visited_at: string; // ISO string
}

export interface PetActivityEvent {
  date_str: string; // YYYY-MM-DD (Asia/Jakarta)
  week_key: string; // YYYY-W##
  metric: QuestMetric;
  ref_code?: string; // e.g., station code for unique_stamps
}

export interface ActiveQuestItem {
  claimKey: string;
  template: QuestTemplate;
  progress: number;
  target: number;
  isComplete: boolean;
  isClaimed: boolean;
}

export interface BadgeProgressItem {
  badge: CommuterBadgeDef;
  progress: number;
  target: number;
  isUnlocked: boolean;
  unlockedAt: string | null;
}

export interface PassportLineSummary {
  lineId: LineId;
  visited: number;
  total: number;
  percent: number;
}

/** Table 1: user_pet */
export interface UserPetRecord {
  name: string;
  level: number;
  total_xp: number;
  sambal_level: number; // 1..10
  hunger_score: number; // 0..100
  jagung_balance: number;
  weekday_streak: number; // Mon-Fri streak (Sat/Sun freeze)
  last_commute_date: string | null; // YYYY-MM-DD (Asia/Jakarta)
  last_fed_at_ms: number;
  equipped_head_slug: HeadCosmeticSlug;
  equipped_prop_slug: ChestPropSlug;
  equipped_perch_slug: PerchCosmeticSlug;
  hub_transit_counts: Record<string, number>; // e.g. { MRI: 4, THB: 2 }
  geprek_survivor_count: number; // count of Lv 4-5 trips survived
}

/** Table 2: pet_trip_sessions */
export interface PetTripSession {
  id: string;
  origin_code: string;
  destination_code: string;
  transit_hubs: string[];
  scheduled_departure_min: number; // WIB minutes from midnight
  scheduled_arrival_min: number; // WIB minutes from midnight
  scheduled_duration_min: number;
  distance_km: number;
  density_level: GeprekLevel;
  gps_verified: boolean;
  gps_origin_distance_m: number | null;
  gps_dest_distance_m: number | null;
  /** Monotonic uptime anchor (performance.now()) paired with boot token to prevent wall-clock skipping */
  monotonic_start_ms: number;
  boot_session_id: string;
  started_at_ms: number;
  completed_at_ms: number | null;
  status: PetSessionStatus;
  xp_awarded: number;
  jagung_awarded: number;
}

/** Table 3: pet_reward_ledger (Append-only, unique constraint on source_type + source_ref_id) */
export interface PetRewardLedgerEntry {
  id: string;
  source_type: PetRewardSourceType;
  source_ref_id: string;
  xp_delta: number;
  jagung_delta: number;
  description: string;
  created_at: string; // ISO string
}

/** Table 4: pet_items (Catalog) */
export interface PetCatalogItem {
  slug: string;
  slot: PetItemSlot;
  name: string;
  description: string;
  unlock_source: PetUnlockSource;
  jagung_price?: number;
  mastery_hub_code?: string;
  mastery_target_count?: number;
  required_level?: number;
}

/** Table 5: user_pet_items */
export interface UserPetItem {
  item_slug: string;
  unlocked_at: string;
  unlock_source: PetUnlockSource;
}

export interface PetLocalDatabase {
  schema_version: 2;
  user_pet: UserPetRecord;
  pet_trip_sessions: PetTripSession[];
  pet_reward_ledger: PetRewardLedgerEntry[];
  user_pet_items: UserPetItem[];
  visited_stations?: Record<string, VisitedStationStamp>;
  unlocked_badges?: Record<string, string>;
  quest_claims?: Record<string, string>;
  activity_events?: PetActivityEvent[];
  followed_arrivals_count?: number;
  crowd_reports_count?: number;
  total_feed_count?: number;
}

export interface RewardPreviewBreakdown {
  mode: 'GPS_100' | 'CHECKIN_60';
  modeMultiplier: number;
  baseXp: number;
  distanceXp: number;
  densityBonusXp: number;
  transitHubBonusXp: number;
  isPeakHour: boolean;
  peakMultiplier: number;
  isHappyPet: boolean;
  happyBonusMultiplier: number;
  totalXp: number;
  totalJagung: number;
}

export interface AntiCheatStatus {
  completedToday: number;
  dailyCap: number;
  isDailyCapReached: boolean;
  cooldownRemainingMin: number;
  isCooldownActive: boolean;
}

// ============================================================
// CONSTANTS & GUARDRAILS
// ============================================================
const DB_STORAGE_KEY = 'geprekka_vpet_db_v2';
const LEGACY_PET_KEY = 'geprekka_si_geprek_state_v1';
const DB_CHANGE_EVENT = 'geprekka:vpet-db-changed';

export const GPS_STATION_RADIUS_M = 150;
export const GPS_MIN_ROUTE_KM = 1.2;
export const TRIP_COOLDOWN_MINUTES = 20;
export const DAILY_REWARDED_TRIP_CAP = 4;
export const KRL_TRANSFER_HUB_CODES = new Set(['MRI', 'THB', 'DU', 'KPB', 'JAKK']);

// Unique per page-load boot token so monotonic performance.now() timestamps stay consistent across same-tab session
const CURRENT_BOOT_ID = `boot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const PET_ITEMS_CATALOG: PetCatalogItem[] = [
  // Head_Slot
  {
    slug: 'none',
    slot: 'head',
    name: 'Jengger Polos',
    description: 'Tampilan klasik Si Geprek siap berjuang.',
    unlock_source: 'STARTER',
  },
  {
    slug: 'topi_proyek',
    slot: 'head',
    name: 'Topi Proyek',
    description: 'Helm kuning tangguh untuk anker pejuang lapangan.',
    unlock_source: 'SHOP_JAGUNG',
    jagung_price: 45,
  },
  {
    slug: 'helm_ojol',
    slot: 'head',
    name: 'Helm Ojol',
    description: 'Siap sambung ojek dari pintu stasiun langsung tancap gas.',
    unlock_source: 'SHOP_JAGUNG',
    jagung_price: 65,
  },
  {
    slug: 'hoodie',
    slot: 'head',
    name: 'Hoodie KRL',
    description: 'Pelindung dari AC gerbong paling dingin di pagi buta.',
    unlock_source: 'LEVEL_MILESTONE',
    required_level: 3,
  },
  {
    slug: 'headband_manggarai',
    slot: 'head',
    name: 'Ikat Kepala Pejuang Manggarai',
    description: 'Trofi kehormatan setelah 10x transit di Stasiun Manggarai.',
    unlock_source: 'STATION_MASTERY',
    mastery_hub_code: 'MRI',
    mastery_target_count: 10,
  },

  // Chest_Prop_Slot
  {
    slug: 'lanyard_kmt',
    slot: 'prop',
    name: 'Lanyard Kantor',
    description: 'ID card kantor wajib anker SCBD & Sudirman.',
    unlock_source: 'STARTER',
  },
  {
    slug: 'es_teh',
    slot: 'prop',
    name: 'Es Teh Plastik',
    description: 'Teman setia saat gerbong sepi & siang terik Jabodetabek.',
    unlock_source: 'SHOP_JAGUNG',
    jagung_price: 20,
  },
  {
    slug: 'tas_depan',
    slot: 'prop',
    name: 'Tas Taruh Depan',
    description: 'Etika wajib KRL: peluk ransel di depan dada.',
    unlock_source: 'SHOP_JAGUNG',
    jagung_price: 25,
  },
  {
    slug: 'gorengan',
    slot: 'prop',
    name: 'Kantong Gorengan',
    description: 'Cemilan hangat pengusir bosan saat headway panjang.',
    unlock_source: 'SHOP_JAGUNG',
    jagung_price: 30,
  },
  {
    slug: 'kmt_card',
    slot: 'prop',
    name: 'Kartu KMT Kilat',
    description: 'Hadiah setelah menyelesaikan 3 perjalanan tercatat.',
    unlock_source: 'LEVEL_MILESTONE',
    required_level: 2,
  },

  // Perch_Slot
  {
    slug: 'peron_kuning',
    slot: 'perch',
    name: 'Garis Kuning Peron',
    description: 'Berdiri tertib di belakang garis kuning pengaman.',
    unlock_source: 'STARTER',
  },
  {
    slug: 'bangku_stasiun',
    slot: 'perch',
    name: 'Bangku Peron Klasik',
    description: 'Tempat istirahat santai menunggu rangkaian berikutnya.',
    unlock_source: 'SHOP_JAGUNG',
    jagung_price: 35,
  },
  {
    slug: 'eskalator_mri',
    slot: 'perch',
    name: 'Eskalator Manggarai',
    description: 'Terbuka setelah 5x transit melalui Stasiun Manggarai.',
    unlock_source: 'STATION_MASTERY',
    mastery_hub_code: 'MRI',
    mastery_target_count: 5,
  },
  {
    slug: 'dipo_krl',
    slot: 'perch',
    name: 'Dipo KRL Eksklusif',
    description: 'Markas istirahat Si Geprek saat mencapai Level 5.',
    unlock_source: 'LEVEL_MILESTONE',
    required_level: 5,
  },
];

// ============================================================
// PROGRESSION CURVE & DATE UTILITIES
// ============================================================

/** Exact progression formula: XP_required(L) = round(100 * L^1.45) */
export function xpRequiredForLevel(level: number): number {
  return Math.round(100 * Math.pow(Math.max(1, level), 1.45));
}

export function computeProgression(totalXp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  percent: number;
  rankTitle: string;
} {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (remaining >= xpRequiredForLevel(level)) {
    remaining -= xpRequiredForLevel(level);
    level += 1;
    if (level >= 99) break;
  }
  const nextLevelXp = xpRequiredForLevel(level);
  const rankTitle =
    level >= 20
      ? 'Ayam Geprek Legendaris'
      : level >= 10
        ? 'Pejuang Transit Manggarai'
        : level >= 5
          ? 'Penumpang Setia'
          : 'Anak Ayam Magang';

  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp,
    percent: Math.min(100, Math.round((remaining / Math.max(1, nextLevelXp)) * 100)),
    rankTitle,
  };
}

/** Current YYYY-MM-DD & day-of-week (0=Sun..6=Sat) in Asia/Jakarta */
export function getJakartaDateInfo(date = new Date()): {
  dateStr: string;
  dayOfWeek: number; // 0=Sun, 1=Mon .. 6=Sat
  minutesWib: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(date);

    const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const month = parts.find((p) => p.type === 'month')?.value ?? '01';
    const day = parts.find((p) => p.type === 'day')?.value ?? '01';
    const wdStr = (parts.find((p) => p.type === 'weekday')?.value ?? 'Mon').slice(0, 3);
    const wdMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const h = (Number(parts.find((p) => p.type === 'hour')?.value ?? '0') || 0) % 24;
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0') || 0;

    return {
      dateStr: `${year}-${month}-${day}`,
      dayOfWeek: wdMap[wdStr] ?? 1,
      minutesWib: h * 60 + m,
    };
  } catch {
    const utcMs = date.getTime() + 7 * 3600_000;
    const d = new Date(utcMs);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return {
      dateStr: `${yyyy}-${mm}-${dd}`,
      dayOfWeek: d.getUTCDay(),
      minutesWib: d.getUTCHours() * 60 + d.getUTCMinutes(),
    };
  }
}

/**
 * Count weekday business days missed between two YYYY-MM-DD dates.
 * Sat & Sun are frozen and never count as missed days!
 */
function countWeekdaysBetween(prevDateStr: string, currDateStr: string): number {
  const prev = new Date(`${prevDateStr}T00:00:00Z`);
  const curr = new Date(`${currDateStr}T00:00:00Z`);
  if (Number.isNaN(prev.getTime()) || Number.isNaN(curr.getTime()) || curr <= prev) {
    return 0;
  }
  let weekdays = 0;
  const cursor = new Date(prev.getTime() + 86_400_000);
  while (cursor <= curr && weekdays < 30) {
    const dow = cursor.getUTCDay();
    if (dow >= 1 && dow <= 5) {
      weekdays += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return weekdays;
}

/** Exact peak window check per spec: 06:30-09:00 & 16:30-19:30 WIB */
export function isEconomyPeakWindow(minutesWib: number): boolean {
  const m = ((minutesWib % 1440) + 1440) % 1440;
  return (m >= 6 * 60 + 30 && m <= 9 * 60) || (m >= 16 * 60 + 30 && m <= 19 * 60 + 30);
}

/** Calculate exact XP & Jagung reward breakdown per spec */
export function calculateTripReward(params: {
  distanceKm: number;
  densityLevel: GeprekLevel;
  transitHubs: string[];
  departureMinutesWib: number;
  gpsVerified: boolean;
  hungerScore: number;
}): RewardPreviewBreakdown {
  const qualifiesForGpsFull = params.gpsVerified && params.distanceKm >= GPS_MIN_ROUTE_KM;
  const mode = qualifiesForGpsFull ? 'GPS_100' : 'CHECKIN_60';
  const modeMultiplier = qualifiesForGpsFull ? 1.0 : 0.6;

  const baseXp = 20;
  const distanceXp = Math.round(Math.max(1, params.distanceKm) * 2);
  const densityBonusXp =
    params.densityLevel === 5 ? 20 : params.densityLevel === 4 ? 10 : 0;

  const validHubs = params.transitHubs.filter((h) =>
    KRL_TRANSFER_HUB_CODES.has(h.toUpperCase())
  );
  const transitHubBonusXp = validHubs.length * 10;

  const isPeak = isEconomyPeakWindow(params.departureMinutesWib);
  const peakMultiplier = isPeak ? 1.25 : 1.0;

  const isHappyPet = params.hungerScore >= 80;
  const happyBonusMultiplier = isHappyPet ? 1.1 : 1.0;

  const rawXp = (baseXp + distanceXp + densityBonusXp + transitHubBonusXp) * modeMultiplier;
  const totalXp = Math.max(5, Math.round(rawXp * peakMultiplier * happyBonusMultiplier));
  const totalJagung = Math.max(3, Math.round(10 * modeMultiplier));

  return {
    mode,
    modeMultiplier,
    baseXp,
    distanceXp,
    densityBonusXp,
    transitHubBonusXp,
    isPeakHour: isPeak,
    peakMultiplier,
    isHappyPet,
    happyBonusMultiplier,
    totalXp,
    totalJagung,
  };
}

// ============================================================
// LOCAL STORAGE REPOSITORY + IDEMPOTENT LEDGER
// ============================================================

function createInitialDb(): PetLocalDatabase {
  const nowIso = new Date().toISOString();
  let migratedHead: HeadCosmeticSlug = 'none';
  let migratedProp: ChestPropSlug = 'lanyard_kmt';
  let migratedXp = 40;
  let migratedHunger = 78;
  let migratedJagung = 30;

  // Preserve any progress from v1 dock state seamlessly
  try {
    const rawOld = localStorage.getItem(LEGACY_PET_KEY);
    if (rawOld) {
      const old = JSON.parse(rawOld) as {
        equippedHead?: HeadCosmeticSlug;
        equippedProp?: ChestPropSlug;
        totalXp?: number;
        hunger?: number;
        jagung?: number;
      };
      if (old.equippedHead) migratedHead = old.equippedHead;
      if (old.equippedProp) migratedProp = old.equippedProp;
      if (typeof old.totalXp === 'number') migratedXp = old.totalXp;
      if (typeof old.hunger === 'number') migratedHunger = old.hunger;
      if (typeof old.jagung === 'number') migratedJagung = Math.max(20, old.jagung);
    }
  } catch {
    // Ignore migration errors
  }

  const starterSlugs = new Set(
    PET_ITEMS_CATALOG.filter((i) => i.unlock_source === 'STARTER').map((i) => i.slug)
  );
  // Ensure any migrated equipped item stays valid
  if (!starterSlugs.has(migratedHead)) migratedHead = 'none';
  if (!starterSlugs.has(migratedProp)) migratedProp = 'lanyard_kmt';

  const prog = computeProgression(migratedXp);

  return {
    schema_version: 2,
    user_pet: {
      name: 'Si Geprek',
      level: prog.level,
      total_xp: migratedXp,
      sambal_level: 1,
      hunger_score: migratedHunger,
      jagung_balance: migratedJagung,
      weekday_streak: 1,
      last_commute_date: null,
      last_fed_at_ms: Date.now(),
      equipped_head_slug: migratedHead,
      equipped_prop_slug: migratedProp,
      equipped_perch_slug: 'peron_kuning',
      hub_transit_counts: { MRI: 2, THB: 1 },
      geprek_survivor_count: 0,
    },
    pet_trip_sessions: [],
    pet_reward_ledger: [
      {
        id: 'led-starter',
        source_type: 'DAILY_BONUS',
        source_ref_id: 'starter_pack',
        xp_delta: migratedXp,
        jagung_delta: migratedJagung,
        description: 'Bekal awal anker baru Geprekka',
        created_at: nowIso,
      },
    ],
    user_pet_items: Array.from(starterSlugs).map((slug) => ({
      item_slug: slug,
      unlocked_at: nowIso,
      unlock_source: 'STARTER' as const,
    })),
    visited_stations: {
      MRI: {
        station_code: 'MRI',
        visit_count: 2,
        first_visited_at: nowIso,
        last_visited_at: nowIso,
      },
      THB: {
        station_code: 'THB',
        visit_count: 1,
        first_visited_at: nowIso,
        last_visited_at: nowIso,
      },
    },
    unlocked_badges: {},
    quest_claims: {},
    activity_events: [],
    followed_arrivals_count: 0,
    crowd_reports_count: 0,
    total_feed_count: 0,
  };
}

const VALID_STATION_CODE_SET = new Set(STATIONS.map((s) => s.code.toUpperCase()));

function stampStationInMap(
  map: Record<string, VisitedStationStamp>,
  rawCode: string,
  iso: string
): boolean {
  const code = rawCode.replace(/^KCI-/i, '').trim().toUpperCase();
  if (!code || !VALID_STATION_CODE_SET.has(code)) return false;
  const existing = map[code];
  if (existing) {
    map[code] = {
      ...existing,
      visit_count: existing.visit_count + 1,
      last_visited_at: iso,
    };
    return false;
  }
  map[code] = {
    station_code: code,
    visit_count: 1,
    first_visited_at: iso,
    last_visited_at: iso,
  };
  return true;
}

/** Non-destructive backfill ensuring v2 users keep credit for prior trips, hubs, and feeds */
function ensureGamificationFields(db: PetLocalDatabase): PetLocalDatabase {
  const alreadyInitialized =
    db.visited_stations !== undefined &&
    db.unlocked_badges !== undefined &&
    db.quest_claims !== undefined &&
    db.activity_events !== undefined;

  if (alreadyInitialized) return db;

  const nowIso = new Date().toISOString();
  const visited: Record<string, VisitedStationStamp> = { ...(db.visited_stations ?? {}) };

  if (Object.keys(visited).length === 0) {
    for (const [hubCode, count] of Object.entries(db.user_pet.hub_transit_counts ?? {})) {
      const code = hubCode.toUpperCase();
      if (count > 0 && VALID_STATION_CODE_SET.has(code)) {
        visited[code] = {
          station_code: code,
          visit_count: count,
          first_visited_at: nowIso,
          last_visited_at: nowIso,
        };
      }
    }
    for (const s of db.pet_trip_sessions) {
      if (s.status !== 'COMPLETED') continue;
      const iso = s.completed_at_ms ? new Date(s.completed_at_ms).toISOString() : nowIso;
      stampStationInMap(visited, s.origin_code, iso);
      stampStationInMap(visited, s.destination_code, iso);
      for (const h of s.transit_hubs) {
        stampStationInMap(visited, h, iso);
      }
    }
  }

  const inferredFeeds = db.pet_reward_ledger.filter((l) => l.source_type === 'FEED_JAGUNG').length;

  let nextDb: PetLocalDatabase = {
    ...db,
    visited_stations: visited,
    unlocked_badges: db.unlocked_badges ?? {},
    quest_claims: db.quest_claims ?? {},
    activity_events: db.activity_events ?? [],
    followed_arrivals_count: db.followed_arrivals_count ?? 0,
    crowd_reports_count: db.crowd_reports_count ?? 0,
    total_feed_count: db.total_feed_count ?? inferredFeeds,
  };

  nextDb = evaluateBadgeUnlocks(nextDb).db;
  return nextDb;
}

function applyPassiveHungerDecay(db: PetLocalDatabase): PetLocalDatabase {
  const elapsedHours = Math.max(0, (Date.now() - (db.user_pet.last_fed_at_ms || Date.now())) / 3_600_000);
  if (elapsedHours < 1) return db;
  const decay = Math.floor(elapsedHours * 2.5);
  if (decay <= 0) return db;
  return {
    ...db,
    user_pet: {
      ...db.user_pet,
      hunger_score: Math.max(15, db.user_pet.hunger_score - decay),
      last_fed_at_ms: Date.now(),
    },
  };
}

export function loadPetDb(): PetLocalDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PetLocalDatabase;
      if (parsed && parsed.schema_version === 2 && parsed.user_pet) {
        const decayed = applyPassiveHungerDecay(parsed);
        const migrated = ensureGamificationFields(decayed);
        if (migrated !== parsed && parsed.visited_stations === undefined) {
          savePetDb(migrated);
        }
        return migrated;
      }
    }
  } catch {
    // Fallback to initial db
  }
  const initial = ensureGamificationFields(createInitialDb());
  savePetDb(initial);
  return initial;
}

export function savePetDb(db: PetLocalDatabase): void {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
    // Also mirror equipped head/prop for lightweight listeners
    localStorage.setItem(
      LEGACY_PET_KEY,
      JSON.stringify({
        equippedHead: db.user_pet.equipped_head_slug,
        equippedProp: db.user_pet.equipped_prop_slug,
        totalXp: db.user_pet.total_xp,
        hunger: db.user_pet.hunger_score,
        jagung: db.user_pet.jagung_balance,
      })
    );
    window.dispatchEvent(new CustomEvent(DB_CHANGE_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribePetDb(callback: () => void): () => void {
  const onCustom = () => callback();
  const onStorage = (e: StorageEvent) => {
    if (e.key === DB_STORAGE_KEY) callback();
  };
  window.addEventListener(DB_CHANGE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(DB_CHANGE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

/** Check unique constraint (source_type, source_ref_id) before appending ledger entry */
function appendLedgerIdempotent(
  db: PetLocalDatabase,
  entry: Omit<PetRewardLedgerEntry, 'id' | 'created_at'>
): { ok: boolean; db: PetLocalDatabase } {
  const duplicate = db.pet_reward_ledger.some(
    (l) => l.source_type === entry.source_type && l.source_ref_id === entry.source_ref_id
  );
  if (duplicate) {
    return { ok: false, db };
  }

  const nextTotalXp = Math.max(0, db.user_pet.total_xp + entry.xp_delta);
  const nextJagung = Math.max(0, db.user_pet.jagung_balance + entry.jagung_delta);
  const prog = computeProgression(nextTotalXp);

  const nextLedger: PetRewardLedgerEntry = {
    ...entry,
    id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    created_at: new Date().toISOString(),
  };

  let nextDb: PetLocalDatabase = {
    ...db,
    user_pet: {
      ...db.user_pet,
      total_xp: nextTotalXp,
      level: prog.level,
      jagung_balance: nextJagung,
    },
    pet_reward_ledger: [nextLedger, ...db.pet_reward_ledger].slice(0, 60),
  };

  nextDb = evaluateMilestoneAndMasteryUnlocks(nextDb);
  return { ok: true, db: nextDb };
}

/** Automatically unlock any LEVEL_MILESTONE or STATION_MASTERY cosmetics earned */
function evaluateMilestoneAndMasteryUnlocks(db: PetLocalDatabase): PetLocalDatabase {
  const owned = new Set(db.user_pet_items.map((u) => u.item_slug));
  const newlyUnlocked: UserPetItem[] = [];
  const nowIso = new Date().toISOString();

  for (const item of PET_ITEMS_CATALOG) {
    if (owned.has(item.slug)) continue;
    if (
      item.unlock_source === 'LEVEL_MILESTONE' &&
      item.required_level !== undefined &&
      db.user_pet.level >= item.required_level
    ) {
      newlyUnlocked.push({
        item_slug: item.slug,
        unlocked_at: nowIso,
        unlock_source: 'LEVEL_MILESTONE',
      });
    } else if (
      item.unlock_source === 'STATION_MASTERY' &&
      item.mastery_hub_code &&
      item.mastery_target_count !== undefined &&
      (db.user_pet.hub_transit_counts[item.mastery_hub_code] ?? 0) >= item.mastery_target_count
    ) {
      newlyUnlocked.push({
        item_slug: item.slug,
        unlocked_at: nowIso,
        unlock_source: 'STATION_MASTERY',
      });
    }
  }

  if (newlyUnlocked.length === 0) return db;
  return {
    ...db,
    user_pet_items: [...db.user_pet_items, ...newlyUnlocked],
  };
}

// ============================================================
// ANTI-CHEAT STATUS & MONOTONIC CLOCK HELPERS
// ============================================================

export function getAntiCheatStatus(db: PetLocalDatabase): AntiCheatStatus {
  const todayStr = getJakartaDateInfo().dateStr;
  const completedTodayList = db.pet_trip_sessions.filter((s) => {
    if (s.status !== 'COMPLETED' || !s.completed_at_ms) return false;
    return getJakartaDateInfo(new Date(s.completed_at_ms)).dateStr === todayStr;
  });

  const lastCompleted = db.pet_trip_sessions
    .filter((s) => s.status === 'COMPLETED' && s.completed_at_ms)
    .sort((a, b) => (b.completed_at_ms ?? 0) - (a.completed_at_ms ?? 0))[0];

  let cooldownRemainingMin = 0;
  if (lastCompleted?.completed_at_ms) {
    const elapsedMin = (Date.now() - lastCompleted.completed_at_ms) / 60_000;
    if (elapsedMin >= 0 && elapsedMin < TRIP_COOLDOWN_MINUTES) {
      cooldownRemainingMin = Math.ceil(TRIP_COOLDOWN_MINUTES - elapsedMin);
    }
  }

  return {
    completedToday: completedTodayList.length,
    dailyCap: DAILY_REWARDED_TRIP_CAP,
    isDailyCapReached: completedTodayList.length >= DAILY_REWARDED_TRIP_CAP,
    cooldownRemainingMin,
    isCooldownActive: cooldownRemainingMin > 0,
  };
}

/**
 * Elapsed real minutes since trip session started, preferring monotonic performance.now()
 * when inside the same tab boot session to defeat device wall-clock skipping!
 */
export function getSessionElapsedMonotonicMin(session: PetTripSession): number {
  if (session.boot_session_id === CURRENT_BOOT_ID) {
    const deltaMs = performance.now() - session.monotonic_start_ms;
    return Math.max(0, deltaMs / 60_000);
  }
  // Across full browser reloads, fall back conservatively to wall delta clamped >= 0
  const wallDelta = Date.now() - session.started_at_ms;
  return Math.max(0, wallDelta / 60_000);
}

/** Required wait before Tap-Out unlocks: max(1 min, scheduled_duration - 3 mins) */
export function getRequiredTapOutMin(session: PetTripSession): number {
  return Math.max(1, session.scheduled_duration_min - 3);
}

// ============================================================
// OFFLINE GPS GEOFENCING HELPER
// ============================================================

export function checkOfflineStationGeofence(
  stationCode: string
): Promise<{
  verified: boolean;
  distanceM: number | null;
  reason?: string;
}> {
  const coords = KRL_STATION_COORDS[stationCode.toUpperCase()];
  if (!coords) {
    return Promise.resolve({
      verified: false,
      distanceM: null,
      reason: 'Koordinat stasiun belum tersedia di peta offline.',
    });
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve({
      verified: false,
      distanceM: null,
      reason: 'GPS perangkat tidak tersedia — gunakan Check-In Jadwal (60%).',
    });
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const dist = Math.round(
          haversineMeters(
            { lat: pos.coords.latitude, lng: pos.coords.longitude },
            coords
          )
        );
        if (dist <= GPS_STATION_RADIUS_M) {
          resolve({ verified: true, distanceM: dist });
        } else {
          resolve({
            verified: false,
            distanceM: dist,
            reason: `Jarak ke stasiun ±${dist.toLocaleString('id-ID')}m (batas geofence ${GPS_STATION_RADIUS_M}m).`,
          });
        }
      },
      () => {
        resolve({
          verified: false,
          distanceM: null,
          reason: 'Izin lokasi ditolak / sinyal GPS tertutup beton stasiun.',
        });
      },
      { enableHighAccuracy: true, timeout: 5500, maximumAge: 15_000 }
    );
  });
}

// ============================================================
// REPOSITORY MUTATIONS (FEED, EQUIP, BUY, START/COMPLETE TRIP)
// ============================================================

export function feedSiGeprek(): {
  ok: boolean;
  db: PetLocalDatabase;
  message: string;
} {
  const db = loadPetDb();
  if (db.user_pet.jagung_balance <= 0) {
    return {
      ok: false,
      db,
      message: ECONOMY_COPY.feedEmpty,
    };
  }
  const refId = `feed-${Date.now()}`;
  const res = appendLedgerIdempotent(db, {
    source_type: 'FEED_JAGUNG',
    source_ref_id: refId,
    xp_delta: 10,
    jagung_delta: -1,
    description: 'Beri makan jagung pedas (+10 XP, +15% kenyang)',
  });
  if (!res.ok) return { ok: false, db, message: 'Gagal memberi makan.' };

  const { dateStr } = getJakartaDateInfo();
  const weekKey = getIsoWeekKey(dateStr);
  let updated: PetLocalDatabase = {
    ...res.db,
    user_pet: {
      ...res.db.user_pet,
      hunger_score: Math.min(100, res.db.user_pet.hunger_score + 15),
      last_fed_at_ms: Date.now(),
    },
    total_feed_count: (res.db.total_feed_count ?? 0) + 1,
    activity_events: [
      ...(res.db.activity_events ?? []),
      { date_str: dateStr, week_key: weekKey, metric: 'feeds' as const },
    ].slice(-150),
  };

  const badgeRes = evaluateBadgeUnlocks(updated);
  updated = badgeRes.db;
  savePetDb(updated);

  const badgeNote =
    badgeRes.newlyUnlocked.length > 0
      ? ` · Lencana terbuka: ${badgeRes.newlyUnlocked.map((b) => b.name).join(', ')}!`
      : '';
  return { ok: true, db: updated, message: `${ECONOMY_COPY.feedSuccess}${badgeNote}` };
}

export function equipPetCosmetic(
  slot: PetItemSlot,
  slug: string
): { ok: boolean; db: PetLocalDatabase; message?: string } {
  const db = loadPetDb();
  const isOwned = db.user_pet_items.some((u) => u.item_slug === slug);
  if (!isOwned) {
    return { ok: false, db, message: 'Item belum terbuka.' };
  }
  const nextPet = { ...db.user_pet };
  if (slot === 'head') nextPet.equipped_head_slug = slug as HeadCosmeticSlug;
  if (slot === 'prop') nextPet.equipped_prop_slug = slug as ChestPropSlug;
  if (slot === 'perch') nextPet.equipped_perch_slug = slug as PerchCosmeticSlug;

  const updated: PetLocalDatabase = { ...db, user_pet: nextPet };
  savePetDb(updated);
  return { ok: true, db: updated };
}

export function purchasePetItem(itemSlug: string): {
  ok: boolean;
  db: PetLocalDatabase;
  message: string;
} {
  const db = loadPetDb();
  const item = PET_ITEMS_CATALOG.find((i) => i.slug === itemSlug);
  if (!item) return { ok: false, db, message: 'Item tidak ditemukan.' };
  if (db.user_pet_items.some((u) => u.item_slug === itemSlug)) {
    return { ok: false, db, message: 'Item sudah dimiliki.' };
  }
  if (item.unlock_source !== 'SHOP_JAGUNG' || !item.jagung_price) {
    return { ok: false, db, message: ECONOMY_COPY.shopLockedNonPurchase };
  }
  if (db.user_pet.jagung_balance < item.jagung_price) {
    return {
      ok: false,
      db,
      message: ECONOMY_COPY.shopNotEnoughJagung(item.jagung_price),
    };
  }

  const res = appendLedgerIdempotent(db, {
    source_type: 'SHOP_PURCHASE',
    source_ref_id: `buy-${itemSlug}`,
    xp_delta: 0,
    jagung_delta: -item.jagung_price,
    description: `Beli kosmetik ${item.name}`,
  });
  if (!res.ok) return { ok: false, db, message: 'Transaksi sudah tercatat.' };

  const updated: PetLocalDatabase = {
    ...res.db,
    user_pet_items: [
      ...res.db.user_pet_items,
      {
        item_slug: itemSlug,
        unlocked_at: new Date().toISOString(),
        unlock_source: 'SHOP_JAGUNG',
      },
    ],
  };

  // Auto-equip newly bought cosmetic
  if (item.slot === 'head') updated.user_pet.equipped_head_slug = itemSlug as HeadCosmeticSlug;
  if (item.slot === 'prop') updated.user_pet.equipped_prop_slug = itemSlug as ChestPropSlug;
  if (item.slot === 'perch') updated.user_pet.equipped_perch_slug = itemSlug as PerchCosmeticSlug;

  savePetDb(updated);
  return { ok: true, db: updated, message: ECONOMY_COPY.shopBought(item.name) };
}

export function startPetTripSession(params: {
  originCode: string;
  destinationCode: string;
  transitHubs: string[];
  scheduledDepartureMin: number;
  scheduledArrivalMin: number;
  distanceKm: number;
  densityLevel: GeprekLevel;
  gpsVerified: boolean;
  gpsOriginDistanceM: number | null;
}): { ok: boolean; db: PetLocalDatabase; session?: PetTripSession; message: string } {
  const db = loadPetDb();
  const guard = getAntiCheatStatus(db);

  if (guard.isDailyCapReached) {
    return {
      ok: false,
      db,
      message: ECONOMY_COPY.dailyCapReached(guard.dailyCap),
    };
  }
  if (guard.isCooldownActive) {
    return {
      ok: false,
      db,
      message: ECONOMY_COPY.cooldownActive(guard.cooldownRemainingMin),
    };
  }

  // Expire any previous uncompleted ACTIVE session cleanly
  const cleanedSessions: PetTripSession[] = db.pet_trip_sessions.map((s) =>
    s.status === 'ACTIVE' ? { ...s, status: 'EXPIRED' as const } : s
  );

  const rawDuration =
    params.scheduledArrivalMin >= params.scheduledDepartureMin
      ? params.scheduledArrivalMin - params.scheduledDepartureMin
      : params.scheduledArrivalMin + 1440 - params.scheduledDepartureMin;

  const session: PetTripSession = {
    id: `trip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    origin_code: params.originCode.toUpperCase(),
    destination_code: params.destinationCode.toUpperCase(),
    transit_hubs: params.transitHubs.map((h) => h.toUpperCase()),
    scheduled_departure_min: params.scheduledDepartureMin,
    scheduled_arrival_min: params.scheduledArrivalMin,
    scheduled_duration_min: Math.max(4, rawDuration),
    distance_km: Math.max(0.5, Number(params.distanceKm.toFixed(1))),
    density_level: params.densityLevel,
    gps_verified: params.gpsVerified,
    gps_origin_distance_m: params.gpsOriginDistanceM,
    gps_dest_distance_m: null,
    monotonic_start_ms: performance.now(),
    boot_session_id: CURRENT_BOOT_ID,
    started_at_ms: Date.now(),
    completed_at_ms: null,
    status: 'ACTIVE',
    xp_awarded: 0,
    jagung_awarded: 0,
  };

  const updated: PetLocalDatabase = {
    ...db,
    pet_trip_sessions: [session, ...cleanedSessions].slice(0, 30),
  };
  savePetDb(updated);
  return {
    ok: true,
    db: updated,
    session,
    message: params.gpsVerified
      ? ECONOMY_COPY.checkInGpsStarted
      : ECONOMY_COPY.checkInScheduleStarted,
  };
}

export function cancelActiveTripSession(): PetLocalDatabase {
  const db = loadPetDb();
  const updated: PetLocalDatabase = {
    ...db,
    pet_trip_sessions: db.pet_trip_sessions.map((s) =>
      s.status === 'ACTIVE' ? { ...s, status: 'EXPIRED' as const } : s
    ),
  };
  savePetDb(updated);
  return updated;
}

export function completeActiveTripSession(params?: {
  gpsDestVerified?: boolean;
  gpsDestDistanceM?: number | null;
  /** Optional bypass strictly for explicit "Simulasi Selesai" demo button when testing locally */
  bypassMonotonicForDemo?: boolean;
}): {
  ok: boolean;
  db: PetLocalDatabase;
  xpAwarded?: number;
  jagungAwarded?: number;
  newlyUnlockedNames?: string[];
  message: string;
} {
  const db = loadPetDb();
  const active = db.pet_trip_sessions.find((s) => s.status === 'ACTIVE');
  if (!active) {
    return { ok: false, db, message: 'Tidak ada sesi perjalanan aktif.' };
  }

  const guard = getAntiCheatStatus(db);
  if (guard.isDailyCapReached) {
    return {
      ok: false,
      db,
      message: ECONOMY_COPY.dailyCapReached(guard.dailyCap),
    };
  }

  // Monotonic clock guardrail check (defeats wall-clock skipping)
  const requiredMin = getRequiredTapOutMin(active);
  const elapsedMin = getSessionElapsedMonotonicMin(active);
  if (!params?.bypassMonotonicForDemo && elapsedMin < requiredMin) {
    const remain = Math.max(1, Math.ceil(requiredMin - elapsedMin));
    return {
      ok: false,
      db,
      message: ECONOMY_COPY.monotonicLocked(remain),
    };
  }

  // Both start & end must be GPS verified (and distance >= 1.2km) for 100% reward
  const finalGpsVerified = Boolean(active.gps_verified && params?.gpsDestVerified);

  const reward = calculateTripReward({
    distanceKm: active.distance_km,
    densityLevel: active.density_level,
    transitHubs: active.transit_hubs,
    departureMinutesWib: active.scheduled_departure_min,
    gpsVerified: finalGpsVerified,
    hungerScore: db.user_pet.hunger_score,
  });

  const beforeOwned = new Set(db.user_pet_items.map((u) => u.item_slug));

  // Update weekday streak (with Sat/Sun freeze!)
  const { dateStr: todayStr, dayOfWeek } = getJakartaDateInfo();
  let nextStreak = db.user_pet.weekday_streak;
  if (db.user_pet.last_commute_date !== todayStr) {
    if (!db.user_pet.last_commute_date) {
      nextStreak = 1;
    } else {
      const missedWeekdays = countWeekdaysBetween(db.user_pet.last_commute_date, todayStr);
      // If commuting on Sat/Sun, freeze streak (do not reset)
      if (dayOfWeek === 0 || dayOfWeek === 6) {
        nextStreak = Math.max(1, db.user_pet.weekday_streak);
      } else if (missedWeekdays <= 1) {
        nextStreak = db.user_pet.weekday_streak + 1;
      } else {
        nextStreak = 1;
      }
    }
  }

  // Increment KRL transit hub mastery counts
  const nextHubCounts = { ...db.user_pet.hub_transit_counts };
  for (const hub of active.transit_hubs) {
    const code = hub.toUpperCase();
    if (KRL_TRANSFER_HUB_CODES.has(code)) {
      nextHubCounts[code] = (nextHubCounts[code] ?? 0) + 1;
    }
  }

  // Sambal level scales up to 10 as user survives Lv.4-5 geprek trips
  const survivedGeprek = active.density_level >= 4 ? 1 : 0;
  const nextSurvivorCount = db.user_pet.geprek_survivor_count + survivedGeprek;
  const nextSambalLevel = Math.min(10, 1 + Math.floor(nextSurvivorCount / 2));

  const nowIso = new Date().toISOString();
  const weekKey = getIsoWeekKey(todayStr);
  const nextVisited: Record<string, VisitedStationStamp> = { ...(db.visited_stations ?? {}) };
  const newlyStampedNames: string[] = [];

  const toStamp = [
    active.origin_code,
    active.destination_code,
    ...active.transit_hubs,
  ];
  const newStampEvents: PetActivityEvent[] = [];
  for (const rawCode of toStamp) {
    const isNew = stampStationInMap(nextVisited, rawCode, nowIso);
    const code = rawCode.replace(/^KCI-/i, '').trim().toUpperCase();
    if (isNew) {
      const stName = STATIONS.find((s) => s.code.toUpperCase() === code)?.name ?? code;
      newlyStampedNames.push(stName);
    }
    if (VALID_STATION_CODE_SET.has(code)) {
      newStampEvents.push({
        date_str: todayStr,
        week_key: weekKey,
        metric: 'unique_stamps',
        ref_code: code,
      });
    }
  }

  const tripEvents: PetActivityEvent[] = [
    { date_str: todayStr, week_key: weekKey, metric: 'trips' },
    ...newStampEvents,
  ];
  if (reward.isPeakHour) {
    tripEvents.push({ date_str: todayStr, week_key: weekKey, metric: 'peak_trips' });
  }
  if (active.transit_hubs.length > 0) {
    tripEvents.push({ date_str: todayStr, week_key: weekKey, metric: 'hub_trips' });
  }
  if (active.density_level >= 4) {
    tripEvents.push({ date_str: todayStr, week_key: weekKey, metric: 'geprek_trips' });
  }

  const preLedgerDb: PetLocalDatabase = {
    ...db,
    user_pet: {
      ...db.user_pet,
      weekday_streak: nextStreak,
      last_commute_date: todayStr,
      hub_transit_counts: nextHubCounts,
      geprek_survivor_count: nextSurvivorCount,
      sambal_level: nextSambalLevel,
    },
    pet_trip_sessions: db.pet_trip_sessions.map((s) =>
      s.id === active.id
        ? {
            ...s,
            gps_verified: finalGpsVerified,
            gps_dest_distance_m: params?.gpsDestDistanceM ?? null,
            completed_at_ms: Date.now(),
            status: 'COMPLETED' as const,
            xp_awarded: reward.totalXp,
            jagung_awarded: reward.totalJagung,
          }
        : s
    ),
    visited_stations: nextVisited,
    activity_events: [...(db.activity_events ?? []), ...tripEvents].slice(-150),
  };

  const ledRes = appendLedgerIdempotent(preLedgerDb, {
    source_type: 'TRIP_COMPLETE',
    source_ref_id: active.id,
    xp_delta: reward.totalXp,
    jagung_delta: reward.totalJagung,
    description: `${active.origin_code}→${active.destination_code} (${
      reward.mode === 'GPS_100' ? 'GPS 100%' : 'Check-In 60%'
    }${active.density_level === 5 ? ' · Geprek Survivor' : ''})`,
  });

  const prevLevel = db.user_pet.level;
  if (!ledRes.ok) {
    return { ok: false, db, message: ECONOMY_COPY.duplicateReward };
  }

  const badgeRes = evaluateBadgeUnlocks(ledRes.db);
  savePetDb(badgeRes.db);

  const newlyUnlockedNames = badgeRes.db.user_pet_items
    .filter((u) => !beforeOwned.has(u.item_slug))
    .map((u) => PET_ITEMS_CATALOG.find((c) => c.slug === u.item_slug)?.name ?? u.item_slug);

  const newProg = computeProgression(badgeRes.db.user_pet.total_xp);
  const leveledUp = newProg.level > prevLevel;

  const extras: string[] = [];
  if (newlyStampedNames.length > 0) {
    extras.push(`Stasiun baru dicap: ${newlyStampedNames.slice(0, 2).join(', ')}`);
  }
  if (badgeRes.newlyUnlocked.length > 0) {
    extras.push(`Lencana: ${badgeRes.newlyUnlocked.map((b) => b.name).join(', ')}`);
  }

  const baseMsg = ECONOMY_COPY.tapOutSuccess({
    xpAwarded: reward.totalXp,
    jagungAwarded: reward.totalJagung,
    densityLevel: active.density_level,
    leveledUpTo: leveledUp ? newProg.level : undefined,
    newRankTitle: leveledUp ? newProg.rankTitle : undefined,
    newlyUnlockedNames,
    isWeekendFreeze: dayOfWeek === 0 || dayOfWeek === 6,
  });

  return {
    ok: true,
    db: badgeRes.db,
    xpAwarded: reward.totalXp,
    jagungAwarded: reward.totalJagung,
    newlyUnlockedNames,
    message: extras.length > 0 ? `${baseMsg} · ${extras.join(' · ')}` : baseMsg,
  };
}

// ============================================================
// STATION PASSPORT, BADGES & CASUAL DAILY/WEEKLY QUESTS
// ============================================================

export function getPassportLineSummary(db: PetLocalDatabase): PassportLineSummary[] {
  const visited = db.visited_stations ?? {};
  return ALL_LINE_IDS.map((lineId) => {
    const lineStations = STATIONS.filter((s) => s.lines.includes(lineId));
    const visitedCount = lineStations.filter(
      (s) => (visited[s.code.toUpperCase()]?.visit_count ?? 0) > 0
    ).length;
    const total = lineStations.length;
    return {
      lineId,
      visited: visitedCount,
      total,
      percent: total > 0 ? Math.round((visitedCount / total) * 100) : 0,
    };
  });
}

function getBadgeMetricValue(db: PetLocalDatabase, badgeId: string): number {
  const completedTrips = db.pet_trip_sessions.filter((s) => s.status === 'COMPLETED');
  const visited = db.visited_stations ?? {};
  const visitedCodes = Object.keys(visited).filter((k) => (visited[k]?.visit_count ?? 0) > 0);
  const visitedSet = new Set(visitedCodes);

  switch (badgeId) {
    case 'first_trip':
    case 'trips_10':
    case 'trips_25':
      return completedTrips.length;
    case 'mri_5':
      return db.user_pet.hub_transit_counts?.MRI ?? 0;
    case 'hubs_3':
      return Array.from(KRL_TRANSFER_HUB_CODES).filter((h) => visitedSet.has(h)).length;
    case 'geprek_3':
      return db.user_pet.geprek_survivor_count ?? 0;
    case 'chill_1':
      return completedTrips.filter((s) => s.density_level <= 2).length;
    case 'stamps_10':
    case 'stamps_25':
      return visitedCodes.length;
    case 'lines_3': {
      const covered = new Set<LineId>();
      for (const st of STATIONS) {
        if (visitedSet.has(st.code.toUpperCase())) {
          for (const lid of st.lines) covered.add(lid);
        }
      }
      return covered.size;
    }
    case 'feed_5':
      return db.total_feed_count ?? 0;
    case 'streak_5':
      return db.user_pet.weekday_streak ?? 0;
    default:
      return 0;
  }
}

export function getBadgeProgressList(db: PetLocalDatabase): BadgeProgressItem[] {
  const unlockedMap = db.unlocked_badges ?? {};
  return COMMUTER_BADGES.map((badge) => {
    const progress = getBadgeMetricValue(db, badge.id);
    const unlockedAt = unlockedMap[badge.id] ?? null;
    return {
      badge,
      progress: Math.min(progress, badge.target),
      target: badge.target,
      isUnlocked: Boolean(unlockedAt),
      unlockedAt,
    };
  });
}

function evaluateBadgeUnlocks(db: PetLocalDatabase): {
  db: PetLocalDatabase;
  newlyUnlocked: CommuterBadgeDef[];
} {
  let nextDb: PetLocalDatabase = {
    ...db,
    unlocked_badges: { ...(db.unlocked_badges ?? {}) },
  };
  const newlyUnlocked: CommuterBadgeDef[] = [];
  const nowIso = new Date().toISOString();

  for (const badge of COMMUTER_BADGES) {
    if (nextDb.unlocked_badges?.[badge.id]) continue;
    const progress = getBadgeMetricValue(nextDb, badge.id);
    if (progress >= badge.target) {
      nextDb.unlocked_badges![badge.id] = nowIso;
      newlyUnlocked.push(badge);
      const led = appendLedgerIdempotent(nextDb, {
        source_type: 'BADGE_BONUS',
        source_ref_id: `badge-${badge.id}`,
        xp_delta: badge.bonusXp,
        jagung_delta: badge.bonusJagung,
        description: `Lencana terbuka: ${badge.name}`,
      });
      if (led.ok) {
        nextDb = led.db;
      }
    }
  }

  return { db: nextDb, newlyUnlocked };
}

function countQuestProgress(
  events: PetActivityEvent[],
  period: 'daily' | 'weekly',
  periodKey: string,
  metric: QuestMetric
): number {
  const filtered = events.filter(
    (e) =>
      e.metric === metric &&
      (period === 'daily' ? e.date_str === periodKey : e.week_key === periodKey)
  );
  if (metric === 'unique_stamps') {
    return new Set(filtered.map((e) => e.ref_code).filter(Boolean)).size;
  }
  return filtered.length;
}

export function getCurrentQuests(db: PetLocalDatabase): {
  dateStr: string;
  weekKey: string;
  daily: ActiveQuestItem[];
  weekly: ActiveQuestItem[];
  claimableCount: number;
} {
  const { dateStr } = getJakartaDateInfo();
  const weekKey = getIsoWeekKey(dateStr);
  const events = db.activity_events ?? [];
  const claims = db.quest_claims ?? {};

  const mapTemplate = (tpl: QuestTemplate, periodKey: string): ActiveQuestItem => {
    const claimKey = `${tpl.period}:${periodKey}:${tpl.id}`;
    const rawProgress = countQuestProgress(events, tpl.period, periodKey, tpl.metric);
    const isClaimed = Boolean(claims[claimKey]);
    return {
      claimKey,
      template: tpl,
      progress: Math.min(rawProgress, tpl.target),
      target: tpl.target,
      isComplete: rawProgress >= tpl.target,
      isClaimed,
    };
  };

  const daily = pickQuestsForPeriod(DAILY_QUEST_POOL, `daily-${dateStr}`, 2).map((t) =>
    mapTemplate(t, dateStr)
  );
  const weekly = pickQuestsForPeriod(WEEKLY_QUEST_POOL, `weekly-${weekKey}`, 2).map((t) =>
    mapTemplate(t, weekKey)
  );

  const claimableCount = [...daily, ...weekly].filter((q) => q.isComplete && !q.isClaimed).length;
  return { dateStr, weekKey, daily, weekly, claimableCount };
}

export function claimQuestReward(claimKey: string): {
  ok: boolean;
  db: PetLocalDatabase;
  message: string;
} {
  const db = loadPetDb();
  const { daily, weekly } = getCurrentQuests(db);
  const quest = [...daily, ...weekly].find((q) => q.claimKey === claimKey);
  if (!quest) return { ok: false, db, message: 'Misi tidak ditemukan.' };
  if (quest.isClaimed) return { ok: false, db, message: 'Hadiah misi sudah diklaim.' };
  if (!quest.isComplete) return { ok: false, db, message: 'Misi belum selesai.' };

  const led = appendLedgerIdempotent(db, {
    source_type: 'QUEST_CLAIM',
    source_ref_id: claimKey,
    xp_delta: quest.template.rewardXp,
    jagung_delta: quest.template.rewardJagung,
    description: `Misi selesai: ${quest.template.title}`,
  });
  if (!led.ok) return { ok: false, db, message: 'Hadiah misi sudah tercatat.' };

  const updated: PetLocalDatabase = {
    ...led.db,
    quest_claims: {
      ...(led.db.quest_claims ?? {}),
      [claimKey]: new Date().toISOString(),
    },
  };

  savePetDb(updated);
  return {
    ok: true,
    db: updated,
    message: `Misi selesai! +${quest.template.rewardXp} XP & +${quest.template.rewardJagung} Jagung.`,
  };
}

export function recordFollowedTrainArrival(stationCode?: string): PetLocalDatabase {
  const db = loadPetDb();
  const { dateStr } = getJakartaDateInfo();
  const weekKey = getIsoWeekKey(dateStr);
  const nowIso = new Date().toISOString();
  const nextVisited = { ...(db.visited_stations ?? {}) };
  const events: PetActivityEvent[] = [
    { date_str: dateStr, week_key: weekKey, metric: 'follow_arrivals' },
  ];

  if (stationCode) {
    const code = stationCode.replace(/^KCI-/i, '').trim().toUpperCase();
    stampStationInMap(nextVisited, code, nowIso);
    if (VALID_STATION_CODE_SET.has(code)) {
      events.push({
        date_str: dateStr,
        week_key: weekKey,
        metric: 'unique_stamps',
        ref_code: code,
      });
    }
  }

  let updated: PetLocalDatabase = {
    ...db,
    visited_stations: nextVisited,
    followed_arrivals_count: (db.followed_arrivals_count ?? 0) + 1,
    activity_events: [...(db.activity_events ?? []), ...events].slice(-150),
  };
  updated = evaluateBadgeUnlocks(updated).db;
  savePetDb(updated);
  return updated;
}

export function recordCrowdReportActivity(): PetLocalDatabase {
  const db = loadPetDb();
  const { dateStr } = getJakartaDateInfo();
  const weekKey = getIsoWeekKey(dateStr);
  const updated: PetLocalDatabase = {
    ...db,
    crowd_reports_count: (db.crowd_reports_count ?? 0) + 1,
    activity_events: [
      ...(db.activity_events ?? []),
      { date_str: dateStr, week_key: weekKey, metric: 'reports' as const },
    ].slice(-150),
  };
  savePetDb(updated);
  return updated;
}
