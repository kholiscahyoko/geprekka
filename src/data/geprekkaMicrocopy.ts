import { GeprekLevel } from '../types/krl';
import type { SiGeprekSpriteState } from '../utils/petStateResolver';

export interface StateMicrocopyEntry {
  title: string;
  quips: string[];
  actionHint: string;
}

/**
 * GEPREKKA — Kamus Mikrokopi Bahasa Indonesia (Jabodetabek KRL Commuter Tone)
 * Prinsip: Ringkas, jenaka, akrab dengan keseharian anak kereta ("anker"),
 * tapi tetap cepat dibaca dan tidak pernah menghalangi info jam/peron penting.
 */
export const SI_GEPREK_STATE_COPY: Record<SiGeprekSpriteState, StateMicrocopyEntry> = {
  TRANSIT_01_MANGGARAI: {
    title: 'Mode Pejuang Manggarai',
    actionHint: 'Siap pindah peron & cek jalur eskalator',
    quips: [
      'Ikat kepala merah terpasang! Siap estafet eskalator Manggarai, jangan salah naik peron!',
      'Sebentar lagi Manggarai! Kencangkan tali sepatu, posisi dekat pintu sekarang.',
      'Arena utama anker Jabodetabek di depan mata! Taruh tas di depan, gas pindah peron.',
      'Manggarai memanggil! Ikuti arus rapi ke peron atas/bawah biar tidak ketinggalan sambungan.',
    ],
  },
  TRANSIT_02_TANAH_ABANG: {
    title: 'Lincah di Tanah Abang',
    actionHint: 'Waspada peron padat & arus penumpang',
    quips: [
      'Tanah Abang di depan! Mode selip lincah menghindari karung grosir & antrean tangga.',
      'Siap-siap transit Tanah Abang! Perhatikan papan jalur Rangkasbitung ↔ Cikarang.',
      'Jaga keseimbangan di Tanah Abang, melangkah mantap tapi tetap santun di peron!',
      'Peron Tanah Abang selalu ramai — peluk tas di depan, langsung cari tangga terdekat.',
    ],
  },
  TRANSIT_03_DURI: {
    title: 'Lompat Peron Duri',
    actionHint: 'Cek jadwal singkat ke Peron 5 / Loop',
    quips: [
      'Transit Duri! Cek jam, lompat rapi antara Lintas Tangerang dan Cikarang tanpa drama.',
      'Duri sudah dekat! Siapkan kaki gesit biar langsung dapat posisi nyaman di kereta lanjut.',
      'Waktunya oper cepat di Duri! Pastikan arah Cikarang via Manggarai atau via Pasar Senen.',
    ],
  },
  TRANSIT_04_KAMPUNG_BANDAN: {
    title: 'Cek Peron Atas / Bawah',
    actionHint: 'Pastikan papan arah peron sebelum turun',
    quips: [
      'Kampung Bandan / Jakarta Kota di depan! Cek papan peron atas-bawah biar tidak muter dua kali.',
      'Jangan bingung arah kompas — baca petunjuk peron Tanjung Priok / Loop dulu sebelum melangkah.',
      'Simpul utara Jakarta! Pastikan arah kereta lanjutan sesuai tujuanmu hari ini.',
    ],
  },
  TRANSIT_05_ARRIVED: {
    title: 'Tiba! Siap Tap-Out',
    actionHint: 'Siapkan KMT / kartu uang elektronik di gate hijau',
    quips: [
      'Hore, sampai tujuan! Siapkan kartu KMT, tap-out mulus di gate hijau. Semangat beraktivitas!',
      'Misi perjalanan tuntas! Jangan lupa cek barang bawaan sebelum melangkah keluar pintu.',
      'Tap-out rapi, hati lega! Terima kasih sudah bertahan di KRL hari ini.',
    ],
  },
  STATUS_HURRY_UP: {
    title: 'Berangkat < 4 Menit!',
    actionHint: 'Segera menuju peron & siapkan kartu',
    quips: [
      'Kereta hampir masuk peron! Kencangkan langkah, jangan sampai sepatu ketinggalan sebelah!',
      'Tinggal hitungan menit! Siapkan KMT dari sekarang biar tidak macet di gate tap-in.',
      'Ayo gesit! KRL terdekat sudah mendekat — tetap utamakan keselamatan saat naik peron.',
    ],
  },
  STATUS_LONG_WAIT: {
    title: 'Jeda Kereta > 15 Menit',
    actionHint: 'Tunggu santai di belakang garis kuning',
    quips: [
      'Headway agak panjang. Duduk santai dulu di belakang garis kuning sambil ngemil gorengan.',
      'Masih cukup waktu buat tarik napas, balas chat, atau cek gerbong paling adem.',
      'Sabar ya, kereta berikutnya butuh jeda >15 menit. Si Geprek temani nunggu di peron.',
    ],
  },
  STATUS_LAST_TRAIN: {
    title: 'Kereta Terakhir Malam Ini!',
    actionHint: 'Pantau peron — jangan sampai tertinggal',
    quips: [
      'Lentera menyala! Ini KRL pamungkas malam ini — pastikan sudah di peron sebelum pintu tutup.',
      'Awas kereta terakhir! Jangan lengah main ponsel di peron, fokus dengar pengumuman petugas.',
      'Misi pulang malam: kejar KRL terakhir biar tidak kehabisan kereta menuju rumah.',
    ],
  },
  DENSITY_1_SEPI: {
    title: 'Sepi',
    actionHint: 'Gerbong lengang, peluang duduk sangat tinggi',
    quips: [
      'Gerbong adem dan lengang! Enak banget buat duduk santai sambil nyeruput es teh plastik.',
      'Sepi banget — kursi masih banyak kosong, berasa naik kereta pribadi!',
      'Suasana tenang, AC berasa maksimal. Nikmati perjalanan KRL paling damai hari ini.',
    ],
  },
  DENSITY_2_LONGGAR: {
    title: 'Okay',
    actionHint: 'Masih ada kursi kosong atau berdiri lega',
    quips: [
      'Masih okay dan nyaman! Bisa duduk atau berdiri santai tanpa senggol-senggolan.',
      'Kondisi gerbong bersahabat — geser sedikit ke tengah biasanya masih dapat kursi kosong.',
      'Kondisi okay: perjalanan lancar, bahu aman, mood tetap terjaga.',
    ],
  },
  DENSITY_3_SEDANG: {
    title: 'Ramai',
    actionHint: 'Tas taruh depan & pegang handgrip',
    quips: [
      'Sudah mulai ramai! Taruh tas di depan dada, pegang handgrip, dan geser ke tengah gerbong.',
      'Ramai tapi masih terkendali — ayunan kereta jadi latihan keseimbangan gratis.',
      'Kondisi ramai: hindari berdiri persis di depan pintu biar arus naik-turun tetap lancar.',
    ],
  },
  DENSITY_4_PADAT: {
    title: 'Padat',
    actionHint: 'Pilih gerbong tengah (4–7) agar lebih lega',
    quips: [
      'Mulai padat! Rapatkan siku, peluk tas di depan, dan pasang kuda-kuda yang stabil.',
      'Bulu mulai merinding kena jam sibuk! Coba incar gerbong tengah biar tidak terlalu terhimpit.',
      'Kondisi padat: siap-siap geser ke arah pintu 2 stasiun sebelum stasiun tujuanmu.',
    ],
  },
  DENSITY_5_GEPREK: {
    title: 'Geprek',
    actionHint: 'Mode bertahan hidup — tas depan & siap turun awal',
    quips: [
      'Mode geprek maksimal! Nempel kaca pintu sambil tahan napas — tetap semangat anker!',
      'Kondisi geprek! Sabar, tarik napas pelan, bonus +20 XP Geprek Survivor menanti saat tap-out.',
      'Sambal level dewa! Jaga barang berharga di depan dada dan pasang aba-aba turun lebih awal.',
    ],
  },
  PET_SLEEP_OFF_HOURS: {
    title: 'Tidur di Dipo (00:00–04:00)',
    actionHint: 'Operasional KRL mulai lagi pukul 04:15 WIB',
    quips: [
      'KRL sedang istirahat di dipo (00:00–04:00 WIB). Si Geprek tidur dulu isi tenaga buat besok!',
      'Zzz... gerbong sudah masuk kandang. Istirahat juga ya, besok kita berjuang lagi.',
      'Stasiun lagi sepi gulita — operasional KRL perdana dimulai kembali sekitar 04:15 WIB.',
    ],
  },
};

