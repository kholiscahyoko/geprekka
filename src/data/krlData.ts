import {
  CrowdReport,
  GeprekLevel,
  LineId,
  LineInfo,
  Station,
  StationCarGuide,
  TransferHubGuide,
} from '../types/krl';

export const GEPREK_META: Record<
  GeprekLevel,
  {
    emoji: string;
    label: string;
    shortLabel: string;
    spiceLabel: string;
    description: string;
    colorClass: string;
    barColor: string;
    textColor: string;
  }
> = {
  1: {
    emoji: '😌',
    label: 'Sepi',
    shortLabel: 'Sepi',
    spiceLabel: 'Original',
    description: 'Banyak kursi kosong, bisa duduk nyaman dan baca santai.',
    colorClass: 'text-emerald-700 dark:text-emerald-400',
    barColor: '#16A34A',
    textColor: '#15803D',
  },
  2: {
    emoji: '🙂',
    label: 'Okay',
    shortLabel: 'Okay',
    spiceLabel: 'Sedang',
    description: 'Kursi terisi, berdiri masih sangat longgar dan lega.',
    colorClass: 'text-teal-700 dark:text-teal-400',
    barColor: '#0D9488',
    textColor: '#0F766E',
  },
  3: {
    emoji: '😅',
    label: 'Ramai',
    shortLabel: 'Ramai',
    spiceLabel: 'Pedas',
    description: 'Berdiri rapat, bahu mulai bersentuhan, pegangan masih mudah dijangkau.',
    colorClass: 'text-amber-700 dark:text-amber-400',
    barColor: '#D97706',
    textColor: '#B45309',
  },
  4: {
    emoji: '🥵',
    label: 'Padat',
    shortLabel: 'Padat',
    spiceLabel: 'Extra Pedas',
    description: 'Area pintu sangat padat, perlu antisipasi 1 stasiun sebelum turun.',
    colorClass: 'text-orange-700 dark:text-orange-400',
    barColor: '#EA580C',
    textColor: '#C2410C',
  },
  5: {
    emoji: '🤯',
    label: 'Geprek',
    shortLabel: 'Geprek',
    spiceLabel: 'Sambal Iblis',
    description: 'Mode sarden penuh sesak. Simpan tas di depan dada, bersiap lebih awal di dekat pintu.',
    colorClass: 'text-red-700 dark:text-red-400',
    barColor: '#DC2626',
    textColor: '#B91C1C',
  },
};

export function getGeprekDescription(
  level: GeprekLevel,
  lineId?: LineId,
  targetStationName?: string
): string {
  if (level === 5) {
    if (targetStationName) {
      return `Mode sarden penuh sesak. Simpan tas di depan dada, siaga di dekat pintu sebelum ${targetStationName}.`;
    }
    if (lineId && KRL_LINES[lineId]) {
      return `Mode sarden penuh sesak. Simpan tas di depan dada, siaga di stasiun padat ${KRL_LINES[lineId].name}.`;
    }
  }
  return GEPREK_META[level].description;
}

export const KRL_LINES: Record<LineId, LineInfo> = {
  B: {
    id: 'B',
    name: 'Lin Bogor',
    shortName: 'Bogor',
    color: '#DC2626',
    softBg: 'bg-red-600',
    routeLabel: 'Jakarta Kota ↔ Bogor',
    terminals: ['JAKK', 'BOO'],
    baseHeadwayPeak: 5,
    baseHeadwayOffPeak: 10,
  },
  C: {
    id: 'C',
    name: 'Lin Cikarang',
    shortName: 'Cikarang',
    color: '#2563EB',
    softBg: 'bg-blue-600',
    routeLabel: 'Cikarang ↔ Kampung Bandan (via Manggarai)',
    terminals: ['CKR', 'KPB'],
    baseHeadwayPeak: 8,
    baseHeadwayOffPeak: 14,
  },
  R: {
    id: 'R',
    name: 'Lin Rangkasbitung',
    shortName: 'Rangkasbitung',
    color: '#16A34A',
    softBg: 'bg-emerald-600',
    routeLabel: 'Tanah Abang ↔ Rangkasbitung',
    terminals: ['THB', 'RK'],
    baseHeadwayPeak: 10,
    baseHeadwayOffPeak: 18,
  },
  T: {
    id: 'T',
    name: 'Lin Tangerang',
    shortName: 'Tangerang',
    color: '#92400E',
    softBg: 'bg-amber-800',
    routeLabel: 'Duri ↔ Tangerang',
    terminals: ['DU', 'TNG'],
    baseHeadwayPeak: 12,
    baseHeadwayOffPeak: 20,
  },
  TP: {
    id: 'TP',
    name: 'Lin Tanjung Priok',
    shortName: 'Tj. Priok',
    color: '#DB2777',
    softBg: 'bg-pink-600',
    routeLabel: 'Jakarta Kota ↔ Tanjung Priok',
    terminals: ['JAKK', 'TPK'],
    baseHeadwayPeak: 18,
    baseHeadwayOffPeak: 25,
  },
};

