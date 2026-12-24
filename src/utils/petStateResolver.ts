import {
  SI_GEPREK_FEED_QUIPS,
  SI_GEPREK_POKE_QUIPS,
  SI_GEPREK_STATE_COPY,
  pickStateQuip,
} from '../data/geprekkaMicrocopy';
import { GeprekLevel } from '../types/krl';

export type SiGeprekSpriteState =
  | 'TRANSIT_01_MANGGARAI'
  | 'TRANSIT_02_TANAH_ABANG'
  | 'TRANSIT_03_DURI'
  | 'TRANSIT_04_KAMPUNG_BANDAN'
  | 'TRANSIT_05_ARRIVED'
  | 'STATUS_HURRY_UP'
  | 'STATUS_LONG_WAIT'
  | 'STATUS_LAST_TRAIN'
  | 'DENSITY_1_SEPI'
  | 'DENSITY_2_LONGGAR'
  | 'DENSITY_3_SEDANG'
  | 'DENSITY_4_PADAT'
  | 'DENSITY_5_GEPREK'
  | 'PET_SLEEP_OFF_HOURS';

export type SiGeprekMicroReaction = 'PET_FEED_JAGUNG' | 'PET_POKE_REACT' | null;

export type HeadCosmeticSlug =
  | 'none'
  | 'headband_manggarai'
  | 'topi_proyek'
  | 'helm_ojol'
  | 'hoodie';

export type ChestPropSlug =
  | 'lanyard_kmt'
  | 'tas_depan'
  | 'es_teh'
  | 'gorengan'
  | 'kmt_card';

export type PetPriorityTier =
  | 'TRANSIT_HUB'
  | 'TIMETABLE_URGENCY'
  | 'DENSITY_PATTERN'
  | 'OFF_HOURS';

export interface PetStateInput {
  /** Current Jakarta time in minutes from midnight (0..1439) */
  nowMinutesWib: number;
  /** 5-level common density pattern (1 = Sepi .. 5 = Geprek Total) */
  densityLevel?: GeprekLevel | null;
  /** Minutes until next train departs (null if no departure today) */
  minutesToDeparture?: number | null;
  /** Gap in minutes between the next train and the following train */
  headwayGapMinutes?: number | null;
  /** Minutes remaining before the final KRL train of the day (default ~23:30 WIB) */
  minutesBeforeLastTrain?: number | null;
  /** Active KRL transfer hub code approaching on tracked trip (MRI, THB, DU, KPB, JAKK) */
  activeTransitHubCode?: string | null;
  /** Number of stops remaining until reaching the transfer hub */
  stopsUntilTransitHub?: number | null;
  /** True when tracked trip just arrived at the user's destination station */
  isArrivedAtDestination?: boolean;
  /** Optional explicit override for testing / previewing states */
  forcedState?: SiGeprekSpriteState | null;
  /** Optional variant seed to rotate witty commuter quips */
  variantSeed?: number;
}

export interface ResolvedPetState {
  state: SiGeprekSpriteState;
  priorityTier: PetPriorityTier;
  title: string;
  quip: string;
  actionHint: string;
  /** State-forced head overlay (e.g. Manggarai headband during MRI sprint) */
  autoHeadOverlay?: HeadCosmeticSlug;
  /** State-forced prop overlay (e.g. KMT tap on arrival, gorengan on long wait) */
  autoPropOverlay?: ChestPropSlug;
  /** Whether the animation should feel urgent/energetic */
  urgency: 'calm' | 'active' | 'urgent';
}

export const HEAD_COSMETICS: { slug: HeadCosmeticSlug; label: string }[] = [
  { slug: 'none', label: 'Jengger Polos' },
  { slug: 'headband_manggarai', label: 'Ikat Kepala Manggarai' },
  { slug: 'topi_proyek', label: 'Topi Proyek' },
  { slug: 'helm_ojol', label: 'Helm Ojol' },
  { slug: 'hoodie', label: 'Hoodie KRL' },
];

