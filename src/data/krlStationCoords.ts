/**
 * Bundled offline WGS-84 coordinates (lat, lng) for Jabodetabek KRL Commuter Line stations.
 * Used for 100% offline GPS-assisted geofencing (150m station radius & >= 1.2km route distance).
 */
export const KRL_STATION_COORDS: Record<string, { lat: number; lng: number }> = {
  // Lin Bogor (B)
  JAKK: { lat: -6.1376, lng: 106.8146 },
  JAY: { lat: -6.1411, lng: 106.8232 },
  MGB: { lat: -6.1498, lng: 106.827 },
  SW: { lat: -6.1605, lng: 106.8277 },
  JUA: { lat: -6.1668, lng: 106.8305 },
  GDD: { lat: -6.1859, lng: 106.8325 },
  CKI: { lat: -6.1986, lng: 106.8414 },
  MRI: { lat: -6.2099, lng: 106.8502 },
  TEB: { lat: -6.226, lng: 106.8583 },
  CW: { lat: -6.2426, lng: 106.8587 },
  DRN: { lat: -6.2554, lng: 106.8551 },
  PSMB: { lat: -6.2627, lng: 106.8518 },
  PSM: { lat: -6.2844, lng: 106.8447 },
  TNT: { lat: -6.3079, lng: 106.8389 },
  LNA: { lat: -6.3306, lng: 106.8349 },
  UP: { lat: -6.3389, lng: 106.8344 },
  UI: { lat: -6.3606, lng: 106.8318 },
  POC: { lat: -6.369, lng: 106.8322 },
  DPB: { lat: -6.3912, lng: 106.8217 },
  DP: { lat: -6.4049, lng: 106.8173 },
  CTA: { lat: -6.4488, lng: 106.8024 },
  BJD: { lat: -6.4932, lng: 106.7949 },
  CLT: { lat: -6.5305, lng: 106.8006 },
  BOO: { lat: -6.5957, lng: 106.7905 },

  // Lin Cikarang (C)
  CKR: { lat: -6.2553, lng: 107.1453 },
  TLM: { lat: -6.2546, lng: 107.1103 },
  CIT: { lat: -6.2591, lng: 107.0819 },
  TB: { lat: -6.2611, lng: 107.0566 },
  BKST: { lat: -6.2403, lng: 107.0185 },
  BKS: { lat: -6.2361, lng: 106.9993 },
  KRI: { lat: -6.2244, lng: 106.9794 },
  CUK: { lat: -6.2194, lng: 106.9522 },
  KLDB: { lat: -6.2179, lng: 106.9403 },
  BUA: { lat: -6.2156, lng: 106.9231 },
  KLD: { lat: -6.2136, lng: 106.8973 },
  JNG: { lat: -6.2152, lng: 106.8703 },
  MTR: { lat: -6.2121, lng: 106.8588 },
  SUD: { lat: -6.2024, lng: 106.8235 },
  SUDB: { lat: -6.2007, lng: 106.8189 },
  KRT: { lat: -6.2009, lng: 106.8158 },
  THB: { lat: -6.1856, lng: 106.8109 },
  DU: { lat: -6.1553, lng: 106.8014 },
  AK: { lat: -6.1445, lng: 106.8007 },
  KPB: { lat: -6.1325, lng: 106.8282 },

  // Lin Rangkasbitung (R)
  PLM: { lat: -6.2073, lng: 106.7975 },
  KBY: { lat: -6.2372, lng: 106.7825 },
  PDJ: { lat: -6.2693, lng: 106.7453 },
  JMU: { lat: -6.2889, lng: 106.7294 },
  SDM: { lat: -6.2974, lng: 106.7121 },
  RU: { lat: -6.3145, lng: 106.6763 },
  SRP: { lat: -6.3204, lng: 106.6656 },
  CSK: { lat: -6.3248, lng: 106.6413 },
  CCY: { lat: -6.3347, lng: 106.6177 },
  PRP: { lat: -6.3446, lng: 106.5698 },
  CJT: { lat: -6.3401, lng: 106.5267 },
  DAR: { lat: -6.3292, lng: 106.4892 },
  TEJ: { lat: -6.3267, lng: 106.4634 },
  TGS: { lat: -6.3237, lng: 106.4533 },
  CKY: { lat: -6.3244, lng: 106.4258 },
  MJ: { lat: -6.3324, lng: 106.397 },
  CTR: { lat: -6.3519, lng: 106.3358 },
  RK: { lat: -6.3526, lng: 106.2512 },

  // Lin Tangerang (T)
  GRG: { lat: -6.1613, lng: 106.7891 },
  PSG: { lat: -6.1604, lng: 106.7707 },
  TKO: { lat: -6.1583, lng: 106.7556 },
  BOP: { lat: -6.1597, lng: 106.7366 },
  RW: { lat: -6.1636, lng: 106.7248 },
  KDS: { lat: -6.1662, lng: 106.7038 },
  PI: { lat: -6.1712, lng: 106.6826 },
  BPR: { lat: -6.1726, lng: 106.6644 },
  TTI: { lat: -6.1749, lng: 106.6458 },
  TNG: { lat: -6.1767, lng: 106.6326 },

  // Lin Tanjung Priok (TP)
  AC: { lat: -6.1277, lng: 106.8442 },
  TPK: { lat: -6.1105, lng: 106.8814 },
};

/** Haversine distance in meters between two WGS-84 coordinates */
export function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
