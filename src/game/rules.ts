import {
  CITY_BOUND as LAYOUT_CITY_BOUND,
  PRIMARY_AVENUES,
  PRIMARY_ROAD_HALF_WIDTH,
  SECONDARY_STREETS,
  getDrivableRoadNodes,
  isCollidingCityBuilding,
  isOnStreetOrAvenue,
} from './cityLayout';
import type {
  DrivingInput,
  DynamicTrafficSummary,
  FmStationInfo,
  GarageSaveData,
  IndicatorState,
  MissionConfig,
  MissionId,
  PhysicsState,
  RadioStationId,
  RunStats,
  SteeringSensitivity,
  SuspensionState,
  TimeOfDayId,
  TrafficCorridorState,
  TrafficMode,
  VehicleId,
  VehicleSpec,
} from './types';

// Complete Bengaluru Open-World Street Grid (>1.1km x 1.1km):
// 5 Primary 4-lane Arterials ([-440, -220, 0, 220, 440]) +
// 4 Secondary Neighborhood Cross-Streets ([-330, -110, 110, 330], e.g. Brigade Rd, Church St, 12th Main, 80ft Rd)
export const AVENUE_COORDS = PRIMARY_AVENUES;
export const SUB_STREETS = SECONDARY_STREETS;
export const ROAD_HALF_WIDTH = PRIMARY_ROAD_HALF_WIDTH; // 21m wide primary avenues (plus curbs)
export const CITY_BOUND = LAYOUT_CITY_BOUND;
export const MAX_STEER_RAD = 0.44;

export const BENGALURU_FM_STATIONS: FmStationInfo[] = [
  {
    id: 'radio-city',
    freq: '91.1 FM',
    name: 'Radio City BLR',
    tagline: 'Raghu & City Kannada Indie Mix',
    genre: 'Indie Groove',
    bpm: 108,
    accentColor: '#38bdf8',
  },
  {
    id: 'big-fm',
    freq: '92.7 FM',
    name: 'BIG FM Bengaluru',
    tagline: 'Sandalwood Evergreen Classics',
    genre: 'Retro Melodies',
    bpm: 96,
    accentColor: '#f59e0b',
  },
  {
    id: 'red-fm',
    freq: '93.5 FM',
    name: 'Red FM 93.5',
    tagline: 'Bajaate Raho · Peak Jam Energy',
    genre: 'Desi Bass',
    bpm: 124,
    accentColor: '#ef4444',
  },
  {
    id: 'radio-mirchi',
    freq: '98.3 FM',
    name: 'Radio Mirchi',
    tagline: 'Mirchi Top 20 · Bengaluru Drive',
    genre: 'Pop & Synth',
    bpm: 116,
    accentColor: '#facc15',
  },
  {
    id: 'air-rainbow',
    freq: '101.3 FM',
    name: 'AIR Rainbow BLR',
    tagline: 'Akashvani Carnatic & Folk Fusion',
    genre: 'Classical Fusion',
    bpm: 90,
    accentColor: '#34d399',
  },
  {
    id: 'fever-fm',
    freq: '104.0 FM',
    name: 'Fever FM 104',
    tagline: 'Non-Stop ORR Evening Lounge',
    genre: 'Electronic Lounge',
    bpm: 112,
    accentColor: '#a78bfa',
  },
];

export function getNextRadioStation(current: RadioStationId, dir: 1 | -1 = 1): RadioStationId {
  const order: RadioStationId[] = [
    'off',
    'radio-city',
    'big-fm',
    'red-fm',
    'radio-mirchi',
    'air-rainbow',
    'fever-fm',
  ];
  const idx = order.indexOf(current);
  const safeIdx = idx < 0 ? 0 : idx;
  return order[(safeIdx + dir + order.length) % order.length];
}

export const STEERING_PROFILES: Record<
  SteeringSensitivity,
  {
    label: string;
    desc: string;
    maxSteerRad: number;
    curveExp: number;
    riseRate: number;
    returnRate: number;
    understeerK: number;
  }
> = {
  chill: {
    label: 'Smooth City',
    desc: 'Relaxed turn-in, ultra-stable highway cruising',
    maxSteerRad: 0.36,
    curveExp: 1.5,
    riseRate: 3.6,
    returnRate: 8.6,
    understeerK: 0.0042,
  },
  realistic: {
    label: 'Bengaluru Pro',
    desc: 'Balanced Ackermann steering with progressive tap control',
    maxSteerRad: 0.42,
    curveExp: 1.35,
    riseRate: 4.8,
    returnRate: 9.2,
    understeerK: 0.0031,
  },
  sport: {
    label: 'Responsive Sport',
    desc: 'Crisp cornering & agile gap filtering',
    maxSteerRad: 0.47,
    curveExp: 1.18,
    riseRate: 6.4,
    returnRate: 9.8,
    understeerK: 0.0021,
  },
};

export const VEHICLES: Record<VehicleId, VehicleSpec> = {
  'namma-auto': {
    id: 'namma-auto',
    name: 'Namma Auto',
    kannadaTag: 'ನಮ್ಮ ಆಟೋ',
    plateNumber: 'KA-01-AE-4829',
    isCommercial: true,
    subtitle: 'Nimble green-and-yellow 3-wheeler',
    price: 0,
    maxSpeedKmh: 66,
    reverseMaxKmh: 22,
    accel: 11.4,
    brakeDecel: 20.0,
    turnRate: 0.24,
    wheelbase: 2.18,
    width: 1.48,
    length: 2.8,
    fuelEfficiency: 1.28,
    maxHealth: 4,
    primaryColor: '#15803d',
    accentColor: '#facc15',
    handlingLabel: 'Nimble · Tight Turn',
  },
  'city-hatchback': {
    id: 'city-hatchback',
    name: 'City Hatchback',
    kannadaTag: 'ಸಿಟಿ ಹ್ಯಾಚ್‌ಬ್ಯಾಕ್',
    plateNumber: 'KA-03-MN-7194',
    isCommercial: false,
    subtitle: 'White Swift-style Bengaluru commuter',
    price: 250,
    maxSpeedKmh: 94,
    reverseMaxKmh: 28,
    accel: 13.2,
    brakeDecel: 23.0,
    turnRate: 0.21,
    wheelbase: 2.54,
    width: 1.78,
    length: 3.92,
    fuelEfficiency: 1.18,
    maxHealth: 4,
    primaryColor: '#f8fafc',
    accentColor: '#1e293b',
    handlingLabel: 'Balanced · Smooth Grip',
  },
  'yellow-cab': {
    id: 'yellow-cab',
    name: 'Yellow-Board Cab',
    kannadaTag: 'ಕ್ಯಾಬ್ ಟ್ಯಾಕ್ಸಿ',
    plateNumber: 'KA-05-C-8841',
    isCommercial: true,
    subtitle: 'Classic Kempegowda airport sedan taxi',
    price: 550,
    maxSpeedKmh: 108,
    reverseMaxKmh: 30,
    accel: 14.4,
    brakeDecel: 24.0,
    turnRate: 0.19,
    wheelbase: 2.72,
    width: 1.84,
    length: 4.46,
    fuelEfficiency: 1.02,
    maxHealth: 5,
    primaryColor: '#e2e8f0',
    accentColor: '#eab308',
    handlingLabel: 'Planted · Airport Cruise',
  },
  'bengaluru-suv': {
    id: 'bengaluru-suv',
    name: 'Bengaluru SUV',
    kannadaTag: 'ಬೆಂಗಳೂರು ಎಸ್‌ಯುವಿ',
    plateNumber: 'KA-01-HQ-0007',
    isCommercial: false,
    subtitle: 'Innova-style high-clearance urban cruiser',
    price: 900,
    maxSpeedKmh: 122,
    reverseMaxKmh: 32,
    accel: 15.4,
    brakeDecel: 26.0,
    turnRate: 0.17,
    wheelbase: 2.9,
    width: 1.98,
    length: 4.76,
    fuelEfficiency: 0.88,
    maxHealth: 6,
    primaryColor: '#334155',
    accentColor: '#d97706',
    handlingLabel: 'Tough · Highway Poise',
  },
};