/** Ordered station sequences per line (matching Shiori Labs KCI station codes) */
export const LINE_SEQUENCES: Record<LineId, string[]> = {
  B: [
    'JAKK', 'JAY', 'MGB', 'SW', 'JUA', 'GDD', 'CKI', 'MRI',
    'TEB', 'CW', 'DRN', 'PSMB', 'PSM', 'TNT', 'LNA', 'UP',
    'UI', 'POC', 'DPB', 'DP', 'CTA', 'BJD', 'CLT', 'BOO',
  ],
  C: [
    'CKR', 'TLM', 'CIT', 'TB', 'BKST', 'BKS', 'KRI', 'CUK',
    'KLDB', 'BUA', 'KLD', 'JNG', 'MTR', 'MRI', 'SUD', 'SUDB',
    'THB', 'DU', 'AK', 'KPB',
  ],
  R: [
    'THB', 'PLM', 'KBY', 'PDJ', 'JMU', 'SDM', 'RU', 'SRP',
    'CSK', 'CC', 'JTK', 'PRP', 'CJT', 'DAR', 'TEJ', 'TGS',
    'CKY', 'MJ', 'CTR', 'RK',
  ],
  T: [
    'DU', 'GGL', 'PSG', 'TKO', 'BOI', 'RW', 'KDS', 'PI',
    'BPR', 'TTI', 'TNG',
  ],
  TP: ['JAKK', 'KPB', 'AC', 'TPK'],
};