export const CHEST_PROPS: { slug: ChestPropSlug; label: string }[] = [
  { slug: 'lanyard_kmt', label: 'Lanyard Kantor' },
  { slug: 'tas_depan', label: 'Tas Taruh Depan' },
  { slug: 'es_teh', label: 'Es Teh Plastik' },
  { slug: 'gorengan', label: 'Kantong Gorengan' },
  { slug: 'kmt_card', label: 'Kartu KMT' },
];

export const ALL_PET_STATES_META: Record<SiGeprekSpriteState, Omit<ResolvedPetState, 'state'>> = {
  TRANSIT_01_MANGGARAI: {
    priorityTier: 'TRANSIT_HUB',
    title: SI_GEPREK_STATE_COPY.TRANSIT_01_MANGGARAI.title,
    quip: SI_GEPREK_STATE_COPY.TRANSIT_01_MANGGARAI.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.TRANSIT_01_MANGGARAI.actionHint,
    autoHeadOverlay: 'headband_manggarai',
    autoPropOverlay: 'tas_depan',
    urgency: 'urgent',
  },
  TRANSIT_02_TANAH_ABANG: {
    priorityTier: 'TRANSIT_HUB',
    title: SI_GEPREK_STATE_COPY.TRANSIT_02_TANAH_ABANG.title,
    quip: SI_GEPREK_STATE_COPY.TRANSIT_02_TANAH_ABANG.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.TRANSIT_02_TANAH_ABANG.actionHint,
    autoPropOverlay: 'tas_depan',
    urgency: 'urgent',
  },
  TRANSIT_03_DURI: {
    priorityTier: 'TRANSIT_HUB',
    title: SI_GEPREK_STATE_COPY.TRANSIT_03_DURI.title,
    quip: SI_GEPREK_STATE_COPY.TRANSIT_03_DURI.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.TRANSIT_03_DURI.actionHint,
    autoPropOverlay: 'tas_depan',
    urgency: 'urgent',
  },
  TRANSIT_04_KAMPUNG_BANDAN: {
    priorityTier: 'TRANSIT_HUB',
    title: SI_GEPREK_STATE_COPY.TRANSIT_04_KAMPUNG_BANDAN.title,
    quip: SI_GEPREK_STATE_COPY.TRANSIT_04_KAMPUNG_BANDAN.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.TRANSIT_04_KAMPUNG_BANDAN.actionHint,
    autoPropOverlay: 'lanyard_kmt',
    urgency: 'active',
  },
  TRANSIT_05_ARRIVED: {
    priorityTier: 'TRANSIT_HUB',
    title: SI_GEPREK_STATE_COPY.TRANSIT_05_ARRIVED.title,
    quip: SI_GEPREK_STATE_COPY.TRANSIT_05_ARRIVED.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.TRANSIT_05_ARRIVED.actionHint,
    autoPropOverlay: 'kmt_card',
    urgency: 'active',
  },
  STATUS_HURRY_UP: {
    priorityTier: 'TIMETABLE_URGENCY',
    title: SI_GEPREK_STATE_COPY.STATUS_HURRY_UP.title,
    quip: SI_GEPREK_STATE_COPY.STATUS_HURRY_UP.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.STATUS_HURRY_UP.actionHint,
    autoPropOverlay: 'kmt_card',
    urgency: 'urgent',
  },
  STATUS_LAST_TRAIN: {
    priorityTier: 'TIMETABLE_URGENCY',
    title: SI_GEPREK_STATE_COPY.STATUS_LAST_TRAIN.title,
    quip: SI_GEPREK_STATE_COPY.STATUS_LAST_TRAIN.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.STATUS_LAST_TRAIN.actionHint,
    urgency: 'urgent',
  },
  STATUS_LONG_WAIT: {
    priorityTier: 'TIMETABLE_URGENCY',
    title: SI_GEPREK_STATE_COPY.STATUS_LONG_WAIT.title,
    quip: SI_GEPREK_STATE_COPY.STATUS_LONG_WAIT.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.STATUS_LONG_WAIT.actionHint,
    autoPropOverlay: 'gorengan',
    urgency: 'calm',
  },
  DENSITY_1_SEPI: {
    priorityTier: 'DENSITY_PATTERN',
    title: SI_GEPREK_STATE_COPY.DENSITY_1_SEPI.title,
    quip: SI_GEPREK_STATE_COPY.DENSITY_1_SEPI.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.DENSITY_1_SEPI.actionHint,
    autoPropOverlay: 'es_teh',
    urgency: 'calm',
  },
  DENSITY_2_LONGGAR: {
    priorityTier: 'DENSITY_PATTERN',
    title: SI_GEPREK_STATE_COPY.DENSITY_2_LONGGAR.title,
    quip: SI_GEPREK_STATE_COPY.DENSITY_2_LONGGAR.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.DENSITY_2_LONGGAR.actionHint,
    urgency: 'calm',
  },
  DENSITY_3_SEDANG: {
    priorityTier: 'DENSITY_PATTERN',
    title: SI_GEPREK_STATE_COPY.DENSITY_3_SEDANG.title,
    quip: SI_GEPREK_STATE_COPY.DENSITY_3_SEDANG.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.DENSITY_3_SEDANG.actionHint,
    autoPropOverlay: 'tas_depan',
    urgency: 'active',
  },
  DENSITY_4_PADAT: {
    priorityTier: 'DENSITY_PATTERN',
    title: SI_GEPREK_STATE_COPY.DENSITY_4_PADAT.title,
    quip: SI_GEPREK_STATE_COPY.DENSITY_4_PADAT.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.DENSITY_4_PADAT.actionHint,
    autoPropOverlay: 'tas_depan',
    urgency: 'urgent',
  },
  DENSITY_5_GEPREK: {
    priorityTier: 'DENSITY_PATTERN',
    title: SI_GEPREK_STATE_COPY.DENSITY_5_GEPREK.title,
    quip: SI_GEPREK_STATE_COPY.DENSITY_5_GEPREK.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.DENSITY_5_GEPREK.actionHint,
    autoPropOverlay: 'tas_depan',
    urgency: 'urgent',
  },
  PET_SLEEP_OFF_HOURS: {
    priorityTier: 'OFF_HOURS',
    title: SI_GEPREK_STATE_COPY.PET_SLEEP_OFF_HOURS.title,
    quip: SI_GEPREK_STATE_COPY.PET_SLEEP_OFF_HOURS.quips[0],
    actionHint: SI_GEPREK_STATE_COPY.PET_SLEEP_OFF_HOURS.actionHint,
    urgency: 'calm',
  },
};