export const VEHICLE_ORDER: VehicleId[] = [
  'namma-auto',
  'city-hatchback',
  'yellow-cab',
  'bengaluru-suv',
];

export const MISSIONS: Record<MissionId, MissionConfig> = {
  'silk-board': {
    id: 'silk-board',
    name: 'Silk Board Rush',
    kannadaTitle: 'ಸಿಲ್ಕ್ ಬೋರ್ಡ್ ರಶ್',
    subtitle: 'Climb Silk Board Flyover from Electronic City to Koramangala',
    routeLabel: 'Electronic City → Silk Board → Koramangala',
    startX: -3.2,
    startZ: 536,
    startYaw: 0,
    destX: 0,
    destZ: 120,
    destRadius: 16,
    timeLimit: 92,
    initialFuel: 100,
    trafficDensity: 0.82,
    rewardCoins: 220,
    isParkingMission: false,
    isFreeRoam: false,
  },
  'indiranagar-parking': {
    id: 'indiranagar-parking',
    name: 'Indiranagar Parking',
    kannadaTitle: 'ಇಂದಿರಾನಗರ ಪಾರ್ಕಿಂಗ್',
    subtitle: 'Cruise 100ft / CMH Rd and parallel park cleanly between parked cars',
    routeLabel: 'CMH Rd → 100ft Rd Parallel Bay',
    startX: 112,
    startZ: 4.2,
    startYaw: -Math.PI / 2, // East (+X)
    destX: 292,
    destZ: 8.2,
    destRadius: 6,
    timeLimit: 88,
    initialFuel: 100,
    trafficDensity: 0.42,
    rewardCoins: 240,
    isParkingMission: true,
    isFreeRoam: false,
    parkingSlot: {
      x: 292,
      z: 8.2,
      yaw: -Math.PI / 2,
      width: 3.2,
      length: 5.8,
      requiredHoldSec: 1.2,
    },
  },
  'mg-road-fuel': {
    id: 'mg-road-fuel',
    name: 'MG Road Fuel Saver',
    kannadaTitle: 'ಎಂ.ಜಿ. ರೋಡ್ ಇಂಧನ ಉಳಿತಾಯ',
    subtitle: 'Glide from Vidhana Soudha past Metro Tunnel & Trinity with 40% fuel',
    routeLabel: 'Vidhana Soudha → MG Road → Indiranagar',
    startX: -202,
    startZ: 4.2,
    startYaw: -Math.PI / 2, // East (+X)
    destX: 220,
    destZ: 0,
    destRadius: 16,
    timeLimit: 105,
    initialFuel: 40,
    trafficDensity: 0.68,
    rewardCoins: 270,
    isParkingMission: false,
    isFreeRoam: false,
  },
  'nice-road': {
    id: 'nice-road',
    name: 'Hebbal & ORR Express',
    kannadaTitle: 'ಹೆಬ್ಬಾಳ ಮತ್ತು ರಿಂಗ್ ರೋಡ್',
    subtitle: 'Weave across Hebbal Airport Flyover and down the Outer Ring Road IT Belt',
    routeLabel: 'Hebbal Flyover → Ulsoor → ORR IT Hub',
    startX: -200,
    startZ: -435.8,
    startYaw: -Math.PI / 2,
    destX: 440,
    destZ: -110,
    destRadius: 16,
    timeLimit: 115,
    initialFuel: 100,
    trafficDensity: 0.74,
    rewardCoins: 340,
    isParkingMission: false,
    isFreeRoam: false,
  },
  'free-roam': {
    id: 'free-roam',
    name: 'Free Roam Bengaluru',
    kannadaTitle: 'ಬೆಂಗಳೂರು ಮುಕ್ತ ಸಂಚಾರ',
    subtitle: 'Explore Vidhana Soudha, Ulsoor Lake, Lalbagh Glass House, Metro & ORR',
    routeLabel: 'All 7 Districts · Open City',
    startX: -224.2,
    startZ: 95,
    startYaw: 0, // North toward Vidhana Soudha & Cubbon Park
    destX: 0,
    destZ: -440,
    destRadius: 18,
    timeLimit: 999,
    initialFuel: 100,
    trafficDensity: 0.72,
    rewardCoins: 180,
    isParkingMission: false,
    isFreeRoam: true,
  },
};

export const MISSION_ORDER: MissionId[] = [
  'silk-board',
  'indiranagar-parking',
  'mg-road-fuel',
  'nice-road',
  'free-roam',
];

export function getZoneNameAt(x: number, z: number): string {
  if (z > 320) return 'Electronic City & Silk Board';
  if (z < -320) return 'Hebbal Flyover & Airport Rd';
  if (x < -310 && z < -20) return 'Majestic & Kempegowda Hub';
  if (x < -310 && z >= -20) return 'Lalbagh & KR Market';
  if (x < -110 && z >= -220 && z <= 140) return 'Vidhana Soudha & Cubbon Park';
  if (x >= 20 && x <= 210 && z >= -230 && z <= -15) return 'Ulsoor Lake Promenade';
  if (x > 310) return 'Outer Ring Road & Bellandur IT';
  if (x > 110 && z <= 140) return 'Indiranagar 100ft Road';
  if (z > 120) return 'Koramangala & HSR Layout';
  return 'MG Road & Trinity Circle';
}

export function isOnDrivableRoad(x: number, z: number): boolean {
  return isOnStreetOrAvenue(x, z);
}

/**
 * Computes road elevation across Bengaluru's 3 elevated flyovers:
 * 1) Silk Board Flyover along x=0 (z = 350..530)
 * 2) Hebbal Airport Flyover along z=-440 (x = -90..90)
 * 3) ORR EcoSpace Flyover along x=440 (z = 130..310)
 * None of these intersect Namma Metro (z = -15.8) or Vidhana Soudha (x = -278, z = 0).
 */
