export type VehicleId =
  | 'namma-auto'
  | 'city-hatchback'
  | 'yellow-cab'
  | 'bengaluru-suv';

export type MissionId =
  | 'silk-board'
  | 'indiranagar-parking'
  | 'mg-road-fuel'
  | 'nice-road'
  | 'free-roam';

export type GameState = 'title' | 'playing' | 'paused' | 'gameover';
export type CameraMode = 'chase' | 'cockpit';
export type WeatherMode = 'sunny' | 'rain';
export type PlayerMode = 'driving' | 'on-foot';
export type Gear = 'D' | 'R';
export type IndicatorState = 'none' | 'left' | 'right';
export type SteeringSensitivity = 'chill' | 'realistic' | 'sport';
export type TrafficMode = 'auto' | 'off-peak' | 'moderate' | 'peak-jam';
export type RadioStationId =
  | 'off'
  | 'radio-city'
  | 'big-fm'
  | 'red-fm'
  | 'radio-mirchi'
  | 'air-rainbow'
  | 'fever-fm';

export interface SuspensionState {
  heave: number; // vertical sprung body offset (meters)
  heaveVel: number; // m/s
  pitch: number; // longitudinal pitch (radians)
  pitchVel: number; // rad/s
  roll: number; // lateral roll (radians)
  rollVel: number; // rad/s
}

export interface FmStationInfo {
  id: RadioStationId;
  freq: string;
  name: string;
  tagline: string;
  genre: string;
  bpm: number;
  accentColor: string;
}

export interface TrafficCorridorState {
  id: string;
  label: string;
  axis: 'NS' | 'EW';
  coord: number;
  congestion: number; // 0..1
  incidentText: string | null;
}

export interface DynamicTrafficSummary {
  mode: TrafficMode;
  phaseLabel: string; // e.g. "Evening IT Rush", "Silk Board Gridlock", "Breezy Off-Peak"
  overallDensity: number; // 0..1
  activeVehicleCount: number;
  estimatedDelayMinutes: number;
  jammedCorridorLabel: string | null;
  corridors: TrafficCorridorState[];
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  kannadaTag: string;
  plateNumber: string;
  isCommercial: boolean;
  subtitle: string;
  price: number;
  maxSpeedKmh: number;
  reverseMaxKmh: number;
  accel: number;
  brakeDecel: number;
  turnRate: number;
  wheelbase: number;
  width: number;
  length: number;
  fuelEfficiency: number;
  maxHealth: number;
  primaryColor: string;
  accentColor: string;
  handlingLabel: string;
}

export interface MissionConfig {
  id: MissionId;
  name: string;
  kannadaTitle: string;
  subtitle: string;
  routeLabel: string;
  startX: number;
  startZ: number;
  startYaw: number; // radians, 0 = -Z (North), -PI/2 = +X (East), +PI/2 = -X (West), PI = +Z (South)
  destX: number;
  destZ: number;
  destRadius: number;
  timeLimit: number;
  initialFuel: number;
  trafficDensity: number;
  rewardCoins: number;
  isParkingMission: boolean;
  isFreeRoam: boolean;
  parkingSlot?: {
    x: number;
    z: number;
    yaw: number;
    width: number;
    length: number;
    requiredHoldSec: number;
  };
}

export interface PhysicsState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number; // forward/backward m/s along heading
  lateralVel: number; // m/s drift slip velocity
  steerAngle: number;
  wheelSpin: number;
  bounceVelY: number;
  pitch: number; // suspension pitch radians
  roll: number; // suspension roll radians
  fuel: number;
  health: number;
  distanceTraveled: number; // odometer meters
  parkingHoldTime: number;
  gearNumber: number; // 1..5 in D, -1 in R, 0 neutral
  prevRoadId: string;
  lastLaneBucket: number;
}

export interface DrivingInput {
  gas: boolean;
  brake: boolean;
  handbrake: boolean;
  steerTarget: number; // -1 (left) .. +1 (right)
  gear: Gear;
  indicator: IndicatorState;
}

export interface RunStats {
  missionId: MissionId;
  vehicleId: VehicleId;
  victory: boolean;
  failReason: string;
  timeRemaining: number;
  elapsedTime: number;
  distanceTraveled: number;
  targetDistance: number;
  fuelRemaining: number;
  healthRemaining: number;
  maxHealth: number;
  collisions: number;
  indicatorBonuses: number;
  smoothCoins: number;
  totalCoinsEarned: number;
  topSpeedKmh: number;
  score: number;
}

export interface MinimapTrafficDot {
  x: number;
  z: number;
  yaw: number;
  kind: string;
}

export interface MinimapSignalDot {
  x: number;
  z: number;
  nsGreen: boolean;
}

export interface HudSnapshot {
  speedKmh: number;
  gear: Gear;
  gearNumber: number;
  fuel: number;
  health: number;
  maxHealth: number;
  timeRemaining: number;
  progressPct: number;
  distanceToDestMeters: number;
  odometerMeters: number;
  runCoins: number;
  totalCoins: number;
  indicator: IndicatorState;
  indicatorBlinkOn: boolean;
  steerAngleNorm: number;
  parkingPct: number;
  parkingInZone: boolean;
  feedbackText: string;
  feedbackTone: 'good' | 'warn' | 'bad' | 'info';
  zoneName: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  destX: number;
  destZ: number;
  gpsPath: Array<{ x: number; z: number }>;
  trafficDots: MinimapTrafficDot[];
  signalDots: MinimapSignalDot[];
  isFreeRoam: boolean;
  trafficSummary: DynamicTrafficSummary;
  routeEtaSeconds: number;
  routeDelaySeconds: number;
  playerMode: PlayerMode;
  autoDrive: boolean;
  canEnterVehicle: boolean;
  canInteractPlace: boolean;
  interactPrompt: string | null;
  activeErrandLabel: string | null;
  errandsCompleted: number;
  placesVisited: number;
}

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra' | 'auto';
export type ResolvedQualityTier = 'low' | 'medium' | 'high' | 'ultra';
export type TimeOfDayId = 'morning' | 'afternoon' | 'golden-hour' | 'dusk' | 'night';

export type TrafficKind =
  | 'bmtc-bus'
  | 'ksrtc-bus'
  | 'ac-vajra-bus'
  | 'ai-auto'
  | 'scooter'
  | 'delivery-scooter'
  | 'hatchback'
  | 'sedan-cab'
  | 'suv'
  | 'police-suv'
  | 'tempo'
  | 'water-tanker';

export interface PerfMetricsSnapshot {
  fps: number;
  frameMs: number;
  jsMs: number;
  drawCalls: number;
  triangles: number;
  textures: number;
  geometries: number;
  qualityTier: QualityTier;
  effectiveTier: ResolvedQualityTier;
  renderScale: number;
  visibleTraffic: number;
  totalTraffic: number;
  visibleNpcs: number;
  totalNpcs: number;
  frustumCulledCount: number;
  autoScalerReason: string;
}

export interface GarageSaveData {
  coins: number;
  unlockedVehicles: VehicleId[];
  selectedVehicle: VehicleId;
  selectedMission: MissionId;
  steeringSensitivity: SteeringSensitivity;
  trafficMode: TrafficMode;
  radioStation: RadioStationId;
  performanceMode: boolean;
  qualityTier: QualityTier;
  timeOfDay: TimeOfDayId;
  bestScores: Partial<Record<MissionId, number>>;
}