export const SI_GEPREK_POKE_QUIPS: string[] = [
  'Kukuruyuk! Eh jangan digeprek dulu, belum juga masuk peron Manggarai!',
  'Aduh empuk! Sabar bos, keretanya lagi meluncur ke stasiunmu nih.',
  'Cek saldo KMT dulu ya sebelum tap-in, jangan sampai merah di gate!',
  'Ingat aturan emas anker: tas taruh depan, biar gerbong makin lega.',
  'Siap tempur jam sibuk! Tekan lagi kalau butuh semangat ekstra.',
  'Bulu Si Geprek anti-kusut meski naik KRL jam 07:30 pagi!',
  'Kalau buru-buru transit, jangan lupa lihat papan peron sebelum lari ya.',
  'Semangat komuter! Satu perjalanan lagi makin dekat naik level.',
];

export const SI_GEPREK_FEED_QUIPS: string[] = [
  'Nyam! Jagung pedas mantap — tenaga balik +10 XP!',
  'Kriuk kriuk! Sambal ekstra bikin Si Geprek makin tahan banting di KRL!',
  'Makasih jagungnya! Siap sprint estafet di eskalator Manggarai!',
  'Enak banget! Kalau kenyang ≥80%, tiap perjalanan dapat bonus +10% XP lho.',
  'Pedasnya pas! Mood naik, bulu kinclong, siap temani perjalanan berikutnya.',
  'Mantap bos! Stok energi aman buat hadapi jam pulang kantor.',
];