export function getFlyoverElevationAt(x: number, z: number): number {
  if (Math.abs(x) <= 5.8 && z >= 350 && z <= 530) {
    const t = (z - 350) / 180;
    return Math.sin(t * Math.PI) * 5.8;
  }
  if (Math.abs(z + 440) <= 5.8 && x >= -90 && x <= 90) {
    const t = (x + 90) / 180;
    return Math.sin(t * Math.PI) * 5.8;
  }
  if (Math.abs(x - 440) <= 5.8 && z >= 130 && z <= 310) {
    const t = (z - 130) / 180;
    return Math.sin(t * Math.PI) * 5.8;
  }
  return 0;
}

// ============================================================================
// Dynamic Traffic Density & Peak-Hour Congestion System
// ============================================================================

const JAM_INCIDENTS: Record<string, string[]> = {
  'silk-board': [
    'Silk Board Flyover merge bottleneck',
    'BMTC bus convoy queue at Hosur Rd',
    'Peak tech-park exit jam near Silk Board',
  ],
  'mg-road': [
    'MG Road Metro feeder auto surge',
    'Brigade Rd pedestrian signal backlog',
    'Trinity Circle evening office bottleneck',
  ],
  indiranagar: [
    '100ft Rd café & valet parking queue',
    'CMH Rd Metro crossing slow-down',
    'Indiranagar evening retail rush',
  ],
  'orr-tech': [
    'ORR Bellandur tech campus shift change',
    'EcoSpace ramp merge delay',
    'Outer Ring Road freight tempo queue',
  ],
  hebbal: [
    'Hebbal Flyover airport cab wave',
    'Mekhri Circle signal spillover',
    'Bellary Rd expressway slow lane',
  ],
  majestic: [
    'Majestic BMTC terminal departure rush',
    'KR Market delivery tempo gridlock',
    'Subhash Nagar signal congestion',
  ],
};

export interface TrafficSimState {
  mode: TrafficMode;
  phaseTimer: number;
  phaseIndex: number;
  corridors: TrafficCorridorState[];
}

export function createTrafficSimState(mode: TrafficMode = 'auto'): TrafficSimState {
  const base =
    mode === 'off-peak' ? 0.2 : mode === 'moderate' ? 0.52 : mode === 'peak-jam' ? 0.88 : 0.62;
  return {
    mode,
    phaseTimer: 0,
    phaseIndex: 0,
    corridors: [
      { id: 'silk-board', label: 'Silk Board Spine', axis: 'NS', coord: 0, congestion: Math.min(1, base + 0.16), incidentText: mode === 'off-peak' ? null : JAM_INCIDENTS['silk-board'][0] },
      { id: 'mg-road', label: 'MG Road Corridor', axis: 'EW', coord: 0, congestion: base, incidentText: null },
      { id: 'indiranagar', label: 'Indiranagar 100ft', axis: 'NS', coord: 220, congestion: Math.max(0.15, base - 0.08), incidentText: null },
      { id: 'orr-tech', label: 'ORR IT Corridor', axis: 'NS', coord: 440, congestion: Math.min(1, base + 0.12), incidentText: mode === 'peak-jam' ? JAM_INCIDENTS['orr-tech'][0] : null },
      { id: 'hebbal', label: 'Hebbal Airport Rd', axis: 'EW', coord: -440, congestion: Math.max(0.15, base - 0.1), incidentText: null },
      { id: 'majestic', label: 'Majestic & KR Market', axis: 'NS', coord: -440, congestion: base, incidentText: null },
    ],
  };
}

export function stepTrafficSim(
  sim: TrafficSimState,
  dt: number,
  elapsedTime: number,
  activeVehicleCount: number,
): TrafficSimState {
  const nextTimer = sim.phaseTimer + dt;
  let phaseIndex = sim.phaseIndex;
  let phaseTimer = nextTimer;
  const rotateEvery = sim.mode === 'auto' ? 16 : 24;
  if (phaseTimer >= rotateEvery) {
    phaseTimer -= rotateEvery;
    phaseIndex += 1;
  }

  const modeFloor =
    sim.mode === 'off-peak' ? 0.16 : sim.mode === 'moderate' ? 0.42 : sim.mode === 'peak-jam' ? 0.74 : 0.38;
  const modeCeiling =
    sim.mode === 'off-peak' ? 0.34 : sim.mode === 'moderate' ? 0.68 : sim.mode === 'peak-jam' ? 0.98 : 0.94;

  const corridors = sim.corridors.map((c, idx) => {
    const wave =
      0.5 +
      0.5 *
        Math.sin(elapsedTime * 0.11 + idx * 1.35 + phaseIndex * 0.9);
    const jamSpike =
      sim.mode !== 'off-peak' && (phaseIndex + idx) % sim.corridors.length === 0 ? 0.24 : 0;
    const raw = modeFloor + (modeCeiling - modeFloor) * wave + jamSpike;
    const congestion = Math.max(0.12, Math.min(0.99, raw));
    const incList = JAM_INCIDENTS[c.id] ?? [];
    const incidentText =
      congestion >= 0.68 && incList.length > 0
        ? incList[(phaseIndex + idx) % incList.length]
        : null;
    return { ...c, congestion, incidentText };
  });

  void activeVehicleCount;
  return {
    mode: sim.mode,
    phaseTimer,
    phaseIndex,
    corridors,
  };
}

export function getCorridorCongestionAt(
  sim: TrafficSimState,
  axis: 'NS' | 'EW',
  coord: number,
): number {
  let match: TrafficCorridorState | undefined;
  for (const c of sim.corridors) {
    if (c.axis === axis && c.coord === coord) {
      match = c;
      break;
    }
  }
  if (match) return match.congestion;
  if (sim.mode === 'off-peak') return 0.22;
  if (sim.mode === 'peak-jam') return 0.85;
  return 0.48;
}

export function summarizeTrafficSim(
  sim: TrafficSimState,
  activeVehicleCount: number,
): DynamicTrafficSummary {
  let sum = 0;
  let worst: TrafficCorridorState | null = null;
  for (const c of sim.corridors) {
    sum += c.congestion;
    if (!worst || c.congestion > worst.congestion) {
      worst = c;
    }
  }
  const avg = sim.corridors.length > 0 ? sum / sim.corridors.length : 0.5;
  const phaseLabel =
    sim.mode === 'off-peak'
      ? 'Early Morning Breeze'
      : sim.mode === 'moderate'
        ? 'Midday City Flow'
        : avg > 0.72
          ? 'Peak-Hour Gridlock'
          : avg > 0.52
            ? 'Evening IT Rush'
            : 'Steady Arterial Flow';

  const estimatedDelayMinutes = Math.max(
    0,
    Math.round((avg - 0.2) * 28 + (worst && worst.congestion > 0.72 ? 6 : 0)),
  );

  return {
    mode: sim.mode,
    phaseLabel,
    overallDensity: avg,
    activeVehicleCount,
    estimatedDelayMinutes,
    jammedCorridorLabel:
      worst && worst.congestion >= 0.65
        ? worst.incidentText || `${worst.label} Heavy Jam`
        : null,
    corridors: sim.corridors,
  };
}

/**
 * Dynamic Bengaluru Peak-Hour Delay estimator for live Google Maps routes in Atlas.
 */