export const STATIONS: Station[] = [
  // Bogor Line + Shared Hubs
  { id: 'JAKK', code: 'JAKK', name: 'Jakarta Kota', lines: ['B', 'TP'], isTransferHub: true, kmFromHub: { B: 0, TP: 0 }, city: 'Jakarta Barat', platformsCount: 12 },
  { id: 'JAY', code: 'JAY', name: 'Jayakarta', lines: ['B'], kmFromHub: { B: 1.5 }, city: 'Jakarta Pusat', platformsCount: 2 },
  { id: 'MGB', code: 'MGB', name: 'Mangga Besar', lines: ['B'], kmFromHub: { B: 2.5 }, city: 'Jakarta Barat', platformsCount: 2 },
  { id: 'SW', code: 'SW', name: 'Sawah Besar', lines: ['B'], kmFromHub: { B: 3.6 }, city: 'Jakarta Pusat', platformsCount: 2 },
  { id: 'JUA', code: 'JUA', name: 'Juanda', lines: ['B'], kmFromHub: { B: 4.4 }, city: 'Jakarta Pusat', platformsCount: 2 },
  { id: 'GDD', code: 'GDD', name: 'Gondangdia', lines: ['B'], kmFromHub: { B: 6.5 }, city: 'Jakarta Pusat', platformsCount: 2 },
  { id: 'CKI', code: 'CKI', name: 'Cikini', lines: ['B'], kmFromHub: { B: 8.2 }, city: 'Jakarta Pusat', platformsCount: 2 },
  { id: 'MRI', code: 'MRI', name: 'Manggarai', lines: ['B', 'C'], isTransferHub: true, kmFromHub: { B: 9.8, C: 34.3 }, city: 'Jakarta Selatan', platformsCount: 13 },
  { id: 'TEB', code: 'TEB', name: 'Tebet', lines: ['B'], kmFromHub: { B: 12.4 }, city: 'Jakarta Selatan', platformsCount: 2 },
  { id: 'CW', code: 'CW', name: 'Cawang', lines: ['B'], kmFromHub: { B: 13.8 }, city: 'Jakarta Selatan', platformsCount: 2 },
  { id: 'DRN', code: 'DRN', name: 'Duren Kalibata', lines: ['B'], kmFromHub: { B: 15.3 }, city: 'Jakarta Selatan', platformsCount: 2 },
  { id: 'PSMB', code: 'PSMB', name: 'Pasar Minggu Baru', lines: ['B'], kmFromHub: { B: 16.8 }, city: 'Jakarta Selatan', platformsCount: 2 },
  { id: 'PSM', code: 'PSM', name: 'Pasar Minggu', lines: ['B'], kmFromHub: { B: 18.5 }, city: 'Jakarta Selatan', platformsCount: 2 },
  { id: 'TNT', code: 'TNT', name: 'Tanjung Barat', lines: ['B'], kmFromHub: { B: 21.6 }, city: 'Jakarta Selatan', platformsCount: 2 },
  { id: 'LNA', code: 'LNA', name: 'Lenteng Agung', lines: ['B'], kmFromHub: { B: 24.0 }, city: 'Jakarta Selatan', platformsCount: 2 },
  { id: 'UP', code: 'UP', name: 'Universitas Pancasila', lines: ['B'], kmFromHub: { B: 25.1 }, city: 'Jakarta Selatan', platformsCount: 2 },
  { id: 'UI', code: 'UI', name: 'Universitas Indonesia', lines: ['B'], kmFromHub: { B: 27.4 }, city: 'Depok', platformsCount: 2 },
  { id: 'POC', code: 'POC', name: 'Pondok Cina', lines: ['B'], kmFromHub: { B: 28.5 }, city: 'Depok', platformsCount: 2 },
  { id: 'DPB', code: 'DPB', name: 'Depok Baru', lines: ['B'], kmFromHub: { B: 31.0 }, city: 'Depok', platformsCount: 2 },
  { id: 'DP', code: 'DP', name: 'Depok', lines: ['B'], kmFromHub: { B: 32.7 }, city: 'Depok', platformsCount: 4 },
  { id: 'CTA', code: 'CTA', name: 'Citayam', lines: ['B'], kmFromHub: { B: 37.8 }, city: 'Bogor', platformsCount: 3 },
  { id: 'BJD', code: 'BJD', name: 'Bojonggede', lines: ['B'], kmFromHub: { B: 42.9 }, city: 'Bogor', platformsCount: 2 },
  { id: 'CLT', code: 'CLT', name: 'Cilebut', lines: ['B'], kmFromHub: { B: 47.3 }, city: 'Bogor', platformsCount: 2 },
  { id: 'BOO', code: 'BOO', name: 'Bogor', lines: ['B'], kmFromHub: { B: 54.8 }, city: 'Bogor', platformsCount: 8 },

  // Cikarang Loop Line
  { id: 'CKR', code: 'CKR', name: 'Cikarang', lines: ['C'], kmFromHub: { C: 0 }, city: 'Kab. Bekasi', platformsCount: 4 },
  { id: 'TLM', code: 'TLM', name: 'Metland Telagamurni', lines: ['C'], kmFromHub: { C: 4.5 }, city: 'Kab. Bekasi', platformsCount: 2 },
  { id: 'CIT', code: 'CIT', name: 'Cibitung', lines: ['C'], kmFromHub: { C: 6.8 }, city: 'Kab. Bekasi', platformsCount: 2 },
  { id: 'TB', code: 'TB', name: 'Tambun', lines: ['C'], kmFromHub: { C: 10.2 }, city: 'Kab. Bekasi', platformsCount: 2 },
  { id: 'BKST', code: 'BKST', name: 'Bekasi Timur', lines: ['C'], kmFromHub: { C: 13.5 }, city: 'Bekasi', platformsCount: 2 },
  { id: 'BKS', code: 'BKS', name: 'Bekasi', lines: ['C'], kmFromHub: { C: 16.8 }, city: 'Bekasi', platformsCount: 6 },
  { id: 'KRI', code: 'KRI', name: 'Kranji', lines: ['C'], kmFromHub: { C: 19.3 }, city: 'Bekasi', platformsCount: 2 },
  { id: 'CUK', code: 'CUK', name: 'Cakung', lines: ['C'], kmFromHub: { C: 22.4 }, city: 'Jakarta Timur', platformsCount: 4 },
  { id: 'KLDB', code: 'KLDB', name: 'Klender Baru', lines: ['C'], kmFromHub: { C: 23.8 }, city: 'Jakarta Timur', platformsCount: 2 },
  { id: 'BUA', code: 'BUA', name: 'Buaran', lines: ['C'], kmFromHub: { C: 25.1 }, city: 'Jakarta Timur', platformsCount: 2 },
  { id: 'KLD', code: 'KLD', name: 'Klender', lines: ['C'], kmFromHub: { C: 28.4 }, city: 'Jakarta Timur', platformsCount: 2 },
  { id: 'JNG', code: 'JNG', name: 'Jatinegara', lines: ['C'], isTransferHub: true, kmFromHub: { C: 31.7 }, city: 'Jakarta Timur', platformsCount: 6 },
  { id: 'MTR', code: 'MTR', name: 'Matraman', lines: ['C'], kmFromHub: { C: 33.1 }, city: 'Jakarta Timur', platformsCount: 2 },
  { id: 'SUD', code: 'SUD', name: 'Sudirman', lines: ['C'], kmFromHub: { C: 37.5 }, city: 'Jakarta Pusat', platformsCount: 2 },
  { id: 'SUDB', code: 'SUDB', name: 'BNI City', aliases: ['Sudirman Baru', 'Karet'], accessNote: 'Sudirman Baru · Akses Gate Karet', lines: ['C'], kmFromHub: { C: 38.1 }, city: 'Jakarta Pusat', platformsCount: 2 },
  { id: 'KAT', code: 'KAT', name: 'Karet', accessNote: 'Naik/turun KRL via BNI City (akses gate Karet tetap aktif)', redirectToStationId: 'SUDB', lines: ['C'], kmFromHub: { C: 38.1 }, city: 'Jakarta Pusat', platformsCount: 2 },
  { id: 'THB', code: 'THB', name: 'Tanah Abang', lines: ['C', 'R'], isTransferHub: true, kmFromHub: { C: 40.4, R: 0 }, city: 'Jakarta Pusat', platformsCount: 6 },
  { id: 'DU', code: 'DU', name: 'Duri', lines: ['C', 'T'], isTransferHub: true, kmFromHub: { C: 44.1, T: 0 }, city: 'Jakarta Barat', platformsCount: 5 },
  { id: 'AK', code: 'AK', name: 'Angke', lines: ['C'], kmFromHub: { C: 45.4 }, city: 'Jakarta Barat', platformsCount: 2 },
  { id: 'KPB', code: 'KPB', name: 'Kampung Bandan', lines: ['C', 'TP'], isTransferHub: true, kmFromHub: { C: 49.7, TP: 1.4 }, city: 'Jakarta Utara', platformsCount: 4 },

  // Rangkasbitung Line (full sequence including Cicayur, Jatake, Cilejit, Daru, Tenjo, Cikoya, Citeras)
  { id: 'PLM', code: 'PLM', name: 'Palmerah', lines: ['R'], kmFromHub: { R: 3.2 }, city: 'Jakarta Pusat', platformsCount: 2 },
  { id: 'KBY', code: 'KBY', name: 'Kebayoran', lines: ['R'], kmFromHub: { R: 6.9 }, city: 'Jakarta Selatan', platformsCount: 2 },
  { id: 'PDJ', code: 'PDJ', name: 'Pondok Ranji', lines: ['R'], kmFromHub: { R: 13.1 }, city: 'Tangerang Selatan', platformsCount: 2 },
  { id: 'JMU', code: 'JMU', name: 'Jurang Mangu', lines: ['R'], kmFromHub: { R: 15.3 }, city: 'Tangerang Selatan', platformsCount: 2 },
  { id: 'SDM', code: 'SDM', name: 'Sudimara', lines: ['R'], kmFromHub: { R: 17.3 }, city: 'Tangerang Selatan', platformsCount: 2 },
  { id: 'RU', code: 'RU', name: 'Rawa Buntu', lines: ['R'], kmFromHub: { R: 21.8 }, city: 'Tangerang Selatan', platformsCount: 2 },
  { id: 'SRP', code: 'SRP', name: 'Serpong', lines: ['R'], kmFromHub: { R: 24.3 }, city: 'Tangerang Selatan', platformsCount: 3 },
  { id: 'CSK', code: 'CSK', name: 'Cisauk', lines: ['R'], kmFromHub: { R: 26.2 }, city: 'Kab. Tangerang', platformsCount: 2 },
  { id: 'CC', code: 'CC', name: 'Cicayur', lines: ['R'], kmFromHub: { R: 28.8 }, city: 'Kab. Tangerang', platformsCount: 2 },
  { id: 'JTK', code: 'JTK', name: 'Jatake', lines: ['R'], kmFromHub: { R: 30.2 }, city: 'Kab. Tangerang', platformsCount: 2 },
  { id: 'PRP', code: 'PRP', name: 'Parung Panjang', lines: ['R'], kmFromHub: { R: 34.4 }, city: 'Bogor', platformsCount: 4 },
  { id: 'CJT', code: 'CJT', name: 'Cilejit', lines: ['R'], kmFromHub: { R: 41.2 }, city: 'Bogor', platformsCount: 2 },
  { id: 'DAR', code: 'DAR', name: 'Daru', lines: ['R'], kmFromHub: { R: 44.1 }, city: 'Kab. Tangerang', platformsCount: 2 },
  { id: 'TEJ', code: 'TEJ', name: 'Tenjo', lines: ['R'], kmFromHub: { R: 47.7 }, city: 'Bogor', platformsCount: 2 },
  { id: 'TGS', code: 'TGS', name: 'Tigaraksa', lines: ['R'], kmFromHub: { R: 50.9 }, city: 'Kab. Tangerang', platformsCount: 2 },
  { id: 'CKY', code: 'CKY', name: 'Cikoya', lines: ['R'], kmFromHub: { R: 53.7 }, city: 'Kab. Tangerang', platformsCount: 2 },
  { id: 'MJ', code: 'MJ', name: 'Maja', lines: ['R'], kmFromHub: { R: 55.6 }, city: 'Lebak', platformsCount: 2 },
  { id: 'CTR', code: 'CTR', name: 'Citeras', lines: ['R'], kmFromHub: { R: 62.9 }, city: 'Lebak', platformsCount: 2 },
  { id: 'RK', code: 'RK', name: 'Rangkasbitung', lines: ['R'], kmFromHub: { R: 72.8 }, city: 'Lebak', platformsCount: 4 },

  // Tangerang Line
  { id: 'GGL', code: 'GGL', name: 'Grogol', lines: ['T'], kmFromHub: { T: 1.7 }, city: 'Jakarta Barat', platformsCount: 2 },
  { id: 'PSG', code: 'PSG', name: 'Pesing', lines: ['T'], kmFromHub: { T: 3.7 }, city: 'Jakarta Barat', platformsCount: 2 },
  { id: 'TKO', code: 'TKO', name: 'Taman Kota', lines: ['T'], kmFromHub: { T: 5.2 }, city: 'Jakarta Barat', platformsCount: 2 },
  { id: 'BOI', code: 'BOI', name: 'Bojong Indah', lines: ['T'], kmFromHub: { T: 7.6 }, city: 'Jakarta Barat', platformsCount: 2 },
  { id: 'RW', code: 'RW', name: 'Rawa Buaya', lines: ['T'], kmFromHub: { T: 8.8 }, city: 'Jakarta Barat', platformsCount: 2 },
  { id: 'KDS', code: 'KDS', name: 'Kalideres', lines: ['T'], kmFromHub: { T: 11.4 }, city: 'Jakarta Barat', platformsCount: 2 },
  { id: 'PI', code: 'PI', name: 'Poris', lines: ['T'], kmFromHub: { T: 13.9 }, city: 'Tangerang', platformsCount: 2 },
  { id: 'BPR', code: 'BPR', name: 'Batu Ceper', lines: ['T'], kmFromHub: { T: 15.7 }, city: 'Tangerang', platformsCount: 2 },
  { id: 'TTI', code: 'TTI', name: 'Tanah Tinggi', lines: ['T'], kmFromHub: { T: 17.6 }, city: 'Tangerang', platformsCount: 2 },
  { id: 'TNG', code: 'TNG', name: 'Tangerang', lines: ['T'], kmFromHub: { T: 19.3 }, city: 'Tangerang', platformsCount: 4 },

  // Tanjung Priok Line
  { id: 'AC', code: 'AC', name: 'Ancol', lines: ['TP'], kmFromHub: { TP: 3.5 }, city: 'Jakarta Utara', platformsCount: 2 },
  { id: 'TPK', code: 'TPK', name: 'Tanjung Priok', lines: ['TP'], kmFromHub: { TP: 8.1 }, city: 'Jakarta Utara', platformsCount: 6 },
];

