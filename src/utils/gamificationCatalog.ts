import { KRL_LINES, STATIONS } from '../data/krlData';
import { LineId } from '../types/krl';

export type BadgeCategory =
  | 'milestone'
  | 'transit'
  | 'explorer'
  | 'habit';

export interface CommuterBadgeDef {
  id: string;
  category: BadgeCategory;
  name: string;
  description: string;
  accentColor: string;
  stampCode: string;
  target: number;
  bonusXp: number;
  bonusJagung: number;
}

export const BADGE_CATEGORY_LABELS: Record<BadgeCategory, string> = {
  milestone: 'Langkah Awal',
  transit: 'Transit & Padat',
  explorer: 'Penjelajah Jalur',
  habit: 'Si Geprek & Rutinitas',
};

export const COMMUTER_BADGES: CommuterBadgeDef[] = [
  // Milestone
  {
    id: 'first_trip',
    category: 'milestone',
    name: 'Anker Pertama',
    description: 'Selesaikan 1 perjalanan tercatat.',
    accentColor: '#D92B2B',
    stampCode: '01',
    target: 1,
    bonusXp: 30,
    bonusJagung: 10,
  },
  {
    id: 'trips_10',
    category: 'milestone',
    name: 'Pelanggan Setia',
    description: 'Selesaikan 10 perjalanan KRL.',
    accentColor: '#2563EB',
    stampCode: '10',
    target: 10,
    bonusXp: 60,
    bonusJagung: 20,
  },
  {
    id: 'trips_25',
    category: 'milestone',
    name: 'Veteran Rel',
    description: 'Selesaikan 25 perjalanan KRL.',
    accentColor: '#0F766E',
    stampCode: '25',
    target: 25,
    bonusXp: 120,
    bonusJagung: 40,
  },
  // Transit & Density
  {
    id: 'mri_5',
    category: 'transit',
    name: 'Pejuang Manggarai',
    description: 'Lewati transit Stasiun Manggarai 5 kali.',
    accentColor: '#D92B2B',
    stampCode: 'MRI',
    target: 5,
    bonusXp: 50,
    bonusJagung: 15,
  },
  {
    id: 'hubs_3',
    category: 'transit',
    name: 'Raja Transit',
    description: 'Cap 3 stasiun transit hub berbeda.',
    accentColor: '#7C3AED',
    stampCode: 'HUB',
    target: 3,
    bonusXp: 50,
    bonusJagung: 15,
  },
  {
    id: 'geprek_3',
    category: 'transit',
    name: 'Survivor Geprek',
    description: 'Tahan 3 perjalanan Padat atau Geprek (Lv.4–5).',
    accentColor: '#EA580C',
    stampCode: 'LV5',
    target: 3,
    bonusXp: 60,
    bonusJagung: 20,
  },
  {
    id: 'chill_1',
    category: 'transit',
    name: 'Siang Santai',
    description: 'Nikmati 1 perjalanan Sepi atau Okay (Lv.1–2).',
    accentColor: '#16A34A',
    stampCode: 'LV1',
    target: 1,
    bonusXp: 25,
    bonusJagung: 10,
  },
  // Explorer
  {
    id: 'stamps_10',
    category: 'explorer',
    name: 'Penjelajah 10 Stasiun',
    description: 'Cap 10 stasiun unik di Paspor Stasiun.',
    accentColor: '#0D9488',
    stampCode: '10S',
    target: 10,
    bonusXp: 55,
    bonusJagung: 18,
  },
  {
    id: 'lines_3',
    category: 'explorer',
    name: 'Lintas Jalur',
    description: 'Kunjungi stasiun di 3 lin KRL berbeda.',
    accentColor: '#DB2777',
    stampCode: '3LN',
    target: 3,
    bonusXp: 65,
    bonusJagung: 22,
  },
  {
    id: 'stamps_25',
    category: 'explorer',
    name: 'Kolektor 25 Stasiun',
    description: 'Cap 25 stasiun unik di Paspor Stasiun.',
    accentColor: '#92400E',
    stampCode: '25S',
    target: 25,
    bonusXp: 120,
    bonusJagung: 40,
  },
  // Habit & Si Geprek
  {
    id: 'feed_5',
    category: 'habit',
    name: 'Sahabat Si Geprek',
    description: 'Beri makan jagung ke Si Geprek 5 kali.',
    accentColor: '#D97706',
    stampCode: 'JGG',
    target: 5,
    bonusXp: 35,
    bonusJagung: 12,
  },
  {
    id: 'streak_5',
    category: 'habit',
    name: 'Streak 5 Hari',
    description: 'Jaga streak perjalanan Senin–Jumat 5 hari.',
    accentColor: '#059669',
    stampCode: '5HR',
    target: 5,
    bonusXp: 75,
    bonusJagung: 25,
  },
];

