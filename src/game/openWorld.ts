import type { TrafficKind, VehicleId, WeatherMode } from './types';

export interface InteractivePlace {
  id: string;
  name: string;
  kannadaName: string;
  description: string;
  x: number;
  z: number;
  radius: number;
  rewardCoins: number;
  healsHull: boolean;
}

export const BENGALURU_INTERACTIVE_PLACES: InteractivePlace[] = [
  {
    id: 'place-vidhana',
    name: 'Vidhana Soudha Grand Portico',
    kannadaName: 'ವಿಧಾನ ಸೌಧ ಮಹಾದ್ವಾರ',
    description: 'Walked the Neo-Dravidian granite colonnade & Assembly steps.',
    x: -246,
    z: -72,
    radius: 18,
    rewardCoins: 65,
    healsHull: false,
  },
  {
    id: 'place-kbs-nandini',
    name: 'KBS Nandini & Darshini Arcade',
    kannadaName: 'ಕೆಬಿಎಸ್ ನಂದಿನಿ ಮತ್ತು ದರ್ಶಿನಿ',
    description: 'Refreshed with hot filter coffee & Mysore Pak at Majestic.',
    x: -338,
    z: -124,
    radius: 14,
    rewardCoins: 50,
    healsHull: true,
  },
  {
    id: 'place-iskcon',
    name: 'ISKCON Rajajinagar Main Sanctum',
    kannadaName: 'ಇಸ್ಕಾನ್ ಶ್ರೀ ರಾಧಾ ಕೃಷ್ಣ ಮಂದಿರ',
    description: 'Attended evening darshan & collected warm temple prasadam.',
    x: -362,
    z: -275,
    radius: 16,
    rewardCoins: 75,
    healsHull: true,
  },
  {
    id: 'place-lalbagh',
    name: 'Lalbagh Glass House Conservatory',
    kannadaName: 'ಲಾಲ್‌ಬಾಗ್ ಗಾಜಿನ ಮನೆ',
    description: 'Explored the Victorian iron-and-glass botanical flower hall.',
    x: -330,
    z: 128,
    radius: 15,
    rewardCoins: 65,
    healsHull: false,
  },
  {
    id: 'place-kr-market',
    name: 'KR Market Heritage Spice Bazaar',
    kannadaName: 'ಕೆ.ಆರ್. ಮಾರುಕಟ್ಟೆ',
    description: 'Strolled through terracotta arches, marigold & mallige stalls.',
    x: -380,
    z: 290,
    radius: 14,
    rewardCoins: 60,
    healsHull: true,
  },
  {
    id: 'place-chinnaswamy',
    name: 'M. Chinnaswamy Stadium Pavilion',
    kannadaName: 'ಚಿನ್ನಸ್ವಾಮಿ ಕ್ರೀಡಾಂಗಣ',
    description: 'Toured the iconic Bengaluru cricket bowl & floodlit turf.',
    x: -55,
    z: -240,
    radius: 16,
    rewardCoins: 70,
    healsHull: false,
  },
  {
    id: 'place-church-st',
    name: 'Church Street Truffles & Blossom',
    kannadaName: 'ಚರ್ಚ್ ಸ್ಟ್ರೀಟ್ ಕೆಫೆ ಮತ್ತು ಪುಸ್ತಕ',
    description: 'Stopped by Blossom Book House & grabbed Truffles bites.',
    x: -132,
    z: 112,
    radius: 14,
    rewardCoins: 60,
    healsHull: true,
  },
  {
    id: 'place-cubbon',
    name: 'Cubbon Park Bamboo Bandstand',
    kannadaName: 'ಕಬ್ಬನ್ ಪಾರ್ಕ್ ಬ್ಯಾಂಡ್‌ಸ್ಟ್ಯಾಂಡ್',
    description: 'Took a shaded heritage stroll beneath rain-tree canopies.',
    x: -62,
    z: -138,
    radius: 16,
    rewardCoins: 55,
    healsHull: true,
  },
];

export interface PlaceProximityMatch {
  place: InteractivePlace;
  distance: number;
  alreadyVisited: boolean;
}

export function findNearestInteractivePlace(
  x: number,
  z: number,
  visitedIds: ReadonlySet<string>,
): PlaceProximityMatch | null {
  let best: PlaceProximityMatch | null = null;
  for (const place of BENGALURU_INTERACTIVE_PLACES) {
    const d = Math.hypot(x - place.x, z - place.z);
    if (d <= place.radius && (!best || d < best.distance)) {
      best = {
        place,
        distance: d,
        alreadyVisited: visitedIds.has(place.id),
      };
    }
  }
  return best;
}

export function mapTrafficKindToPlayerVehicle(kind: TrafficKind): VehicleId {
  switch (kind) {
    case 'ai-auto':
      return 'namma-auto';
    case 'sedan-cab':
      return 'yellow-cab';
    case 'hatchback':
    case 'scooter':
    case 'delivery-scooter':
      return 'city-hatchback';
    case 'suv':
    case 'police-suv':
    case 'tempo':
    case 'water-tanker':
    case 'bmtc-bus':
    case 'ksrtc-bus':
    case 'ac-vajra-bus':
    default:
      return 'bengaluru-suv';
  }
}

export interface BoardableTrafficCandidate {
  index: number;
  kind: TrafficKind;
  mappedVehicleId: VehicleId;
  distance: number;
  x: number;
  y: number;
  z: number;
}

export function findNearestBoardableTraffic<
  T extends { activeInPool: boolean; kind: TrafficKind; x: number; y: number; z: number },
>(
  pedX: number,
  pedY: number,
  pedZ: number,
  trafficPool: readonly T[],
  maxDist = 4.8,
): BoardableTrafficCandidate | null {
  let best: BoardableTrafficCandidate | null = null;
  for (let i = 0; i < trafficPool.length; i++) {
    const actor = trafficPool[i];
    if (!actor.activeInPool) continue;
    if (Math.abs(actor.y - pedY) > 2.0) continue;
    const d = Math.hypot(actor.x - pedX, actor.z - pedZ);
    if (d <= maxDist && (!best || d < best.distance)) {
      best = {
        index: i,
        kind: actor.kind,
        mappedVehicleId: mapTrafficKindToPlayerVehicle(actor.kind),
        distance: d,
        x: actor.x,
        y: actor.y,
        z: actor.z,
      };
    }
  }
  return best;
}

export function computeDynamicChaseFov(speedMs: number, gasHeld: boolean): number {
  const speedKmh = Math.abs(speedMs) * 3.6;
  const speedFactor = Math.min(1, speedKmh / 95);
  const boost = gasHeld && speedKmh > 18 ? 1.8 : 0;
  return Number((57 + speedFactor * 11 + boost).toFixed(2));
}

export function computeTireVfxRate(params: {
  speedKmh: number;
  weather: WeatherMode;
  handbrake: boolean;
  brake: boolean;
  steerNorm: number;
}): { sprayProb: number; smokeProb: number } {
  const { speedKmh, weather, handbrake, brake, steerNorm } = params;
  const sprayProb =
    weather === 'rain' && speedKmh > 16
      ? Math.min(0.85, (speedKmh - 14) / 70)
      : 0;
  const slipping =
    (handbrake && speedKmh > 14) ||
    (brake && speedKmh > 42) ||
    (Math.abs(steerNorm) > 0.72 && speedKmh > 44);
  const smokeProb = slipping ? Math.min(0.9, speedKmh / 65) : 0;
  return { sprayProb, smokeProb };
}