export const STATION_BY_ID: Record<string, Station> = Object.fromEntries(
  STATIONS.map((s) => [s.id, s])
);

export const STATION_CAR_GUIDES: StationCarGuide[] = [
  {
    stationId: 'MRI',
    stationName: 'Manggarai',
    stationCode: 'MRI',
    directionLabel: 'Dari Bogor / Depok menuju Jakarta Kota',
    lineId: 'B',
    platformInfo: 'Peron 12–13 (Lantai 2)',
    tipHeadline: 'Naik Gerbong 3 atau 9 untuk turun paling cepat ke Lin Cikarang',
    tipBody:
      'Area tengah (Gerbong 5–7) biasanya penuh sesak oleh penumpang transit. Gerbong 3–4 dan 8–9 berhenti tepat di depan eskalator turun menuju Concourse Lantai 1 dan akses cepat Peron 6–7 (Sudirman / Tanah Abang / Bekasi).',
    optimalCarsRatio: [0.22, 0.34],
    avoidCarsRatio: [0.45, 0.62],
    facilities: [
      { relativePosition: 0.25, type: 'escalator', label: 'Eskalator Selatan', detail: 'Akses tercepat ke Peron 6–7 (Sudirman / Tanah Abang)', targetLine: 'C' },
      { relativePosition: 0.42, type: 'stairs', label: 'Tangga Tengah', detail: 'Sering macet saat 07:30–08:45 WIB, gunakan untuk arah keluar Barat' },
      { relativePosition: 0.55, type: 'elevator', label: 'Lift Prioritas', detail: 'Langsung ke Concourse Lt. 1 (prioritas lansia, ibu hamil, disabilitas)' },
      { relativePosition: 0.76, type: 'escalator', label: 'Eskalator Utara', detail: 'Alternatif lebih lega menuju Peron 6–7 & pintu keluar Timur', targetLine: 'C' },
    ],
  },
  {
    stationId: 'MRI',
    stationName: 'Manggarai',
    stationCode: 'MRI',
    directionLabel: 'Dari Bekasi / Cikarang menuju Sudirman & Tanah Abang',
    lineId: 'C',
    platformInfo: 'Peron 6–7 (Lantai 1)',
    tipHeadline: 'Gerbong 3–4 paling dekat eskalator naik ke Peron Bogor',
    tipBody:
      'Untuk transit naik ke Lin Bogor (Peron 10–13 Lt. 2), posisikan diri di Gerbong 3–4 atau 8–9 agar langsung mengarah ke eskalator naik tanpa terjebak arus penumpang keluar pintu Barat.',
    optimalCarsRatio: [0.24, 0.36],
    avoidCarsRatio: [0.5, 0.66],
    facilities: [
      { relativePosition: 0.14, type: 'gate', label: 'Pintu Keluar Barat', detail: 'Akses cepat ke Halte TransJakarta Manggarai & ojek daring' },
      { relativePosition: 0.30, type: 'escalator', label: 'Eskalator ke Lt. 2', detail: 'Langsung menuju Peron 10–11 (Bogor) & 12–13 (Jakarta Kota)', targetLine: 'B' },
      { relativePosition: 0.52, type: 'elevator', label: 'Lift Transit', detail: 'Akses vertikal Peron 6–7 ke Concourse & Lt. 2' },
      { relativePosition: 0.78, type: 'stairs', label: 'Tangga & Eskalator Timur', detail: 'Menuju Pintu Timur & jalur peron Bogor sisi utara', targetLine: 'B' },
    ],
  },
  {
    stationId: 'SUD',
    stationName: 'Sudirman',
    stationCode: 'SUD',
    directionLabel: 'Dari Manggarai menuju Tanah Abang / Duri',
    lineId: 'C',
    platformInfo: 'Peron 1 (Arah Tanah Abang)',
    tipHeadline: 'Gerbong 1–2 atau 3 langsung keluar di Terowongan Kendal & MRT',
    tipBody:
      'Pintu keluar utama Sudirman menuju Terowongan Kendal, MRT Dukuh Atas BNI, dan Halte TransJakarta berada di ujung Barat (bagian depan kereta dari Manggarai). Menghemat 3–4 menit jalan kaki di peron sempit.',
    optimalCarsRatio: [0.1, 0.26],
    avoidCarsRatio: [0.75, 0.95],
    facilities: [
      { relativePosition: 0.15, type: 'gate', label: 'Gate Kendal / MRT', detail: 'Pintu keluar utama ke Terowongan Kendal, MRT Dukuh Atas & LRT' },
      { relativePosition: 0.45, type: 'stairs', label: 'JPO Sudirman', detail: 'Menuju arah Jalan Blora & peron seberang (arah Manggarai)' },
      { relativePosition: 0.85, type: 'gate', label: 'Gate Timur (BNI)', detail: 'Akses lebih sepi menuju Jl. Tanjung Karang & perkantoran Jl. Sudirman' },
    ],
  },
  {
    stationId: 'THB',
    stationName: 'Tanah Abang',
    stationCode: 'THB',
    directionLabel: 'Dari Manggarai / Sudirman menuju Duri (Transit Rangkasbitung)',
    lineId: 'C',
    platformInfo: 'Peron 2–3',
    tipHeadline: 'Gerbong 4–5 sejajar JPO transit ke Peron 5–6 Lin Rangkasbitung',
    tipBody:
      'Jika ingin mengejar kereta Serpong/Parung Panjang di Peron 5–6, pilih Gerbong 4–5 untuk langsung naik ke eskalator JPO tengah. Hindari gerbong ujung jika mengejar koneksi ketat di bawah 5 menit.',
    optimalCarsRatio: [0.35, 0.50],
    avoidCarsRatio: [0.08, 0.20],
    facilities: [
      { relativePosition: 0.22, type: 'stairs', label: 'Tangga Selatan', detail: 'Akses keluar arah Jl. Jatibaru & TransJakarta' },
      { relativePosition: 0.44, type: 'transfer', label: 'Eskalator JPO Rangkas', detail: 'Penyeberangan utama ke Peron 5–6 Lin Rangkasbitung', targetLine: 'R' },
      { relativePosition: 0.68, type: 'gate', label: 'Akses JPM Pasar', detail: 'Terhubung ke Skybridge Pasar Tanah Abang & JakLingko' },
    ],
  },
  {
    stationId: 'DU',
    stationName: 'Duri',
    stationCode: 'DU',
    directionLabel: 'Dari Tanah Abang menuju Kampung Bandan (Transit Tangerang)',
    lineId: 'C',
    platformInfo: 'Peron 1–2',
    tipHeadline: 'Gerbong 3–4 dan 8–9 sejajar eskalator menuju Peron 5 Tangerang',
    tipBody:
      'Peron Duri sangat ramai pada jam pulang (17:00–19:30 WIB). Turun di Gerbong 3–4 memberi jarak terpendek ke tangga penyeberangan menuju Peron 5 Lin Tangerang dan KA Bandara.',
    optimalCarsRatio: [0.25, 0.40],
    avoidCarsRatio: [0.55, 0.72],
    facilities: [
      { relativePosition: 0.30, type: 'transfer', label: 'Tangga Selatan Peron 5', detail: 'Akses paling langsung ke Peron 5 Lin Tangerang', targetLine: 'T' },
      { relativePosition: 0.52, type: 'escalator', label: 'Eskalator Hall Transit', detail: 'Menuju hall lantai atas & KA Bandara Soekarno-Hatta' },
      { relativePosition: 0.80, type: 'gate', label: 'Pintu Keluar Duri', detail: 'Tap-out menuju Jl. Duri Utara & area parkir motor' },
    ],
  },
  {
    stationId: 'JAKK',
    stationName: 'Jakarta Kota',
    stationCode: 'JAKK',
    directionLabel: 'Dari Bogor / Manggarai menuju Jakarta Kota (Terminus)',
    lineId: 'B',
    platformInfo: 'Peron 7–11 (Ujung Rel)',
    tipHeadline: 'Gerbong 1–2 keluar paling depan ke Hall Utama & Halte TransJakarta',
    tipBody:
      'Karena Jakarta Kota adalah stasiun ujung (terminus), penumpang di gerbong paling depan (Gerbong 1 KKW / Gerbong 2 umum) langsung melangkah ke deretan gate tap-out utama dan underpass TransJakarta Koridor 1.',
    optimalCarsRatio: [0.08, 0.22],
    avoidCarsRatio: [0.80, 0.96],
    facilities: [
      { relativePosition: 0.12, type: 'gate', label: 'Hall Utama & Gate Barat', detail: 'Langsung ke Underpass TransJakarta Koridor 1 & Kota Tua' },
      { relativePosition: 0.32, type: 'transfer', label: 'Akses Peron Tj. Priok', detail: 'Berjalan sejajar hall menuju Peron 5–6 Lin Tanjung Priok', targetLine: 'TP' },
      { relativePosition: 0.60, type: 'gate', label: 'Pintu Keluar Selatan', detail: 'Alternatif lebih sepi menuju kawasan Glodok & Bank Mandiri' },
    ],
  },
  {
    stationId: 'TEB',
    stationName: 'Tebet',
    stationCode: 'TEB',
    directionLabel: 'Dari Bogor / Depok menuju Jakarta Kota',
    lineId: 'B',
    platformInfo: 'Peron 1 (Arah Manggarai)',
    tipHeadline: 'Gerbong 6–8 langsung di depan Gate Utama & TransJakarta Tebet',
    tipBody:
      'Gate utama Stasiun Tebet (integrasi bus TransJakarta 6C/6D arah Kuningan & Rasuna Said) berada di sisi tengah-belakang peron arah Jakarta Kota.',
    optimalCarsRatio: [0.55, 0.72],
    avoidCarsRatio: [0.08, 0.22],
    facilities: [
      { relativePosition: 0.28, type: 'stairs', label: 'Underpass Penyeberangan', detail: 'Menyeberang ke Peron 2 arah Depok/Bogor' },
      { relativePosition: 0.64, type: 'gate', label: 'Gate Utama & Plaza TJ', detail: 'Akses langsung shelter TransJakarta arah Kuningan & SCBD' },
    ],
  },
];