export type QuestPeriod = 'daily' | 'weekly';
export type QuestMetric =
  | 'trips'
  | 'feeds'
  | 'follow_arrivals'
  | 'reports'
  | 'peak_trips'
  | 'unique_stamps'
  | 'hub_trips'
  | 'geprek_trips';

export interface QuestTemplate {
  id: string;
  period: QuestPeriod;
  title: string;
  description: string;
  metric: QuestMetric;
  target: number;
  rewardXp: number;
  rewardJagung: number;
}

export const DAILY_QUEST_POOL: QuestTemplate[] = [
  {
    id: 'd_trip_1',
    period: 'daily',
    title: 'Satu Perjalanan Santai',
    description: 'Selesaikan 1 trip Check-In / Tap Out hari ini.',
    metric: 'trips',
    target: 1,
    rewardXp: 25,
    rewardJagung: 8,
  },
  {
    id: 'd_feed_1',
    period: 'daily',
    title: 'Cemilan Si Geprek',
    description: 'Beri makan jagung ke Si Geprek 1 kali.',
    metric: 'feeds',
    target: 1,
    rewardXp: 15,
    rewardJagung: 5,
  },
  {
    id: 'd_follow_1',
    period: 'daily',
    title: 'Sampai Tujuan',
    description: 'Ikuti 1 kereta hingga tiba di stasiun turun.',
    metric: 'follow_arrivals',
    target: 1,
    rewardXp: 20,
    rewardJagung: 6,
  },
  {
    id: 'd_report_1',
    period: 'daily',
    title: 'Info Komuter',
    description: 'Kirim 1 laporan kondisi kepadatan kereta.',
    metric: 'reports',
    target: 1,
    rewardXp: 20,
    rewardJagung: 6,
  },
  {
    id: 'd_peak_1',
    period: 'daily',
    title: 'Pejuang Jam Sibuk',
    description: 'Selesaikan 1 trip pada jam berangkat atau pulang.',
    metric: 'peak_trips',
    target: 1,
    rewardXp: 30,
    rewardJagung: 10,
  },
];

export const WEEKLY_QUEST_POOL: QuestTemplate[] = [
  {
    id: 'w_trips_3',
    period: 'weekly',
    title: 'Ritme Mingguan',
    description: 'Selesaikan 3 perjalanan tercatat minggu ini.',
    metric: 'trips',
    target: 3,
    rewardXp: 65,
    rewardJagung: 20,
  },
  {
    id: 'w_stamps_2',
    period: 'weekly',
    title: 'Stempel Baru',
    description: 'Cap 2 stasiun berbeda di minggu ini.',
    metric: 'unique_stamps',
    target: 2,
    rewardXp: 55,
    rewardJagung: 16,
  },
  {
    id: 'w_hub_1',
    period: 'weekly',
    title: 'Persinggahan Transit',
    description: 'Lewati 1 stasiun transit hub (MRI/THB/DU/KPB/JAKK).',
    metric: 'hub_trips',
    target: 1,
    rewardXp: 45,
    rewardJagung: 14,
  },
  {
    id: 'w_geprek_1',
    period: 'weekly',
    title: 'Tahan Banting',
    description: 'Selesaikan 1 perjalanan level Padat atau Geprek.',
    metric: 'geprek_trips',
    target: 1,
    rewardXp: 60,
    rewardJagung: 18,
  },
  {
    id: 'w_feed_3',
    period: 'weekly',
    title: 'Si Geprek Kenyang',
    description: 'Beri makan jagung 3 kali dalam seminggu.',
    metric: 'feeds',
    target: 3,
    rewardXp: 40,
    rewardJagung: 12,
  },
];

/** Deterministic string hash for zero-backend daily/weekly quest rotation */
function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** ISO week key (e.g., "2026-W52") computed from a YYYY-MM-DD Jakarta date */
export function getIsoWeekKey(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/** Always pick 2 distinct casual quests deterministically for the period */
export function pickQuestsForPeriod(
  pool: QuestTemplate[],
  seedKey: string,
  count = 2
): QuestTemplate[] {
  const seed = hashString(seedKey);
  const firstIdx = seed % pool.length;
  // Prefer pairing one easy core action with a second varied one
  let secondIdx = (Math.floor(seed / 7) + 1) % pool.length;
  if (secondIdx === firstIdx) {
    secondIdx = (firstIdx + 1) % pool.length;
  }
  const picks = [pool[firstIdx]];
  if (count > 1 && pool.length > 1) picks.push(pool[secondIdx]);
  return picks;
}

export const ALL_LINE_IDS: LineId[] = ['B', 'C', 'R', 'T', 'TP'];

export function getLineDisplayInfo(lineId: LineId) {
  return KRL_LINES[lineId];
}

export function getStationsForLineFilter(lineFilter: LineId | 'ALL') {
  if (lineFilter === 'ALL') return STATIONS;
  return STATIONS.filter((st) => st.lines.includes(lineFilter));
}
