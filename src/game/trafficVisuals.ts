import type { AtmosphereState } from './atmosphere';
import type { TrafficKind, WeatherMode } from './types';

export interface VehicleLightVisualState {
  headlightsOn: boolean;
  headlampEmissiveIntensity: number;
  coneOpacity: number;
  brakeOnEmissiveIntensity: number;
  brakeIdleEmissiveIntensity: number;
  routeBoardEmissiveIntensity: number;
}

export interface TrafficLiverySpec {
  kind: TrafficKind;
  clearcoat: number;
  clearcoatRoughness: number;
  roughness: number;
  metalness: number;
  primaryColors: readonly number[];
}

export interface PedestrianStyleSpec {
  attire: 'saree' | 'kurta' | 'casual' | 'police';
  hasBackpack: boolean;
  hasShoulderBag: boolean;
  carriesUmbrellaInRain: boolean;
  umbrellaColorIndex: number;
  sareeColorIndex: number;
}

export function computeVehicleLightVisualState(
  atmo: Pick<AtmosphereState, 'headlightsOn' | 'timeOfDay' | 'weather'>,
): VehicleLightVisualState {
  const isNight = atmo.timeOfDay === 'night';
  const isDusk = atmo.timeOfDay === 'dusk';
  const isRain = atmo.weather === 'rain';
  const headlightsOn = atmo.headlightsOn || isNight || isDusk || isRain;

  const headlampEmissiveIntensity = isNight
    ? 2.8
    : isDusk
      ? 2.2
      : isRain
        ? 1.75
        : 0.12;

  const coneOpacity = isNight
    ? 0.14
    : isDusk
      ? 0.11
      : isRain
        ? 0.09
        : 0.0;

  const brakeIdleEmissiveIntensity = isNight
    ? 0.95
    : isDusk
      ? 0.72
      : isRain
        ? 0.58
        : 0.28;

  const brakeOnEmissiveIntensity = isNight || isDusk ? 2.9 : 2.3;

  const routeBoardEmissiveIntensity = isNight
    ? 1.65
    : isDusk
      ? 1.35
      : isRain
        ? 1.1
        : 0.68;

  return {
    headlightsOn,
    headlampEmissiveIntensity,
    coneOpacity,
    brakeOnEmissiveIntensity,
    brakeIdleEmissiveIntensity,
    routeBoardEmissiveIntensity,
  };
}

export const TRAFFIC_LIVERY_SPECS: Record<TrafficKind, TrafficLiverySpec> = {
  'bmtc-bus': {
    kind: 'bmtc-bus',
    clearcoat: 0.62,
    clearcoatRoughness: 0.18,
    roughness: 0.28,
    metalness: 0.25,
    primaryColors: [0x0284c7, 0x0369a1],
  },
  'ksrtc-bus': {
    kind: 'ksrtc-bus',
    clearcoat: 0.58,
    clearcoatRoughness: 0.2,
    roughness: 0.32,
    metalness: 0.22,
    primaryColors: [0xb91c1c],
  },
  'ac-vajra-bus': {
    kind: 'ac-vajra-bus',
    clearcoat: 0.78,
    clearcoatRoughness: 0.12,
    roughness: 0.22,
    metalness: 0.32,
    primaryColors: [0x0ea5e9, 0x38bdf8],
  },
  'ai-auto': {
    kind: 'ai-auto',
    clearcoat: 0.75,
    clearcoatRoughness: 0.14,
    roughness: 0.26,
    metalness: 0.22,
    primaryColors: [0x15803d, 0x18181b],
  },
  scooter: {
    kind: 'scooter',
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    roughness: 0.22,
    metalness: 0.35,
    primaryColors: [0xdc2626, 0x0284c7, 0x334155, 0xf8fafc, 0xf59e0b],
  },
  'delivery-scooter': {
    kind: 'delivery-scooter',
    clearcoat: 0.82,
    clearcoatRoughness: 0.12,
    roughness: 0.24,
    metalness: 0.32,
    primaryColors: [0xdc2626, 0x1e293b, 0xf8fafc],
  },
  hatchback: {
    kind: 'hatchback',
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    roughness: 0.16,
    metalness: 0.45,
    // Includes iconic vintage cyan Bengaluru Padmini/Ambassador (REF-11) alongside modern city cars
    primaryColors: [0xf8fafc, 0x3898b8, 0xb91c1c, 0x475569],
  },
  'sedan-cab': {
    kind: 'sedan-cab',
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    roughness: 0.16,
    metalness: 0.45,
    primaryColors: [0xe2e8f0, 0xcbd5e1],
  },
  suv: {
    kind: 'suv',
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    roughness: 0.16,
    metalness: 0.48,
    primaryColors: [0x1e293b, 0x475569, 0xf1f5f9, 0x3f2e21],
  },
  'police-suv': {
    kind: 'police-suv',
    clearcoat: 0.88,
    clearcoatRoughness: 0.09,
    roughness: 0.18,
    metalness: 0.42,
    primaryColors: [0xf8fafc],
  },
  tempo: {
    kind: 'tempo',
    clearcoat: 0.42,
    clearcoatRoughness: 0.24,
    roughness: 0.36,
    metalness: 0.18,
    primaryColors: [0xfacc15],
  },
  'water-tanker': {
    kind: 'water-tanker',
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
    roughness: 0.42,
    metalness: 0.28,
    primaryColors: [0x0369a1],
  },
};

export function getTrafficLiverySpec(kind: TrafficKind): TrafficLiverySpec {
  return TRAFFIC_LIVERY_SPECS[kind];
}

export function pickPedestrianStyle(
  seed: number,
  isPolice: boolean,
  _weather: WeatherMode = 'sunny',
): PedestrianStyleSpec {
  if (isPolice) {
    return {
      attire: 'police',
      hasBackpack: false,
      hasShoulderBag: false,
      carriesUmbrellaInRain: false,
      umbrellaColorIndex: 0,
      sareeColorIndex: 0,
    };
  }
  const mod = Math.abs(seed) % 10;
  const attire: PedestrianStyleSpec['attire'] =
    mod < 3 ? 'saree' : mod < 6 ? 'kurta' : 'casual';
  const hasBackpack = attire !== 'saree' && seed % 3 === 0;
  const hasShoulderBag = !hasBackpack && seed % 4 === 1;
  const carriesUmbrellaInRain = seed % 5 !== 0; // ~80% of walkers carry an umbrella when raining
  return {
    attire,
    hasBackpack,
    hasShoulderBag,
    carriesUmbrellaInRain,
    umbrellaColorIndex: Math.abs(seed * 3) % 5,
    sareeColorIndex: Math.abs(seed * 7) % 6,
  };
}