export function pickPokeQuip(pokeCount: number): string {
  return SI_GEPREK_POKE_QUIPS[pokeCount % SI_GEPREK_POKE_QUIPS.length];
}

export function pickFeedQuip(feedCount: number): string {
  return SI_GEPREK_FEED_QUIPS[feedCount % SI_GEPREK_FEED_QUIPS.length];
}

function mapTransitHubToState(hubCode: string): SiGeprekSpriteState | null {
  const code = hubCode.toUpperCase();
  if (code === 'MRI') return 'TRANSIT_01_MANGGARAI';
  if (code === 'THB') return 'TRANSIT_02_TANAH_ABANG';
  if (code === 'DU') return 'TRANSIT_03_DURI';
  if (code === 'KPB' || code === 'JAKK') return 'TRANSIT_04_KAMPUNG_BANDAN';
  return null;
}

function mapDensityToState(level: GeprekLevel): SiGeprekSpriteState {
  switch (level) {
    case 1:
      return 'DENSITY_1_SEPI';
    case 2:
      return 'DENSITY_2_LONGGAR';
    case 3:
      return 'DENSITY_3_SEDANG';
    case 4:
      return 'DENSITY_4_PADAT';
    case 5:
      return 'DENSITY_5_GEPREK';
  }
}

/**
 * Deterministic Sprite State Priority Resolver (Highest -> Lowest):
 * 1. Active KRL Transit Hub Alert (arrived, or within 1 stop of MRI/THB/DU/KPB/JAKK)
 * 2. Off-Hours Idle guard (00:00 - 04:00 WIB when no active departure)
 * 3. Timetable Countdown & Headway Urgency (< 4m hurry, < 30m last train, > 15m long wait)
 * 4. 5-Level Common Density Pattern (DENSITY_1_SEPI .. DENSITY_5_GEPREK)
 * 5. Off-Hours Idle fallback
 */
