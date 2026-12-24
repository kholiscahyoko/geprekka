export type LineId = 'B' | 'C' | 'R' | 'T' | 'TP';

export type GeprekLevel = 1 | 2 | 3 | 4 | 5;

export type TrainFormation = 8 | 10 | 12;

export interface LineInfo {
  id: LineId;
  name: string;
  shortName: string;
  color: string;
  softBg: string;
  routeLabel: string;
  terminals: [string, string];
  baseHeadwayPeak: number;
  baseHeadwayOffPeak: number;
}

export interface Station {
  id: string;
  code: string;
  name: string;
  aliases?: string[];
  /** Helpful rider note (e.g. integrated gate access) */
  accessNote?: string;
  /** If station boarding/alighting is integrated into an adjacent station (e.g. KAT -> SUDB) */
  redirectToStationId?: string;
  lines: LineId[];
  isTransferHub?: boolean;
  /** Approximate distance km along primary line for fare calculation */
  kmFromHub: Partial<Record<LineId, number>>;
  city: string;
  platformsCount: number;
}

export interface ScheduledStop {
  stationId: string;
  stationName: string;
  stationCode: string;
  timeMinutes: number;
  timeFormatted: string;
}

export interface TrainDeparture {
  id: string;
  kaNumber: string;
  lineId: LineId;
  originStationId: string;
  destinationStationId: string;
  destinationName: string;
  departureMinutes: number;
  departureFormatted: string;
  minutesAway: number;
  platform: string;
  formation: TrainFormation;
  geprekLevel: GeprekLevel;
  delayMinutes: number;
  currentPositionText: string;
  acStatus: 'Dingin' | 'Sedang' | 'Kurang Dingin';
  reportCount: number;
  stops: ScheduledStop[];
}

export type QuickTag =
  | 'AC Dingin'
  | 'AC Panas'
  | 'Tertahan Sinyal'
  | 'Antre Peron Panjang'
  | 'Gerbong Tengah Kosong'
  | 'Pintu Padat'
  | 'Lancar Jaya';

export interface CrowdReport {
  id: string;
  kaNumber: string;
  lineId: LineId;
  stationId: string;
  stationName: string;
  destinationName: string;
  geprekLevel: GeprekLevel;
  tags: QuickTag[];
  note: string;
  carNumber?: number;
  timestampMs: number;
  minutesAgo: number;
  helpfulCount: number;
  isUserSubmitted?: boolean;
}

export type ExitFacilityType = 'escalator' | 'stairs' | 'elevator' | 'gate' | 'transfer';

export interface CarAlignmentItem {
  /** Normalized position 0..1 along train length (mapped dynamically to SF8/SF10/SF12) */
  relativePosition: number;
  type: ExitFacilityType;
  label: string;
  detail: string;
  targetLine?: LineId;
}

export interface StationCarGuide {
  stationId: string;
  stationName: string;
  stationCode: string;
  directionLabel: string;
  lineId: LineId;
  platformInfo: string;
  tipHeadline: string;
  tipBody: string;
  optimalCarsRatio: [number, number];
  avoidCarsRatio: [number, number];
  facilities: CarAlignmentItem[];
}

export interface TransferHubGuide {
  hubId: string;
  hubName: string;
  hubCode: string;
  fromLine: LineId;
  toLine: LineId;
  arrivalPlatform: string;
  arrivalFloor: string;
  departurePlatform: string;
  departureFloor: string;
  walkMinutesNormal: number;
  walkMinutesPeak: number;
  recommendedCarText: string;
  survivalNote: string;
}

export type TimeSimulationMode = 'live' | 'morning_peak' | 'midday' | 'evening_peak';

export interface CustomModeTimes {
  morning_peak: number;
  midday: number;
  evening_peak: number;
}

export interface FollowedTrain {
  id: string;
  kaNumber: string;
  lineId: LineId;
  originStationId: string;
  originName: string;
  destinationStationId: string;
  destinationName: string;
  alightStationId: string;
  platform: string;
  departureMinutes: number;
  arrivalMinutes: number;
  stops: ScheduledStop[];
  alertStopsBefore: 1 | 2;
  soundEnabled: boolean;
  followedAtMs: number;
  delayOffsetMinutes?: number;
  /** Exact epoch ms when the train reaches alightStationId (including delayOffsetMinutes) */
  arrivalEpochMs?: number;
  /** Exact epoch ms when the followed train auto-expires (2 hours after arrivalEpochMs) */
  expiresAtMs?: number;
}

export interface FavoriteRoute {
  id: string;
  label: string;
  fromStationId: string;
  toStationId: string;
}