export function estimateBengaluruRouteDelay(params: {
  originId: string;
  destId: string;
  baseDurationMillis: number;
  trafficMode: TrafficMode;
  jitterBucket?: number;
}): {
  adjustedDurationMillis: number;
  delayMillis: number;
  congestionLabel: 'Clear' | 'Moderate' | 'Heavy Peak Jam';
  incidentNote: string;
} {
  const { originId, destId, baseDurationMillis, trafficMode } = params;
  const bucket = params.jitterBucket ?? Math.floor(Date.now() / 30000);
  const hashSeed =
    (originId.length * 17 + destId.length * 31 + bucket * 13) % 100;
  const jitter = hashSeed / 100; // 0..0.99 deterministic per 30s window

  const touchesHotspot =
    originId === 'silk-board' ||
    destId === 'silk-board' ||
    originId === 'koramangala-tech' ||
    destId === 'koramangala-tech' ||
    originId === 'mg-road' ||
    destId === 'mg-road';

  let mult = 0.05;
  if (trafficMode === 'off-peak') {
    mult = 0.04 + jitter * 0.08;
  } else if (trafficMode === 'moderate') {
    mult = 0.18 + jitter * 0.22 + (touchesHotspot ? 0.12 : 0);
  } else if (trafficMode === 'peak-jam') {
    mult = 0.48 + jitter * 0.42 + (touchesHotspot ? 0.24 : 0.08);
  } else {
    // auto dynamic peak wave
    mult = 0.24 + jitter * 0.46 + (touchesHotspot ? 0.18 : 0);
  }

  const delayMillis = Math.round(baseDurationMillis * mult);
  const adjustedDurationMillis = baseDurationMillis + delayMillis;
  const congestionLabel: 'Clear' | 'Moderate' | 'Heavy Peak Jam' =
    mult >= 0.5 ? 'Heavy Peak Jam' : mult >= 0.22 ? 'Moderate' : 'Clear';

  const incidentPool = [
    'Silk Board Flyover ramp merge bottleneck',
    'Outer Ring Road tech-campus shift wave',
    'MG Road Metro station auto-rickshaw feeder queue',
    'Hebbal loop signal spillover delay',
    'Indiranagar 100ft Rd evening commercial surge',
  ];
  const incidentNote =
    congestionLabel === 'Clear'
      ? 'Smooth arterial flow along route'
      : incidentPool[(hashSeed + (touchesHotspot ? 0 : 2)) % incidentPool.length];

  return {
    adjustedDurationMillis,
    delayMillis,
    congestionLabel,
    incidentNote,
  };
}

/**
 * Dynamic shortest-time GPS route over the 25 Bengaluru intersection nodes!
 * Respects dynamic corridor congestion weights when provided.
 */
export function computeGpsRoute(
  startX: number,
  startZ: number,
  destX: number,
  destZ: number,
  sim?: TrafficSimState,
): Array<{ x: number; z: number }> {
  const nodes = getDrivableRoadNodes();
  const all = [...nodes, { x: startX, z: startZ }, { x: destX, z: destZ }];
  const n = all.length;
  const startIdx = n - 2;
  const destIdx = n - 1;

  const dist = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const visited = new Array<boolean>(n).fill(false);
  dist[startIdx] = 0;

  const canConnect = (a: { x: number; z: number }, b: { x: number; z: number }): boolean => {
    const sameX = Math.abs(a.x - b.x) < 12;
    const sameZ = Math.abs(a.z - b.z) < 12;
    if (!sameX && !sameZ) return false;
    const span = Math.hypot(a.x - b.x, a.z - b.z);
    if (span > 235) return false;
    return isOnDrivableRoad((a.x + b.x) * 0.5, (a.z + b.z) * 0.5);
  };

  for (let step = 0; step < n; step++) {
    let u = -1;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      if (!visited[i] && dist[i] < bestD) {
        bestD = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === destIdx) break;
    visited[u] = true;

    for (let v = 0; v < n; v++) {
      if (visited[v] || u === v) continue;
      if (!canConnect(all[u], all[v])) continue;
      const geoLen = Math.hypot(all[u].x - all[v].x, all[u].z - all[v].z);
      let congestionFactor = 1.0;
      if (sim) {
        const isNs = Math.abs(all[u].x - all[v].x) < 12;
        const rawCoord = isNs ? (all[u].x + all[v].x) * 0.5 : (all[u].z + all[v].z) * 0.5;
        const coord = Math.round(rawCoord / 110) * 110;
        const cong = getCorridorCongestionAt(sim, isNs ? 'NS' : 'EW', coord);
        congestionFactor = 1 + cong * 0.85;
      }
      const w = geoLen * congestionFactor;
      if (dist[u] + w < dist[v]) {
        dist[v] = dist[u] + w;
        prev[v] = u;
      }
    }
  }

  const path: Array<{ x: number; z: number }> = [];
  let cur = destIdx;
  while (cur !== -1) {
    path.push(all[cur]);
    cur = prev[cur];
  }
  path.reverse();
  if (path.length < 2) {
    return [
      { x: startX, z: startZ },
      { x: destX, z: destZ },
    ];
  }
  return path;
}

export function computeRouteEtaAndDelay(
  gpsPath: Array<{ x: number; z: number }>,
  sim?: TrafficSimState,
): { etaSeconds: number; delaySeconds: number } {
  if (gpsPath.length < 2) return { etaSeconds: 0, delaySeconds: 0 };
  let baseSec = 0;
  let totalSec = 0;
  for (let i = 1; i < gpsPath.length; i++) {
    const a = gpsPath[i - 1];
    const b = gpsPath[i];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    const segBase = segLen / 14.5; // ~52 km/h free flow city cruise
    baseSec += segBase;
    if (sim) {
      const isNs = Math.abs(a.x - b.x) < 12;
      const rawCoord = isNs ? (a.x + b.x) * 0.5 : (a.z + b.z) * 0.5;
      const coord = Math.round(rawCoord / 110) * 110;
      const cong = getCorridorCongestionAt(sim, isNs ? 'NS' : 'EW', coord);
      totalSec += segBase * (1 + cong * 1.15);
    } else {
      totalSec += segBase;
    }
  }
  return {
    etaSeconds: Math.round(totalSec),
    delaySeconds: Math.max(0, Math.round(totalSec - baseSec)),
  };
}

export function createInitialPhysicsState(
  mission: MissionConfig,
  vehicle: VehicleSpec,
): PhysicsState {
  const startY = getFlyoverElevationAt(mission.startX, mission.startZ);
  return {
    x: mission.startX,
    y: startY,
    z: mission.startZ,
    yaw: mission.startYaw,
    speed: 0,
    lateralVel: 0,
    steerAngle: 0,
    wheelSpin: 0,
    bounceVelY: 0,
    pitch: 0,
    roll: 0,
    fuel: mission.initialFuel,
    health: vehicle.maxHealth,
    distanceTraveled: 0,
    parkingHoldTime: 0,
    gearNumber: 1,
    prevRoadId: 'init',
    lastLaneBucket: 0,
  };
}

export function computeGearNumber(speedMs: number, gear: 'D' | 'R'): number {
  if (gear === 'R') return -1;
  const kmh = Math.abs(speedMs) * 3.6;
  if (kmh < 22) return 1;
  if (kmh < 42) return 2;
  if (kmh < 68) return 3;
  if (kmh < 92) return 4;
  return 5;
}