export function resolveSiGeprekState(input: PetStateInput): ResolvedPetState {
  const wibMin = ((Math.floor(input.nowMinutesWib) % 1440) + 1440) % 1440;
  const seed = input.variantSeed ?? Math.floor(wibMin / 15);
  const buildResult = (state: SiGeprekSpriteState): ResolvedPetState => ({
    state,
    ...ALL_PET_STATES_META[state],
    quip: pickStateQuip(state, seed),
  });

  if (input.forcedState && ALL_PET_STATES_META[input.forcedState]) {
    return buildResult(input.forcedState);
  }

  // Priority 1: Active KRL Transit Hub Alert & Arrival
  if (input.isArrivedAtDestination) {
    return buildResult('TRANSIT_05_ARRIVED');
  }

  if (
    input.activeTransitHubCode &&
    input.stopsUntilTransitHub !== null &&
    input.stopsUntilTransitHub !== undefined &&
    input.stopsUntilTransitHub >= 0 &&
    input.stopsUntilTransitHub <= 1
  ) {
    const transitState = mapTransitHubToState(input.activeTransitHubCode);
    if (transitState) {
      return buildResult(transitState);
    }
  }

  const isOffHours = wibMin >= 0 && wibMin < 4 * 60;

  // Priority 2: Timetable Countdown & Headway Urgency (when a departure is scheduled)
  if (
    input.minutesToDeparture !== null &&
    input.minutesToDeparture !== undefined &&
    input.minutesToDeparture >= 0 &&
    input.minutesToDeparture < 4
  ) {
    return buildResult('STATUS_HURRY_UP');
  }

  // Last-train alert (< 30 mins before final train, or 23:00-23:45 WIB if not explicitly supplied)
  const effectiveLastTrainMins =
    input.minutesBeforeLastTrain !== undefined
      ? input.minutesBeforeLastTrain
      : wibMin >= 23 * 60 && wibMin <= 23 * 60 + 45
        ? 23 * 60 + 35 - wibMin
        : null;

  if (
    effectiveLastTrainMins !== null &&
    effectiveLastTrainMins >= 0 &&
    effectiveLastTrainMins <= 30 &&
    input.minutesToDeparture !== null &&
    input.minutesToDeparture !== undefined
  ) {
    return buildResult('STATUS_LAST_TRAIN');
  }

  if (
    input.headwayGapMinutes !== null &&
    input.headwayGapMinutes !== undefined &&
    input.headwayGapMinutes > 15 &&
    input.minutesToDeparture !== null &&
    input.minutesToDeparture !== undefined &&
    input.minutesToDeparture >= 4 &&
    !isOffHours
  ) {
    return buildResult('STATUS_LONG_WAIT');
  }

  // Off-hours sleep (00:00 - 04:00 WIB) when KRL depot is closed
  if (
    isOffHours &&
    (input.minutesToDeparture === null ||
      input.minutesToDeparture === undefined ||
      input.minutesToDeparture > 30)
  ) {
    return buildResult('PET_SLEEP_OFF_HOURS');
  }

  // Priority 3: 5-Level Common Density Pattern
  if (input.densityLevel) {
    return buildResult(mapDensityToState(input.densityLevel));
  }

  // Priority 4: Off-Hours Idle fallback
  return buildResult('PET_SLEEP_OFF_HOURS');
}