const STATION_CAR_GUIDE_ID_SET = new Set(
  STATION_CAR_GUIDES.map((g) => g.stationId.trim().toUpperCase())
);

export function hasStationCarGuide(stationId?: string | null): boolean {
  if (!stationId) return false;
  const normalized = stationId.replace(/^KCI-/i, '').trim().toUpperCase();
  return STATION_CAR_GUIDE_ID_SET.has(normalized);
}

export const TRANSFER_HUB_GUIDES: TransferHubGuide[] = [
  {
    hubId: 'MRI',
    hubName: 'Manggarai',
    hubCode: 'MRI',
    fromLine: 'B',
    toLine: 'C',
    arrivalPlatform: 'Peron 12–13',
    arrivalFloor: 'Lantai 2',
    departurePlatform: 'Peron 6–7',
    departureFloor: 'Lantai 1',
    walkMinutesNormal: 4,
    walkMinutesPeak: 7,
    recommendedCarText: 'Gerbong 3 atau 9 (SF 12) agar tepat di depan eskalator turun',
    survivalNote:
      'Hindari tangga tengah di jam 07:15–08:45 WIB karena bottleneck dua arah. Jika eskalator Selatan antre panjang, jalan 20 meter ke Eskalator Utara.',
  },
  {
    hubId: 'MRI',
    hubName: 'Manggarai',
    hubCode: 'MRI',
    fromLine: 'C',
    toLine: 'B',
    arrivalPlatform: 'Peron 6–7',
    arrivalFloor: 'Lantai 1',
    departurePlatform: 'Peron 10–13',
    departureFloor: 'Lantai 2',
    walkMinutesNormal: 4,
    walkMinutesPeak: 7,
    recommendedCarText: 'Gerbong 3–4 (dekat eskalator naik ke Peron 10–11 arah Bogor)',
    survivalNote:
      'Cek papan indikator sebelum naik: Peron 10–11 untuk arah Depok/Bogor, Peron 12–13 untuk arah Gondangdia/Jakarta Kota.',
  },
  {
    hubId: 'THB',
    hubName: 'Tanah Abang',
    hubCode: 'THB',
    fromLine: 'C',
    toLine: 'R',
    arrivalPlatform: 'Peron 2–3',
    arrivalFloor: 'Lantai Dasar',
    departurePlatform: 'Peron 5–6',
    departureFloor: 'Lantai Dasar (via JPO)',
    walkMinutesNormal: 3,
    walkMinutesPeak: 6,
    recommendedCarText: 'Gerbong 4–5 sejajar eskalator JPO penyeberangan',
    survivalNote:
      'Pada jam pulang 17:00–19:30 WIB, kereta Rangkasbitung di Peron 5–6 mulai terisi 8 menit sebelum berangkat. Sisakan margin minimal 6 menit.',
  },
  {
    hubId: 'THB',
    hubName: 'Tanah Abang',
    hubCode: 'THB',
    fromLine: 'R',
    toLine: 'C',
    arrivalPlatform: 'Peron 5–6',
    arrivalFloor: 'Lantai Dasar',
    departurePlatform: 'Peron 2–3',
    departureFloor: 'Lantai Dasar (via JPO)',
    walkMinutesNormal: 3,
    walkMinutesPeak: 6,
    recommendedCarText: 'Gerbong 5–6 untuk langsung naik JPO menuju arah Sudirman/Manggarai',
    survivalNote:
      'Perhatikan tujuan akhir kereta di Peron 2: pilih yang via Manggarai jika hendak ke Sudirman, bukan yang memutar via Pasar Senen.',
  },
  {
    hubId: 'DU',
    hubName: 'Duri',
    hubCode: 'DU',
    fromLine: 'C',
    toLine: 'T',
    arrivalPlatform: 'Peron 1–2',
    arrivalFloor: 'Lantai Dasar',
    departurePlatform: 'Peron 5',
    departureFloor: 'Lantai Dasar (via Hall)',
    walkMinutesNormal: 3,
    walkMinutesPeak: 5,
    recommendedCarText: 'Gerbong 3–4 dekat tangga Selatan langsung ke Peron 5',
    survivalNote:
      'Antrean Peron 5 cepat mengular saat headway 15 menit. Jika margin transfer di bawah 4 menit, jangan memaksakan lari di tangga.',
  },
  {
    hubId: 'DU',
    hubName: 'Duri',
    hubCode: 'DU',
    fromLine: 'T',
    toLine: 'C',
    arrivalPlatform: 'Peron 5',
    arrivalFloor: 'Lantai Dasar',
    departurePlatform: 'Peron 1–2',
    departureFloor: 'Lantai Dasar (via Hall)',
    walkMinutesNormal: 3,
    walkMinutesPeak: 5,
    recommendedCarText: 'Gerbong 3–4 (bagian depan menuju ujung rel Duri)',
    survivalNote:
      'Dari Peron 5 naik ke hall penyeberangan: Peron 1 untuk arah Tanah Abang/Sudirman/Manggarai, Peron 2 untuk arah Kampung Bandan.',
  },
  {
    hubId: 'JAKK',
    hubName: 'Jakarta Kota',
    hubCode: 'JAKK',
    fromLine: 'B',
    toLine: 'TP',
    arrivalPlatform: 'Peron 8–10',
    arrivalFloor: 'Lantai Dasar',
    departurePlatform: 'Peron 5–6',
    departureFloor: 'Lantai Dasar (Sejajar)',
    walkMinutesNormal: 3,
    walkMinutesPeak: 4,
    recommendedCarText: 'Gerbong 1–2 paling depan agar langsung masuk concourse utama',
    survivalNote:
      'Transit datar tanpa tangga! Berjalan ke sisi kanan hall menuju Peron 5–6 arah Tanjung Priok.',
  },
  {
    hubId: 'JAKK',
    hubName: 'Jakarta Kota',
    hubCode: 'JAKK',
    fromLine: 'TP',
    toLine: 'B',
    arrivalPlatform: 'Peron 5–6',
    arrivalFloor: 'Lantai Dasar',
    departurePlatform: 'Peron 8–10',
    departureFloor: 'Lantai Dasar (Sejajar)',
    walkMinutesNormal: 3,
    walkMinutesPeak: 4,
    recommendedCarText: 'Gerbong 1–2 paling depan dekat hall ujung rel',
    survivalNote:
      'Transit datar lewat concourse utama menuju Peron 8–10. Kereta Bogor tersedia setiap 5–10 menit saat jam kerja.',
  },
  {
    hubId: 'KPB',
    hubName: 'Kampung Bandan',
    hubCode: 'KPB',
    fromLine: 'C',
    toLine: 'TP',
    arrivalPlatform: 'Peron Atas (6–7)',
    arrivalFloor: 'Lantai Atas',
    departurePlatform: 'Peron Bawah (3–4)',
    departureFloor: 'Lantai Bawah',
    walkMinutesNormal: 4,
    walkMinutesPeak: 6,
    recommendedCarText: 'Gerbong tengah (Gerbong 4–6) dekat tangga penghubung lintas tingkat',
    survivalNote:
      'Stasiun Kampung Bandan bertingkat silang. Ikuti petunjuk turun menuju peron bawah untuk relasi Tanjung Priok.',
  },
  {
    hubId: 'KPB',
    hubName: 'Kampung Bandan',
    hubCode: 'KPB',
    fromLine: 'TP',
    toLine: 'C',
    arrivalPlatform: 'Peron Bawah (3–4)',
    arrivalFloor: 'Lantai Bawah',
    departurePlatform: 'Peron Atas (6–7)',
    departureFloor: 'Lantai Atas',
    walkMinutesNormal: 4,
    walkMinutesPeak: 6,
    recommendedCarText: 'Gerbong tengah dekat akses tangga naik ke peron atas',
    survivalNote:
      'Naik ke peron atas untuk Lin Cikarang: cek papan arah apakah menuju Angke/Duri/Tanah Abang atau Pasar Senen/Bekasi.',
  },
];