export function stepVehiclePhysics(
  state: PhysicsState,
  input: DrivingInput,
  vehicle: VehicleSpec,
  dt: number,
  options?: {
    isRain?: boolean;
    isFuelSaver?: boolean;
    sensitivity?: SteeringSensitivity;
  },
): PhysicsState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const next: PhysicsState = { ...state };

  const profile = STEERING_PROFILES[options?.sensitivity ?? 'realistic'];
  const maxSteer = profile.maxSteerRad;
  const rawSteer = Math.max(-1, Math.min(1, input.steerTarget));
  // Progressive S-curve input mapping: fine micro-taps near center, full lock when held
  const curvedSteer = Math.sign(rawSteer) * Math.pow(Math.abs(rawSteer), profile.curveExp);

  const speedKmh = Math.abs(state.speed) * 3.6;
  const speedLockAtten = Math.max(0.46, 1 - (speedKmh / 145) * 0.48);
  const targetSteer = curvedSteer * maxSteer * speedLockAtten;

  const steerResponse = rawSteer === 0 ? profile.returnRate : profile.riseRate;
  const alphaSteer = 1 - Math.exp(-steerResponse * clampedDt);
  next.steerAngle = state.steerAngle + (targetSteer - state.steerAngle) * alphaSteer;

  const maxForwardMs = vehicle.maxSpeedKmh / 3.6;
  const maxReverseMs = vehicle.reverseMaxKmh / 3.6;
  const rainGrip = options?.isRain ? 0.88 : 1.0;

  let speed = state.speed;
  let targetPitch = 0;

  if (input.handbrake) {
    const hbDecel = vehicle.brakeDecel * 1.15 * rainGrip;
    if (Math.abs(speed) > 0.2) {
      const sign = Math.sign(speed);
      speed -= sign * hbDecel * clampedDt;
      if (Math.sign(speed) !== sign) speed = 0;
      targetPitch = -0.032 * sign;
    } else {
      speed = 0;
    }
  } else if (input.brake) {
    if (Math.abs(speed) > 0.2) {
      const sign = Math.sign(speed);
      speed -= sign * vehicle.brakeDecel * rainGrip * clampedDt;
      if (Math.sign(speed) !== sign) speed = 0;
      targetPitch = -0.038 * sign;
    } else {
      speed = 0;
    }
  } else if (input.gas && state.fuel > 0) {
    if (input.gear === 'D') {
      if (speed < 0) {
        speed += vehicle.brakeDecel * 0.9 * clampedDt;
      } else {
        const speedRatio = Math.max(0, speed / maxForwardMs);
        const gearIdx = computeGearNumber(speed, 'D');
        const gearTorque = [0, 1.15, 0.98, 0.84, 0.72, 0.58][gearIdx] ?? 0.6;
        const torqueFactor = gearTorque * (1 - 0.35 * speedRatio * speedRatio);
        speed = Math.min(maxForwardMs, speed + vehicle.accel * torqueFactor * clampedDt);
        targetPitch = 0.028 * torqueFactor;
      }
    } else {
      if (speed > 0) {
        speed -= vehicle.brakeDecel * 0.9 * clampedDt;
      } else {
        speed = Math.max(-maxReverseMs, speed - vehicle.accel * 0.65 * clampedDt);
        targetPitch = -0.022;
      }
    }
  } else {
    const rollingDrag = options?.isFuelSaver ? 1.15 : 1.9;
    const aeroDrag = 0.015 * speed * Math.abs(speed);
    if (Math.abs(speed) > 0.05) {
      const sign = Math.sign(speed);
      speed -= (sign * rollingDrag + aeroDrag) * clampedDt;
      if (Math.sign(speed) !== sign) speed = 0;
    } else {
      speed = 0;
    }
  }

  // Fuel consumption
  const isFuelSaver = options?.isFuelSaver ?? false;
  if (state.fuel > 0) {
    const idleBurn = 0.025;
    const throttleBurn = input.gas
      ? (isFuelSaver ? 1.45 : 0.55) * (0.4 + 0.6 * (Math.abs(speed) / maxForwardMs))
      : 0;
    const hardBrakePenalty = isFuelSaver && input.brake && Math.abs(speed) > 6 ? 0.95 : 0;
    const burn = (idleBurn + throttleBurn + hardBrakePenalty) / vehicle.fuelEfficiency;
    next.fuel = Math.max(0, state.fuel - burn * clampedDt);
  }

  // Smooth Ackermann bicycle-model steering with speed-dependent understeer damping
  const speedForTurn = Math.abs(speed) > 0.14 ? speed : 0;
  const effWheelbase = vehicle.wheelbase * 1.42;
  const understeerFactor = 1 / (1 + profile.understeerK * speed * speed);
  const driftTurnBoost = input.handbrake && Math.abs(speed) > 5 ? 1.38 : 1.0;
  const effSteer = next.steerAngle * understeerFactor;
  const angularVel =
    speedForTurn !== 0
      ? -(Math.tan(effSteer) / effWheelbase) * speedForTurn * rainGrip * driftTurnBoost
      : 0;
  next.yaw = state.yaw + angularVel * clampedDt;

  const steerNorm = next.steerAngle / maxSteer;
  let lateralVel = state.lateralVel;
  if (input.handbrake && Math.abs(speed) > 5 && Math.abs(steerNorm) > 0.25) {
    lateralVel += steerNorm * Math.abs(speed) * 0.36 * clampedDt;
  } else {
    lateralVel *= Math.exp(-8.5 * clampedDt);
  }
  next.lateralVel = Math.max(-7, Math.min(7, lateralVel));

  const dirX = -Math.sin(next.yaw);
  const dirZ = -Math.cos(next.yaw);
  const rightX = Math.cos(next.yaw);
  const rightZ = -Math.sin(next.yaw);

  const candX = state.x + (dirX * speed + rightX * next.lateralVel) * clampedDt;
  const candZ = state.z + (dirZ * speed + rightZ * next.lateralVel) * clampedDt;

  if (isOnDrivableRoad(candX, candZ)) {
    next.x = candX;
    next.z = candZ;
  } else if (isOnDrivableRoad(candX, state.z)) {
    next.x = candX;
    next.z = state.z;
    speed *= 0.78;
  } else if (isOnDrivableRoad(state.x, candZ)) {
    next.x = state.x;
    next.z = candZ;
    speed *= 0.78;
  } else {
    next.x = Math.max(-CITY_BOUND, Math.min(CITY_BOUND, state.x));
    next.z = Math.max(-CITY_BOUND, Math.min(CITY_BOUND, state.z));
    speed *= 0.6;
  }

  const targetRoll = -steerNorm * Math.min(1, Math.abs(speed) / 18) * 0.048;
  const suspAlpha = 1 - Math.exp(-10 * clampedDt);
  next.pitch = state.pitch + (targetPitch - state.pitch) * suspAlpha;
  next.roll = state.roll + (targetRoll - state.roll) * suspAlpha;

  const groundY = getFlyoverElevationAt(next.x, next.z);
  if (state.y > groundY || state.bounceVelY !== 0) {
    next.bounceVelY = state.bounceVelY - 24.0 * clampedDt;
    next.y = state.y + next.bounceVelY * clampedDt;
    if (next.y <= groundY) {
      next.y = groundY;
      next.bounceVelY = 0;
    }
  } else {
    next.y = groundY;
  }

  next.speed = speed;
  next.wheelSpin = state.wheelSpin + (speed / 0.35) * clampedDt;
  next.distanceTraveled = state.distanceTraveled + Math.abs(speed) * clampedDt;
  next.gearNumber = computeGearNumber(speed, input.gear);

  const distToNearestX = Math.min(...AVENUE_COORDS.map((ax) => Math.abs(next.x - ax)));
  const distToNearestZ = Math.min(...AVENUE_COORDS.map((az) => Math.abs(next.z - az)));
  if (distToNearestX <= distToNearestZ) {
    next.prevRoadId = 'NS';
    next.lastLaneBucket = Math.round(next.x / 3.8);
  } else {
    next.prevRoadId = 'EW';
    next.lastLaneBucket = Math.round(next.z / 3.8);
  }

  return next;
}