export function getWibTimeGreeting(minutesWib: number): string {
  const norm = ((Math.floor(minutesWib) % 1440) + 1440) % 1440;
  if (norm < 4 * 60) return 'Selamat istirahat, pejuang KRL';
  if (norm < 9 * 60 + 30) return 'Selamat pagi, semangat berangkat!';
  if (norm < 14 * 60 + 30) return 'Siang santai, semoga dapat kursi';
  if (norm < 16 * 60 + 30) return 'Sore! Siap-siap hadapi jam pulang';
  if (norm < 20 * 60 + 30) return 'Selamat pulang, hati-hati di peron';
  return 'Malam! Pantau jadwal KRL terakhir';
}

export function pickStateQuip(state: SiGeprekSpriteState, seed = 0): string {
  const entry = SI_GEPREK_STATE_COPY[state];
  const idx = Math.abs(seed) % entry.quips.length;
  return entry.quips[idx];
}

export const ECONOMY_COPY = {
  feedEmpty:
    'Stok jagung habis! Selesaikan perjalanan KRL (Check-In & Tap Out) untuk panen jagung baru.',
  feedSuccess: 'Nyam! +10 XP & rasa kenyang naik +15%.',
  gpsFallback: (reason?: string) =>
    `${reason ?? 'Sinyal GPS tertutup beton stasiun / di luar radius 150m.'} Pakai Check-In Jadwal (60%) saja biar tetap dapat XP.`,
  checkInGpsStarted:
    'Check-In GPS terverifikasi (Hadiah 100%) aktif! Jangan lupa Tap Out setibanya di stasiun tujuan.',
  checkInScheduleStarted:
    'Check-In Jadwal (Hadiah 60%) aktif — tombol Tap Out otomatis terbuka 3 menit sebelum estimasi tiba.',
  dailyCapReached: (cap: number) =>
    `Kuota hadiah harian (${cap}/${cap} trip) sudah penuh hari ini. Istirahat dulu, lanjut panen besok!`,
  cooldownActive: (remainMin: number) =>
    `Jeda antar-perjalanan aktif — tunggu ${remainMin} menit lagi sebelum Check-In berikutnya.`,
  monotonicLocked: (remainMin: number) =>
    `Tap Out belum terbuka — jam perjalanan butuh ±${remainMin} menit lagi sesuai estimasi jadwal.`,
  duplicateReward: 'Hadiah untuk sesi perjalanan ini sudah pernah diklaim sebelumnya.',
  shopNotEnoughJagung: (price: number) =>
    `Jagung belum cukup (butuh ${price} jagung). Tambah lewat Check-In perjalanan KRL!`,
  shopLockedNonPurchase:
    'Item ini eksklusif — buka otomatis lewat kenaikan Level atau Mastery stasiun transit.',
  shopBought: (itemName: string) =>
    `${itemName} berhasil dibeli & langsung dipakai Si Geprek!`,
  tapOutSuccess: (params: {
    xpAwarded: number;
    jagungAwarded: number;
    densityLevel: GeprekLevel;
    leveledUpTo?: number;
    newRankTitle?: string;
    newlyUnlockedNames: string[];
    isWeekendFreeze?: boolean;
  }): string => {
    const parts: string[] = [
      `Tap Out mulus! +${params.xpAwarded} XP & +${params.jagungAwarded} Jagung.`,
    ];
    if (params.densityLevel === 5) {
      parts.push('Bonus Geprek Survivor Lv.5!');
    }
    if (params.leveledUpTo && params.newRankTitle) {
      parts.push(`Naik Lv.${params.leveledUpTo} (${params.newRankTitle})!`);
    }
    if (params.newlyUnlockedNames.length > 0) {
      parts.push(`Terbuka: ${params.newlyUnlockedNames.join(', ')}!`);
    } else if (params.isWeekendFreeze) {
      parts.push('Streak hari kerja aman (freeze akhir pekan).');
    }
    return parts.join(' ');
  },
};
