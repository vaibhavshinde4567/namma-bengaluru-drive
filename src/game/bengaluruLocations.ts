import type { MissionId } from './types';

export interface BengaluruDistrictPoint {
  id: string;
  name: string;
  kannadaName: string;
  lat: number;
  lng: number;
  missionId: MissionId;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  zoneLabel: string;
  summary: string;
  pinColor: string;
  glyph: string;
}

export const BENGALURU_CENTER = { lat: 12.9716, lng: 77.5946 };

export const BENGALURU_BOUNDS = {
  north: 13.15,
  south: 12.78,
  east: 77.82,
  west: 77.44,
};

export const BENGALURU_DISTRICTS: BengaluruDistrictPoint[] = [
  {
    id: 'vidhana-soudha',
    name: 'Vidhana Soudha & Cubbon Park',
    kannadaName: 'ವಿಧಾನ ಸೌಧ · ಕಬ್ಬನ್ ಪಾರ್ಕ್',
    lat: 12.9796,
    lng: 77.5912,
    missionId: 'free-roam',
    spawnX: -224.2,
    spawnZ: 95,
    spawnYaw: 0,
    zoneLabel: 'Vidhana Soudha & Cubbon Park',
    summary: 'Neo-Dravidian granite secretariat beside shaded Cubbon avenues and underground Metro portal.',
    pinColor: '#15803d',
    glyph: 'VS',
  },
  {
    id: 'mg-road',
    name: 'MG Road & Trinity Circle',
    kannadaName: 'ಎಂ.ಜಿ. ರೋಡ್ · ಟ್ರಿನಿಟಿ',
    lat: 12.9756,
    lng: 77.6066,
    missionId: 'mg-road-fuel',
    spawnX: -140,
    spawnZ: 4.2,
    spawnYaw: -Math.PI / 2,
    zoneLabel: 'MG Road & Trinity Circle',
    summary: 'Iconic central boulevard beneath the elevated Metro viaduct beside Ulsoor Lake.',
    pinColor: '#7c3aed',
    glyph: 'MG',
  },
  {
    id: 'indiranagar',
    name: 'Indiranagar 100ft Road',
    kannadaName: 'ಇಂದಿರಾನಗರ ೧೦೦ ಅಡಿ ರಸ್ತೆ',
    lat: 12.9784,
    lng: 77.6408,
    missionId: 'indiranagar-parking',
    spawnX: 112,
    spawnZ: 4.2,
    spawnYaw: -Math.PI / 2,
    zoneLabel: 'Indiranagar 100ft Road',
    summary: 'Rain Tree & Tabebuia lined boutique corridor famous for Darshinis, cafes, and parallel bays.',
    pinColor: '#db2777',
    glyph: 'IN',
  },
  {
    id: 'koramangala-tech',
    name: 'Koramangala & Bellandur ORR',
    kannadaName: 'ಕೋರಮಂಗಲ · ರಿಂಗ್ ರೋಡ್',
    lat: 12.9352,
    lng: 77.6245,
    missionId: 'free-roam',
    spawnX: 435.8,
    spawnZ: 120,
    spawnYaw: 0,
    zoneLabel: 'Outer Ring Road & Bellandur IT',
    summary: 'Glass IT towers & EcoSpace Flyover linking Outer Ring Road to lively Koramangala blocks.',
    pinColor: '#0284c7',
    glyph: 'KR',
  },
  {
    id: 'silk-board',
    name: 'Silk Board & Electronic City',
    kannadaName: 'ಸಿಲ್ಕ್ ಬೋರ್ಡ್ · ಎಲೆಕ್ಟ್ರಾನಿಕ್ ಸಿಟಿ',
    lat: 12.9177,
    lng: 77.6238,
    missionId: 'silk-board',
    spawnX: -3.2,
    spawnZ: 520,
    spawnYaw: 0,
    zoneLabel: 'Electronic City & Silk Board',
    summary: 'Elevated expressway flyover ramp climbing over Bengaluru’s busiest multi-lane junction.',
    pinColor: '#ca8a04',
    glyph: 'SB',
  },
  {
    id: 'hebbal-orr',
    name: 'Hebbal Flyover & North ORR',
    kannadaName: 'ಹೆಬ್ಬಾಳ ಫ್ಲೈಓವರ್',
    lat: 13.0358,
    lng: 77.597,
    missionId: 'nice-road',
    spawnX: -160,
    spawnZ: -435.8,
    spawnYaw: -Math.PI / 2,
    zoneLabel: 'Hebbal Flyover & Airport Rd',
    summary: 'High-speed arterial expressway merging loops heading toward Kempegowda International Airport.',
    pinColor: '#ea580c',
    glyph: 'HB',
  },
  {
    id: 'lalbagh-majestic',
    name: 'Majestic & Lalbagh Glass House',
    kannadaName: 'ಮೆಜೆಸ್ಟಿಕ್ · ಲಾಲ್‌ಬಾಗ್',
    lat: 12.9507,
    lng: 77.5848,
    missionId: 'free-roam',
    spawnX: -435.8,
    spawnZ: 110,
    spawnYaw: 0,
    zoneLabel: 'Lalbagh & KR Market',
    summary: 'Victorian botanical conservatory, BMTC Kempegowda bus hub, and historic market streets.',
    pinColor: '#059669',
    glyph: 'LB',
  },
];

export function findNearestBengaluruDistrict(
  lat: number,
  lng: number,
): BengaluruDistrictPoint {
  let best = BENGALURU_DISTRICTS[0];
  let bestDistSq = Infinity;
  for (const d of BENGALURU_DISTRICTS) {
    const dLat = d.lat - lat;
    const dLng = d.lng - lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = d;
    }
  }
  return best;
}

export function formatRouteDistance(meters?: number | null): string {
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters <= 0) {
    return '-- km';
  }
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatRouteDuration(millis?: number | null): string {
  if (typeof millis !== 'number' || !Number.isFinite(millis) || millis <= 0) {
    return '-- min';
  }
  const totalMins = Math.max(1, Math.round(millis / 60000));
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}