export function checkBoxOverlap(
  ax: number,
  az: number,
  aw: number,
  al: number,
  bx: number,
  bz: number,
  bw: number,
  bl: number,
): boolean {
  return (
    Math.abs(ax - bx) < (aw + bw) * 0.5 &&
    Math.abs(az - bz) < (al + bl) * 0.5
  );
}

export function scoreLaneChange(
  prevLane: number,
  newLane: number,
  indicator: IndicatorState,
  speedMs: number,
): { coins: number; matched: boolean } {
  if (prevLane === newLane || Math.abs(speedMs) < 3.5) {
    return { coins: 0, matched: false };
  }
  if (indicator === 'left' || indicator === 'right') {
    return { coins: 25, matched: true };
  }
  return { coins: 0, matched: false };
}

export function evaluateParkingAlignment(
  carX: number,
  carZ: number,
  carYaw: number,
  speedMs: number,
  slot: NonNullable<MissionConfig['parkingSlot']>,
): { inZone: boolean; aligned: boolean; stopped: boolean } {
  const dx = Math.abs(carX - slot.x);
  const dz = Math.abs(carZ - slot.z);
  const inZone = dx <= slot.length * 0.45 && dz <= slot.width * 0.5;

  let diff = Math.abs(carYaw - slot.yaw) % Math.PI;
  if (diff > Math.PI * 0.5) diff = Math.PI - diff;
  const aligned = diff <= 0.28;

  const stopped = Math.abs(speedMs) <= 0.6;
  return { inZone, aligned, stopped };
}

export function computeMissionOutcome(
  mission: MissionConfig,
  params: {
    victory: boolean;
    failReason: string;
    vehicleId: VehicleId;
    timeRemaining: number;
    elapsedTime: number;
    distanceTraveled: number;
    fuelRemaining: number;
    healthRemaining: number;
    maxHealth: number;
    collisions: number;
    indicatorBonuses: number;
    smoothCoins: number;
    topSpeedKmh: number;
  },
): RunStats {
  const timeBonus = params.victory ? Math.round(params.timeRemaining * 2.5) : 0;
  const noCrashBonus = params.victory && params.collisions === 0 ? 60 : 0;
  const targetDist = Math.max(
    1,
    Math.round(Math.hypot(mission.destX - mission.startX, mission.destZ - mission.startZ)),
  );
  const baseReward = params.victory
    ? mission.rewardCoins
    : Math.round(mission.rewardCoins * 0.15 * Math.min(1, params.distanceTraveled / targetDist));
  const totalCoinsEarned = Math.max(
    0,
    baseReward + timeBonus + noCrashBonus + params.smoothCoins,
  );
  const score =
    (params.victory ? 1000 : 150) +
    timeBonus * 5 +
    params.indicatorBonuses * 80 +
    noCrashBonus * 4 +
    Math.round(params.fuelRemaining * 3) -
    params.collisions * 120;

  return {
    missionId: mission.id,
    vehicleId: params.vehicleId,
    victory: params.victory,
    failReason: params.failReason,
    timeRemaining: params.timeRemaining,
    elapsedTime: params.elapsedTime,
    distanceTraveled: params.distanceTraveled,
    targetDistance: targetDist,
    fuelRemaining: params.fuelRemaining,
    healthRemaining: params.healthRemaining,
    maxHealth: params.maxHealth,
    collisions: params.collisions,
    indicatorBonuses: params.indicatorBonuses,
    smoothCoins: params.smoothCoins,
    totalCoinsEarned,
    topSpeedKmh: params.topSpeedKmh,
    score: Math.max(0, score),
  };
}

export function canPurchaseVehicle(save: GarageSaveData, vehicleId: VehicleId): boolean {
  if (save.unlockedVehicles.includes(vehicleId)) return true;
  return save.coins >= VEHICLES[vehicleId].price;
}

export function purchaseOrSelectVehicle(
  save: GarageSaveData,
  vehicleId: VehicleId,
): GarageSaveData {
  if (save.unlockedVehicles.includes(vehicleId)) {
    return { ...save, selectedVehicle: vehicleId };
  }
  const price = VEHICLES[vehicleId].price;
  if (save.coins < price) return save;
  return {
    ...save,
    coins: save.coins - price,
    unlockedVehicles: [...save.unlockedVehicles, vehicleId],
    selectedVehicle: vehicleId,
  };
}

const STORAGE_KEY = 'namma_driving_bengaluru_v3';

export const DEFAULT_SAVE_DATA: GarageSaveData = {
  coins: 150,
  unlockedVehicles: ['namma-auto'],
  selectedVehicle: 'namma-auto',
  selectedMission: 'silk-board',
  steeringSensitivity: 'realistic',
  trafficMode: 'auto',
  radioStation: 'radio-mirchi',
  performanceMode: false,
  qualityTier: 'high',
  timeOfDay: 'golden-hour',
  bestScores: {},
};

const VALID_TIME_OF_DAY: readonly TimeOfDayId[] = [
  'morning',
  'afternoon',
  'golden-hour',
  'dusk',
  'night',
];