export const INITIAL_CROWD_REPORTS: CrowdReport[] = [
  {
    id: 'rep-1',
    kaNumber: 'KA 1145',
    lineId: 'B',
    stationId: 'DPB',
    stationName: 'Depok Baru',
    destinationName: 'Jakarta Kota',
    geprekLevel: 4,
    tags: ['AC Dingin', 'Pintu Padat'],
    note: 'Gerbong 4 masih bisa masuk agak dalam, AC dingin mantap. Area pintu sudah penuh dari Depok Lama.',
    carNumber: 4,
    timestampMs: Date.now() - 3 * 60 * 1000,
    minutesAgo: 3,
    helpfulCount: 14,
  },
  {
    id: 'rep-2',
    kaNumber: 'KA 5032',
    lineId: 'C',
    stationId: 'MRI',
    stationName: 'Manggarai',
    destinationName: 'Kampung Bandan',
    geprekLevel: 5,
    tags: ['Tertahan Sinyal', 'Antre Peron Panjang'],
    note: 'Tertahan sinyal masuk Manggarai sekitar 4 menit. Eskalator Selatan Peron 12 antre sampai depan gerbong 4.',
    carNumber: 6,
    timestampMs: Date.now() - 6 * 60 * 1000,
    minutesAgo: 6,
    helpfulCount: 23,
  },
  {
    id: 'rep-3',
    kaNumber: 'KA 1672',
    lineId: 'R',
    stationId: 'SRP',
    stationName: 'Serpong',
    destinationName: 'Tanah Abang',
    geprekLevel: 3,
    tags: ['AC Dingin', 'Gerbong Tengah Kosong'],
    note: 'Rangkaian 10 SF, Gerbong 5 dan 6 masih longgar untuk berdiri. Baru mulai padat biasanya di Jurang Mangu.',
    carNumber: 5,
    timestampMs: Date.now() - 11 * 60 * 1000,
    minutesAgo: 11,
    helpfulCount: 9,
  },
  {
    id: 'rep-4',
    kaNumber: 'KA 4028',
    lineId: 'C',
    stationId: 'BKS',
    stationName: 'Bekasi',
    destinationName: 'Angke',
    geprekLevel: 4,
    tags: ['AC Panas', 'Pintu Padat'],
    note: 'Gerbong 3 AC agak kurang terasa dingin. Kalau bisa geser ke Gerbong 2 atau 4.',
    carNumber: 3,
    timestampMs: Date.now() - 15 * 60 * 1000,
    minutesAgo: 15,
    helpfulCount: 11,
  },
  {
    id: 'rep-5',
    kaNumber: 'KA 1918',
    lineId: 'T',
    stationId: 'TNG',
    stationName: 'Tangerang',
    destinationName: 'Duri',
    geprekLevel: 2,
    tags: ['Lancar Jaya', 'AC Dingin'],
    note: 'Berangkat tepat waktu dari Tangerang, sampai Kalideres masih nyaman berdiri.',
    carNumber: 7,
    timestampMs: Date.now() - 19 * 60 * 1000,
    minutesAgo: 19,
    helpfulCount: 6,
  },
];
