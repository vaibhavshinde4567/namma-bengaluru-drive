import type { CameraMode, MissionId, TimeOfDayId, WeatherMode } from './types';

export type ReferencePresetId =
  | 'vidhana-title'
  | 'mg-road-chase'
  | 'silk-board-flyover'
  | 'indiranagar-100ft'
  | 'rain-night-chase'
  | 'cockpit'
  | 'kbs-majestic';

export interface ReferenceCameraPreset {
  id: ReferencePresetId;
  label: string;
  referenceRef: string;
  missionId: MissionId;
  cameraMode: CameraMode;
  weather: WeatherMode;
  timeOfDay: TimeOfDayId;
  /** Vehicle spawn placement on a valid drivable road */
  vehicleX: number;
  vehicleY: number;
  vehicleZ: number;
  vehicleYaw: number;
  /** Explicit camera placement override (for chase/scenic comparison shots) */
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  fov: number;
  useVehicleCameraRig: boolean;
}

export const REFERENCE_PRESETS: Record<ReferencePresetId, ReferenceCameraPreset> = {
  'vidhana-title': {
    id: 'vidhana-title',
    label: 'Vidhana Soudha Title Vista',
    referenceRef: 'REF-01 / REF-03',
    missionId: 'free-roam',
    cameraMode: 'chase',
    weather: 'sunny',
    timeOfDay: 'golden-hour',
    vehicleX: -224.2,
    vehicleY: 0,
    vehicleZ: 105,
    vehicleYaw: 0,
    camX: -195,
    camY: 9.5,
    camZ: 18,
    lookX: -272,
    lookY: 16,
    lookZ: 0,
    fov: 54,
    useVehicleCameraRig: false,
  },
  'mg-road-chase': {
    id: 'mg-road-chase',
    label: 'MG Road & Cubbon Vista Chase',
    referenceRef: 'REF-07',
    missionId: 'mg-road-fuel',
    cameraMode: 'chase',
    weather: 'sunny',
    timeOfDay: 'dusk',
    vehicleX: -120,
    vehicleY: 0,
    vehicleZ: 4.2,
    vehicleYaw: -Math.PI / 2,
    camX: -129,
    camY: 4.1,
    camZ: 4.2,
    lookX: -92,
    lookY: 2.2,
    lookZ: 4.2,
    fov: 58,
    useVehicleCameraRig: true,
  },
  'silk-board-flyover': {
    id: 'silk-board-flyover',
    label: 'Silk Board Flyover Ramp',
    referenceRef: 'Phase 0 Baseline',
    missionId: 'silk-board',
    cameraMode: 'chase',
    weather: 'sunny',
    timeOfDay: 'afternoon',
    vehicleX: -3.5,
    vehicleY: 5.5,
    vehicleZ: 438,
    vehicleYaw: 0,
    camX: -3.5,
    camY: 9.6,
    camZ: 447.2,
    lookX: -3.5,
    lookY: 6.5,
    lookZ: 410,
    fov: 58,
    useVehicleCameraRig: true,
  },
  'indiranagar-100ft': {
    id: 'indiranagar-100ft',
    label: 'Indiranagar 100ft Rd Neighbourhood',
    referenceRef: 'REF-04',
    missionId: 'indiranagar-parking',
    cameraMode: 'chase',
    weather: 'sunny',
    timeOfDay: 'morning',
    vehicleX: 220,
    vehicleY: 0,
    vehicleZ: 4.2,
    vehicleYaw: -Math.PI / 2,
    camX: 211,
    camY: 3.9,
    camZ: 4.2,
    lookX: 252,
    lookY: 2.0,
    lookZ: 4.2,
    fov: 56,
    useVehicleCameraRig: true,
  },
  'rain-night-chase': {
    id: 'rain-night-chase',
    label: 'MG Road Rain Evening Chase',
    referenceRef: 'REF-02 / REF-05',
    missionId: 'mg-road-fuel',
    cameraMode: 'chase',
    weather: 'rain',
    timeOfDay: 'night',
    vehicleX: -48,
    vehicleY: 0,
    vehicleZ: 4.2,
    vehicleYaw: -Math.PI / 2,
    camX: -57,
    camY: 4.1,
    camZ: 4.2,
    lookX: -12,
    lookY: 2.0,
    lookZ: 4.2,
    fov: 58,
    useVehicleCameraRig: true,
  },
  cockpit: {
    id: 'cockpit',
    label: 'Driver Cockpit View',
    referenceRef: 'Phase 0 Baseline',
    missionId: 'silk-board',
    cameraMode: 'cockpit',
    weather: 'sunny',
    timeOfDay: 'morning',
    vehicleX: -3.5,
    vehicleY: 0,
    vehicleZ: 515,
    vehicleYaw: 0,
    camX: -3.5,
    camY: 1.5,
    camZ: 515,
    lookX: -3.5,
    lookY: 1.4,
    lookZ: 485,
    fov: 64,
    useVehicleCameraRig: true,
  },
  'kbs-majestic': {
    id: 'kbs-majestic',
    label: 'Kempegowda Bus Station (KBS) Hub',
    referenceRef: 'REF-06',
    missionId: 'free-roam',
    cameraMode: 'chase',
    weather: 'sunny',
    timeOfDay: 'afternoon',
    vehicleX: -435.8,
    vehicleY: 0,
    vehicleZ: -45,
    vehicleYaw: 0,
    camX: -456,
    camY: 38,
    camZ: 12,
    lookX: -368,
    lookY: 4,
    lookZ: -108,
    fov: 46,
    useVehicleCameraRig: false,
  },
};

export const REFERENCE_PRESET_ORDER: ReferencePresetId[] = [
  'vidhana-title',
  'mg-road-chase',
  'silk-board-flyover',
  'indiranagar-100ft',
  'rain-night-chase',
  'cockpit',
  'kbs-majestic',
];