export function loadSaveData(): GarageSaveData {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_SAVE_DATA };
    }
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem('namma_driving_bengaluru_v2');
    if (!raw) return { ...DEFAULT_SAVE_DATA };
    const parsed = JSON.parse(raw) as Partial<GarageSaveData>;
    const perfFlag =
      typeof parsed.performanceMode === 'boolean'
        ? parsed.performanceMode
        : DEFAULT_SAVE_DATA.performanceMode;
    const validTiers = ['low', 'medium', 'high', 'ultra', 'auto'] as const;
    const parsedTier = validTiers.includes(parsed.qualityTier as (typeof validTiers)[number])
      ? (parsed.qualityTier as GarageSaveData['qualityTier'])
      : perfFlag
        ? 'low'
        : DEFAULT_SAVE_DATA.qualityTier;
    const parsedTimeOfDay = VALID_TIME_OF_DAY.includes(parsed.timeOfDay as TimeOfDayId)
      ? (parsed.timeOfDay as TimeOfDayId)
      : DEFAULT_SAVE_DATA.timeOfDay;
    return {
      coins: typeof parsed.coins === 'number' ? Math.max(0, parsed.coins) : DEFAULT_SAVE_DATA.coins,
      unlockedVehicles:
        Array.isArray(parsed.unlockedVehicles) && parsed.unlockedVehicles.length > 0
          ? parsed.unlockedVehicles.filter((v): v is VehicleId => v in VEHICLES)
          : ['namma-auto'],
      selectedVehicle:
        parsed.selectedVehicle && parsed.selectedVehicle in VEHICLES
          ? parsed.selectedVehicle
          : 'namma-auto',
      selectedMission:
        parsed.selectedMission && parsed.selectedMission in MISSIONS
          ? parsed.selectedMission
          : 'silk-board',
      steeringSensitivity:
        parsed.steeringSensitivity && parsed.steeringSensitivity in STEERING_PROFILES
          ? parsed.steeringSensitivity
          : 'realistic',
      trafficMode:
        parsed.trafficMode === 'auto' ||
        parsed.trafficMode === 'off-peak' ||
        parsed.trafficMode === 'moderate' ||
        parsed.trafficMode === 'peak-jam'
          ? parsed.trafficMode
          : 'auto',
      radioStation:
        parsed.radioStation === 'off' ||
        BENGALURU_FM_STATIONS.some((s) => s.id === parsed.radioStation)
          ? (parsed.radioStation as RadioStationId)
          : 'radio-mirchi',
      performanceMode: parsedTier === 'low' ? true : perfFlag,
      qualityTier: parsedTier,
      timeOfDay: parsedTimeOfDay,
      bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
    };
  } catch {
    return { ...DEFAULT_SAVE_DATA };
  }
}

export function persistSaveData(data: GarageSaveData): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }
  } catch {
    // ignore quota errors
  }
}

// ============================================================================
// Spring-Mass-Damper Suspension & Road Surface Roughness Model
// ============================================================================

export function createInitialSuspensionState(): SuspensionState {
  return {
    heave: 0,
    heaveVel: 0,
    pitch: 0,
    pitchVel: 0,
    roll: 0,
    rollVel: 0,
  };
}

export function getRoadSurfaceIntensityAt(
  x: number,
  z: number,
): {
  intensity: number;
  surfaceType:
    | 'asphalt-smooth'
    | 'asphalt-patched'
    | 'flyover-joint'
    | 'cobble-plaza'
    | 'shoulder-rough';
  bumpSignal: number;
} {
  const elev = getFlyoverElevationAt(x, z);
  if (elev > 0.35) {
    // Periodic bridge deck expansion joints every ~18m
    const along = Math.abs(x) < 12 ? z : Math.abs(x - 440) < 12 ? z : x;
    const phase = Math.abs(((along % 18) + 18) % 18 - 9);
    const jointPulse = phase < 0.7 ? (0.7 - phase) / 0.7 : 0;
    const ripple = Math.sin(x * 0.42 + z * 0.37) * 0.35 + jointPulse * 1.45;
    return {
      intensity: 0.45 + jointPulse * 0.65,
      surfaceType: 'flyover-joint',
      bumpSignal: ripple,
    };
  }

  // Cobble / interlocking paver plaza near Vidhana Soudha & KBS Majestic edge
  if (
    (x >= -425 && x <= -315 && z >= -202 && z <= -18) ||
    (x >= -320 && x <= -215 && z >= -130 && z <= -15)
  ) {
    const cobble =
      Math.sin(x * 2.4) * Math.cos(z * 2.4) * 0.45 + Math.sin((x + z) * 1.3) * 0.25;
    return {
      intensity: 0.68,
      surfaceType: 'cobble-plaza',
      bumpSignal: cobble,
    };
  }

  // Primary avenues: smoother asphalt in center lanes, rougher near curb shoulders
  const minPrimaryDist = Math.min(
    ...AVENUE_COORDS.map((c) => Math.min(Math.abs(x - c), Math.abs(z - c))),
  );
  if (minPrimaryDist <= 7.8) {
    const ripple =
      Math.sin(x * 0.55 + z * 0.31) * 0.22 + Math.cos(x * 1.1 - z * 0.85) * 0.14;
    return {
      intensity: 0.24,
      surfaceType: 'asphalt-smooth',
      bumpSignal: ripple,
    };
  }
  if (minPrimaryDist <= PRIMARY_ROAD_HALF_WIDTH) {
    const ripple =
      Math.sin(x * 0.95 + z * 0.72) * 0.42 + Math.cos(x * 1.9 + z * 1.4) * 0.26;
    return {
      intensity: 0.54,
      surfaceType: 'shoulder-rough',
      bumpSignal: ripple,
    };
  }

  // Secondary neighborhood streets (Church St, Brigade Rd, 12th Main): patched tarmac
  const ripple =
    Math.sin(x * 1.2 + z * 0.92) * 0.52 + Math.cos(x * 2.1 - z * 1.65) * 0.34;
  return {
    intensity: 0.76,
    surfaceType: 'asphalt-patched',
    bumpSignal: ripple,
  };
}

/**
 * 2nd-order Spring-Mass-Damper chassis suspension solver:
 * F = -k * x - c * v + roadExcitation
 * Computes vertical heave offset (m), longitudinal squat/dive pitch (rad), and lateral body roll (rad).
 */
export function stepSuspensionSpringDamper(
  susp: SuspensionState,
  params: {
    speedMs: number;
    prevSpeedMs: number;
    steerNorm: number;
    surfaceIntensity: number;
    bumpSignal: number;
    bumpImpulse?: number;
    springK?: number;
    damperC?: number;
  },
  dt: number,
): SuspensionState {
  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
  const subSteps = 2;
  const h = clampedDt / subSteps;

  const kHeave = params.springK ?? 82;
  const cHeave = params.damperC ?? 14.5;
  const kPitch = 64;
  const cPitch = 12.2;
  const kRoll = 70;
  const cRoll = 12.8;

  const absSpeed = Math.abs(params.speedMs);
  const speedRatio = Math.min(1.4, absSpeed / 18);
  const accelMs2 = Math.max(-18, Math.min(18, (params.speedMs - params.prevSpeedMs) / clampedDt));

  // Road micro-bump vertical force scaled by surface texture intensity & vehicle speed
  const roadExcitation =
    params.bumpSignal * params.surfaceIntensity * (0.28 + speedRatio * 2.2) +
    (params.bumpImpulse ?? 0);

  // Squat on acceleration (+pitch), dive on braking (-pitch), roll outward in corners
  const pitchTorque = accelMs2 * 0.24 + params.bumpSignal * params.surfaceIntensity * speedRatio * 0.45;
  const rollTorque =
    -params.steerNorm * Math.min(1.2, absSpeed / 12) * 2.6 +
    Math.sin(params.bumpSignal * 2.1) * params.surfaceIntensity * speedRatio * 0.35;

  let heave = susp.heave;
  let heaveVel = susp.heaveVel + (params.bumpImpulse ?? 0) * 0.35;
  let pitch = susp.pitch;
  let pitchVel = susp.pitchVel;
  let roll = susp.roll;
  let rollVel = susp.rollVel;

  for (let i = 0; i < subSteps; i++) {
    const aHeave = -kHeave * heave - cHeave * heaveVel + roadExcitation;
    heaveVel += aHeave * h;
    heave += heaveVel * h;

    const aPitch = -kPitch * pitch - cPitch * pitchVel + pitchTorque;
    pitchVel += aPitch * h;
    pitch += pitchVel * h;

    const aRoll = -kRoll * roll - cRoll * rollVel + rollTorque;
    rollVel += aRoll * h;
    roll += rollVel * h;
  }

  return {
    heave: Math.max(-0.12, Math.min(0.12, heave)),
    heaveVel: Math.max(-2.5, Math.min(2.5, heaveVel)),
    pitch: Math.max(-0.085, Math.min(0.085, pitch)),
    pitchVel: Math.max(-2.0, Math.min(2.0, pitchVel)),
    roll: Math.max(-0.095, Math.min(0.095, roll)),
    rollVel: Math.max(-2.0, Math.min(2.0, rollVel)),
  };
}

