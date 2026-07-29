/**
 * WGS-84 ↔ GCJ-02 coordinate transforms for Amap integration.
 *
 * TREK stores coordinates in WGS-84 internally. Amap APIs and the JS map use
 * GCJ-02 (火星坐标). Convert at provider boundaries only — never persist GCJ-02.
 */

const PI = Math.PI;
const A = 6378245.0;
const EE = 0.00669342162296594323;

/** Rough mainland-China bounding box — outside this GCJ-02 offset is negligible. */
export function isInChinaBbox(lat: number, lng: number): boolean {
  return lng >= 72.004 && lng <= 137.8347 && lat >= 0.8293 && lat <= 55.8271;
}

function outOfChina(lat: number, lng: number): boolean {
  return !isInChinaBbox(lat, lng);
}

function transformLat(x: number, y: number): number {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0;
  ret += (20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0 / 3.0;
  ret += (160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0 / 3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0;
  ret += (20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0 / 3.0;
  ret += (150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0 / 3.0;
  return ret;
}

/** WGS-84 → GCJ-02 (for outbound Amap API calls and JS map display). */
export function wgs84ToGcj02(lat: number, lng: number): { lat: number; lng: number } {
  const latN = Number(lat);
  const lngN = Number(lng);
  if (!Number.isFinite(latN) || !Number.isFinite(lngN)) return { lat: latN, lng: lngN };
  if (outOfChina(latN, lngN)) return { lat: latN, lng: lngN };
  let dLat = transformLat(lngN - 105.0, latN - 35.0);
  let dLng = transformLng(lngN - 105.0, latN - 35.0);
  const radLat = (latN / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI);
  dLng = (dLng * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI);
  return { lat: latN + dLat, lng: lngN + dLng };
}

/** GCJ-02 → WGS-84 (for inbound Amap API responses before storage). */
export function gcj02ToWgs84(lat: number, lng: number): { lat: number; lng: number } {
  if (outOfChina(lat, lng)) return { lat, lng };
  const gcj = wgs84ToGcj02(lat, lng);
  return { lat: lat * 2 - gcj.lat, lng: lng * 2 - gcj.lng };
}

/** Format `lng,lat` string for Amap REST APIs (GCJ-02). */
export function formatAmapLocation(lat: number, lng: number): string {
  const gcj = wgs84ToGcj02(lat, lng);
  return `${gcj.lng},${gcj.lat}`;
}

/** Parse Amap `location` field (`lng,lat` in GCJ-02) to WGS-84. */
export function parseAmapLocation(location: string): { lat: number; lng: number } | null {
  const parts = location.split(',');
  if (parts.length !== 2) return null;
  const lng = parseFloat(parts[0]);
  const lat = parseFloat(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return gcj02ToWgs84(lat, lng);
}

/** True when lat/lng are finite numbers and not the Null-Island (0,0) footgun. */
export function hasValidCoords(lat: unknown, lng: unknown): boolean {
  if (lat == null || lng == null || lat === '' || lng === '') return false;
  const latN = Number(lat);
  const lngN = Number(lng);
  if (!Number.isFinite(latN) || !Number.isFinite(lngN)) return false;
  if (latN === 0 && lngN === 0) return false;
  return true;
}

export type GeocodeCandidate = {
  name?: string | null;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  osm_id?: string | null;
  google_place_id?: string | null;
  google_ftid?: string | null;
};

/**
 * Pick the best search hit for a place that needs coordinates.
 * Prefers house-number address match, then exact name, then first valid coords.
 */
export function pickBestGeocodeHit<T extends GeocodeCandidate>(
  places: T[],
  name?: string | null,
  address?: string | null,
): T | null {
  const withCoords = places.filter((p) => hasValidCoords(p.lat, p.lng));
  if (!withCoords.length) return null;

  const addr = (address || '').replace(/\s/g, '');
  const house = addr.match(/(\d+)\s*号/) || addr.match(/(?:大道|路|街|巷)(\d+)/);
  if (house) {
    const num = house[1];
    const byHouse = withCoords.find((p) => {
      const a = (p.address || '').replace(/\s/g, '');
      return a.includes(`${num}号`) || a.includes(num);
    });
    if (byHouse) return byHouse;
  }

  const nameL = (name || '').trim().toLowerCase();
  if (nameL) {
    const exact = withCoords.find((p) => (p.name || '').trim().toLowerCase() === nameL);
    if (exact) return exact;
    const partial = withCoords.find((p) => {
      const n = (p.name || '').trim().toLowerCase();
      return n.includes(nameL) || nameL.includes(n);
    });
    if (partial) return partial;
  }

  return withCoords[0];
}