// ============================================================================
// GTA-Style On-Foot Movement, City Errands & Optional Auto-Drive
// ============================================================================

export interface CityErrandPoint {
  id: string;
  title: string;
  locationLabel: string;
  x: number;
  z: number;
  rewardCoins: number;
}

export const CITY_ERRANDS: CityErrandPoint[] = [
  {
    id: 'kbs-chai',
    title: 'Pick up Filter Coffee & Bus Pass at KBS Majestic Stall',
    locationLabel: 'Kempegowda Bus Station (KBS)',
    x: -368,
    z: -132,
    rewardCoins: 80,
  },
  {
    id: 'vidhana-courtyard',
    title: 'Deliver Secretariat Dispatch to Vidhana Soudha Forecourt',
    locationLabel: 'Vidhana Soudha Grounds',
    x: -242,
    z: -72,
    rewardCoins: 95,
  },
  {
    id: 'cubbon-bandstand',
    title: 'Meet Commuter Contact near Cubbon Park Bandstand',
    locationLabel: 'Cubbon Park Central',
    x: -66,
    z: -145,
    rewardCoins: 85,
  },
  {
    id: 'indiranagar-darshini',
    title: 'Collect Hot Masala Dosa Order at Indiranagar 100ft Rd',
    locationLabel: 'Indiranagar 100ft Road',
    x: 234,
    z: -48,
    rewardCoins: 90,
  },
  {
    id: 'kr-market-flowers',
    title: 'Pick up Jasmine Garlands at KR Market Heritage Bazaar',
    locationLabel: 'KR Market Plaza',
    x: -378,
    z: 266,
    rewardCoins: 85,
  },
];

export function stepOnFootMovement(
  pos: { x: number; y: number; z: number; yaw: number },
  move: { forward: number; strafe: number; sprint: boolean },
  dt: number,
): { x: number; y: number; z: number; yaw: number; speedMs: number } {
  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
  const mag = Math.hypot(move.forward, move.strafe);
  if (mag < 0.01) {
    return {
      x: pos.x,
      y: getFlyoverElevationAt(pos.x, pos.z),
      z: pos.z,
      yaw: pos.yaw,
      speedMs: 0,
    };
  }

  const nf = move.forward / Math.max(1, mag);
  const ns = move.strafe / Math.max(1, mag);
  const walkSpeed = move.sprint ? 7.6 : 4.2;

  // Compute movement in world frame relative to current facing yaw (or steer directly)
  const yawSpeed = 3.1;
  const nextYaw = pos.yaw - ns * yawSpeed * clampedDt;
  const dirX = -Math.sin(nextYaw);
  const dirZ = -Math.cos(nextYaw);
  const candX = Math.max(-CITY_BOUND, Math.min(CITY_BOUND, pos.x + dirX * nf * walkSpeed * clampedDt));
  const candZ = Math.max(-CITY_BOUND, Math.min(CITY_BOUND, pos.z + dirZ * nf * walkSpeed * clampedDt));

  let outX = pos.x;
  let outZ = pos.z;
  if (!isCollidingCityBuilding(candX, candZ)) {
    outX = candX;
    outZ = candZ;
  } else if (!isCollidingCityBuilding(candX, pos.z)) {
    outX = candX;
  } else if (!isCollidingCityBuilding(pos.x, candZ)) {
    outZ = candZ;
  }

  return {
    x: outX,
    y: getFlyoverElevationAt(outX, outZ),
    z: outZ,
    yaw: nextYaw,
    speedMs: Math.abs(nf) > 0.05 ? Math.abs(nf) * walkSpeed : 0.4,
  };
}

export function computeAutoCruiseInput(
  car: { x: number; z: number; yaw: number; speed: number },
  gpsPath: Array<{ x: number; z: number }>,
  params: {
    redLightAhead: boolean;
    vehicleGapAhead: number;
    maxCruiseSpeedMs: number;
  },
): DrivingInput {
  let targetPt = gpsPath[gpsPath.length - 1] ?? { x: car.x, z: car.z - 25 };
  for (let i = 1; i < gpsPath.length; i++) {
    const d = Math.hypot(gpsPath[i].x - car.x, gpsPath[i].z - car.z);
    if (d > 14) {
      targetPt = gpsPath[i];
      break;
    }
  }

  const dx = targetPt.x - car.x;
  const dz = targetPt.z - car.z;
  const distToTarget = Math.hypot(dx, dz);

  // Vehicle yaw convention: 0 = -Z (North), -PI/2 = +X (East)
  const desiredYaw = Math.atan2(-dx, -dz);
  let yawErr = desiredYaw - car.yaw;
  while (yawErr > Math.PI) yawErr -= Math.PI * 2;
  while (yawErr < -Math.PI) yawErr += Math.PI * 2;

  // Negative steerTarget turns Left (+yaw), positive steerTarget turns Right (-yaw)
  const steerTarget = Math.max(-1, Math.min(1, -yawErr / 0.55));
  const indicator: IndicatorState =
    steerTarget < -0.35 ? 'left' : steerTarget > 0.35 ? 'right' : 'none';

  const turnPenalty = Math.abs(yawErr) > 0.45 ? 0.52 : 1.0;
  const gapCap =
    params.vehicleGapAhead < 11
      ? 0
      : params.vehicleGapAhead < 22
        ? Math.max(3, (params.vehicleGapAhead - 10) * 0.9)
        : params.maxCruiseSpeedMs;
  const targetSpeed = params.redLightAhead
    ? 0
    : Math.min(params.maxCruiseSpeedMs * turnPenalty, gapCap, distToTarget < 12 ? 3.5 : 99);

  const brake = car.speed > targetSpeed + 1.8 || (params.redLightAhead && car.speed > 0.4);
  const gas = !brake && car.speed < targetSpeed - 0.5 && distToTarget > 3.5;

  return {
    gas,
    brake,
    handbrake: false,
    steerTarget,
    gear: 'D',
    indicator,
  };
}

