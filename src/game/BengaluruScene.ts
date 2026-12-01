import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BengaluruAudioEngine } from './audio';
import {
  computeAtmosphereState,
  createOutdoorEnvironmentMap,
  type AtmosphereState,
} from './atmosphere';
import { isSpecialParkZone } from './cityLayout';
import { createBengaluruWorld, type BengaluruCityWorld } from './environment';
import { FilmicGradeShader, computePostProcessState } from './materials';
import { createPedestrianSystem, type PedestrianSystem } from './npcs';
import {
  computeDynamicChaseFov,
  computeTireVfxRate,
  findNearestBoardableTraffic,
  findNearestInteractivePlace,
} from './openWorld';
import {
  AVENUE_COORDS,
  BENGALURU_FM_STATIONS,
  CITY_BOUND,
  CITY_ERRANDS,
  MAX_STEER_RAD,
  MISSIONS,
  VEHICLES,
  checkBoxOverlap,
  computeAutoCruiseInput,
  computeGpsRoute,
  computeMissionOutcome,
  computeRouteEtaAndDelay,
  createInitialPhysicsState,
  createInitialSuspensionState,
  createTrafficSimState,
  evaluateParkingAlignment,
  getCorridorCongestionAt,
  getFlyoverElevationAt,
  getNextRadioStation,
  getRoadSurfaceIntensityAt,
  getZoneNameAt,
  scoreLaneChange,
  stepOnFootMovement,
  stepSuspensionSpringDamper,
  stepTrafficSim,
  stepVehiclePhysics,
  summarizeTrafficSim,
  type TrafficSimState,
} from './rules';
import {
  QUALITY_TIERS,
  createAutoQualityScaler,
  resolveEffectiveTier,
  stepAutoQualityScaler,
  tierToPerformanceMode,
  type AutoQualityScalerState,
} from './quality';
import {
  REFERENCE_PRESETS,
  type ReferencePresetId,
} from './referenceHarness';
import { createContactShadowTexture } from './textures';
import type {
  CameraMode,
  DrivingInput,
  GameState,
  HudSnapshot,
  IndicatorState,
  MissionConfig,
  MissionId,
  PerfMetricsSnapshot,
  PhysicsState,
  PlayerMode,
  QualityTier,
  RadioStationId,
  ResolvedQualityTier,
  RunStats,
  SteeringSensitivity,
  SuspensionState,
  TimeOfDayId,
  TrafficMode,
  VehicleId,
  WeatherMode,
} from './types';
import {
  createPlayerPedestrian,
  createPlayerVehicle,
  createTrafficVehicle,
  syncTrafficVisualMaterials,
  TRAFFIC_LIGHT_MATS,
  type BuiltPlayerPedestrian,
  type BuiltTrafficVehicle,
  type BuiltVehicle,
  type TrafficKind,
} from './vehicles';

interface TrafficActor {
  kind: TrafficKind;
  mesh: BuiltTrafficVehicle;
  activeInPool: boolean;
  axis: 'NS' | 'EW';
  avenueCoord: number;
  dir: 1 | -1; // NS: -1 = North (-Z), +1 = South (+Z). EW: +1 = East (+X), -1 = West (-X)
  laneSlot: 0 | 1; // 0 = inner lane, 1 = outer lane
  lateralOffset: number;
  isSecondary: boolean;
  minAlong: number;
  maxAlong: number;
  x: number;
  y: number;
  z: number;
  baseSpeed: number;
  currentSpeed: number;
  braking: boolean;
  blinking: IndicatorState;
  weaveTimer: number;
  honkCooldown: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _toCar = new THREE.Vector3();
const _dummyMat = new THREE.Matrix4();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3(1, 1, 1);
const _dummyPos = new THREE.Vector3();
const _frustum = new THREE.Frustum();
const _projScreenMatrix = new THREE.Matrix4();
const _cullSphere = new THREE.Sphere(new THREE.Vector3(), 3.4);

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getTrafficLateralCoord(
  axis: 'NS' | 'EW',
  dir: 1 | -1,
  laneSlot: 0 | 1,
  isSecondary = false,
): number {
  const dist = isSecondary ? 2.6 : laneSlot === 0 ? 3.5 : 7.0;
  if (axis === 'NS') {
    // Northbound (-Z) keeps to x = -dist; Southbound (+Z) keeps to x = +dist
    return dir === -1 ? -dist : dist;
  }
  // Eastbound (+X) keeps to z = +dist; Westbound (-X) keeps to z = -dist
  return dir === 1 ? dist : -dist;
}

function getTrafficYaw(axis: 'NS' | 'EW', dir: 1 | -1): number {
  if (axis === 'NS') {
    return dir === -1 ? 0 : Math.PI;
  }
  return dir === 1 ? -Math.PI / 2 : Math.PI / 2;
}

export interface SceneCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onMissionEnd: (stats: RunStats) => void;
  onRequestPause: () => void;
  onToggleCamera: () => void;
  onToggleWeather: () => void;
  onToggleMute: () => void;
  onTogglePhotoMode: () => void;
  onToggleCityMap?: () => void;
  onRadioChange?: (station: RadioStationId) => void;
  onPerfUpdate?: (perf: PerfMetricsSnapshot) => void;
  onTogglePerfOverlay?: () => void;
  onAtmosphereSync?: (timeOfDay: TimeOfDayId, weather: WeatherMode) => void;
  onInputSync: (input: DrivingInput) => void;
}

export class BengaluruSceneController {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  public audio: BengaluruAudioEngine;

  private renderer!: THREE.WebGLRenderer;
  private composer!: EffectComposer;
  private renderPass!: RenderPass;
  private bloomPass!: UnrealBloomPass;
  private bokehPass!: BokehPass;
  private outputPass!: OutputPass;
  private filmicPass!: ShaderPass;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private world!: BengaluruCityWorld;
  private pedestrians!: PedestrianSystem;
  private shadowTex!: THREE.Texture;
  private maxAniso = 4;

  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;
  private lastTickMs = performance.now();

  private gameState: GameState = 'title';
  private externalPaused = false;
  private photoMode = false;
  private prevBeaconVisible = false;
  private prevParkingVisible = false;
  private missionId: MissionId = 'silk-board';
  private vehicleId: VehicleId = 'namma-auto';
  private cameraMode: CameraMode = 'chase';
  private weather: WeatherMode = 'sunny';
  private timeOfDay: TimeOfDayId = 'golden-hour';
  private currentAtmo: AtmosphereState = computeAtmosphereState('golden-hour', 'sunny');
  private outdoorEnvCache = new Map<string, THREE.Texture>();
  private csm: CSM | null = null;
  private csmCascadesCount = 0;
  private csmMaterials = new WeakSet<THREE.Material>();
  private lastCsmFov = 60;
  private totalCoins = 150;
  private steeringSensitivity: SteeringSensitivity = 'realistic';
  private trafficMode: TrafficMode = 'auto';
  private radioStation: RadioStationId = 'radio-mirchi';
  private performanceMode = false;
  private qualityTier: QualityTier = 'high';
  private autoScaler: AutoQualityScalerState = createAutoQualityScaler('high');
  private appliedShadowSize = 1024;
  private perfFrameEmaMs = 16.6;
  private perfJsEmaMs = 2.5;
  private perfEmitAccum = 0;
  private trafficVisibleCount = 0;
  private trafficFrustumCulledCount = 0;
  private activeHarnessPreset: ReferencePresetId | null = null;
  private harnessViewLocked = false;
  private forcePostHarness = false;
  private trafficSim: TrafficSimState = createTrafficSimState('auto');
  private activeTrafficCount = 20;
  private camYaw = 0;

  private playerMesh: BuiltVehicle | null = null;
  private pedMesh!: BuiltPlayerPedestrian;
  private physics!: PhysicsState;
  private suspensionState: SuspensionState = createInitialSuspensionState();
  private prevSpeedMs = 0;
  private pendingBumpImpulse = 0;
  private playerMode: PlayerMode = 'driving';
  private autoDrive = false;
  private pedState = { x: 0, y: 0, z: 0, yaw: 0, speedMs: 0, walkPhase: 0 };
  private errandIndex = 0;
  private errandsCompleted = 0;

  // Input state
  private keys = new Set<string>();
  private touchGas = false;
  private touchBrake = false;
  private touchHandbrake = false;
  private touchSteer: number | null = null;
  private gear: 'D' | 'R' = 'D';
  private indicator: IndicatorState = 'none';

  // Run counters
  private timeRemaining = 92;
  private elapsedTime = 0;
  private runCoins = 0;
  private smoothCoins = 0;
  private indicatorBonuses = 0;
  private collisions = 0;
  private topSpeedKmh = 0;
  private collisionCooldown = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private blinkTimer = 0;
  private blinkOn = false;
  private feedbackText = '';
  private feedbackTone: 'good' | 'warn' | 'bad' | 'info' = 'info';
  private feedbackTimer = 0;
  private hudEmitAccum = 0;
  private wiperPhase = 0;
  private tireVfxAccum = 0;
  private visitedZones = new Set<string>();
  private visitedPlaces = new Set<string>();
  private customDest: { x: number; z: number; label: string } | null = null;

  // Traffic pool
  private trafficPool: TrafficActor[] = [];

  // Particle ring buffer
  private particles: ParticleSlot[] = [];
  private particleMesh!: THREE.InstancedMesh;
  private particleCursor = 0;

  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    callbacks: SceneCallbacks,
    initial: {
      missionId: MissionId;
      vehicleId: VehicleId;
      weather: WeatherMode;
      timeOfDay?: TimeOfDayId;
      totalCoins: number;
      steeringSensitivity?: SteeringSensitivity;
      trafficMode?: TrafficMode;
      radioStation?: RadioStationId;
      performanceMode?: boolean;
      qualityTier?: QualityTier;
    },
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.missionId = initial.missionId;
    this.vehicleId = initial.vehicleId;
    this.weather = initial.weather;
    this.timeOfDay = initial.timeOfDay ?? 'golden-hour';
    this.currentAtmo = computeAtmosphereState(this.timeOfDay, this.weather);
    this.totalCoins = initial.totalCoins;
    this.steeringSensitivity = initial.steeringSensitivity ?? 'realistic';
    this.trafficMode = initial.trafficMode ?? 'auto';
    this.radioStation = initial.radioStation ?? 'radio-mirchi';
    this.qualityTier = initial.qualityTier ?? (initial.performanceMode ? 'low' : 'high');
    this.performanceMode = initial.performanceMode ?? tierToPerformanceMode(this.qualityTier);
    this.autoScaler = createAutoQualityScaler(
      this.qualityTier === 'auto' ? 'high' : this.qualityTier,
    );
    this.trafficSim = createTrafficSimState(this.trafficMode);
    this.audio = new BengaluruAudioEngine();
    this.audio.setRadioStation(this.radioStation, false);

    this.initScene();
    this.applyQualityConfig();
    this.bindEvents();
    this.startLoop();
  }

  private initScene(): void {
    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.currentAtmo.exposure;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.14, 1150);
    this.camera.position.set(-165, 13, 26);
    this.camera.lookAt(-266, 10, -2);

    this.hemiLight = new THREE.HemisphereLight(0x7fa8d6, 0x4d6b2a, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd599, 2.3);
    this.sunLight.position.set(62, 52, 44);
    this.sunLight.castShadow = false;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 190;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.shadowTex = createContactShadowTexture();
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = createBengaluruWorld(this.maxAniso, this.isSoftwareGl, this.shadowTex);
    this.scene.add(this.world.root);

    this.pedestrians = createPedestrianSystem(this.shadowTex, this.isSoftwareGl);
    this.scene.add(this.pedestrians.root);

    this.pedMesh = createPlayerPedestrian(this.shadowTex);
    this.pedMesh.root.visible = false;
    this.scene.add(this.pedMesh.root);

    // Pooled particle ring buffer
    const PARTICLE_CAP = 96;
    const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_CAP);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    for (let i = 0; i < PARTICLE_CAP; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        color: new THREE.Color(0xfacc15),
      });
      _dummyPos.set(0, -50, 0);
      _dummyScale.set(0.001, 0.001, 0.001);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      this.particleMesh.setMatrixAt(i, _dummyMat);
      this.particleMesh.setColorAt(i, this.particles[i].color);
    }

    // Build authentic Bengaluru traffic pool across all 12 vehicle classes (84 vehicles)
    const kinds: TrafficKind[] = [
      'bmtc-bus',
      'ai-auto',
      'delivery-scooter',
      'sedan-cab',
      'suv',
      'ksrtc-bus',
      'ai-auto',
      'scooter',
      'hatchback',
      'ac-vajra-bus',
      'police-suv',
      'scooter',
      'tempo',
      'ai-auto',
      'sedan-cab',
      'delivery-scooter',
      'suv',
      'ai-auto',
      'bmtc-bus',
      'hatchback',
      'scooter',
      'water-tanker',
      'ai-auto',
      'suv',
      'sedan-cab',
      'delivery-scooter',
      'ai-auto',
      'ksrtc-bus',
      'suv',
      'tempo',
      'scooter',
      'ai-auto',
      'hatchback',
      'police-suv',
      'ac-vajra-bus',
      'tempo',
      'ai-auto',
      'delivery-scooter',
      'sedan-cab',
      'bmtc-bus',
      'suv',
      'ai-auto',
      'scooter',
      'hatchback',
      'water-tanker',
      'ai-auto',
      'scooter',
      'suv',
      'ksrtc-bus',
      'sedan-cab',
      'ai-auto',
      'delivery-scooter',
      'suv',
      'tempo',
      'ai-auto',
      'bmtc-bus',
      'ac-vajra-bus',
      'hatchback',
      'police-suv',
      'delivery-scooter',
      'sedan-cab',
      'water-tanker',
      'ksrtc-bus',
      'ai-auto',
      // Secondary street cruisers (20 agile neighborhood vehicles)
      'ai-auto',
      'delivery-scooter',
      'sedan-cab',
      'ai-auto',
      'scooter',
      'suv',
      'tempo',
      'ai-auto',
      'delivery-scooter',
      'hatchback',
      'ai-auto',
      'scooter',
      'sedan-cab',
      'ai-auto',
      'delivery-scooter',
      'police-suv',
      'tempo',
      'ai-auto',
      'scooter',
      'hatchback',
    ];
    for (const kind of kinds) {
      const built = createTrafficVehicle(kind, this.shadowTex, this.maxAniso);
      this.scene.add(built.root);
      this.trafficPool.push({
        kind,
        mesh: built,
        activeInPool: true,
        axis: 'NS',
        avenueCoord: 0,
        dir: -1,
        laneSlot: 0,
        lateralOffset: -3.5,
        isSecondary: false,
        minAlong: -(CITY_BOUND - 15),
        maxAlong: CITY_BOUND - 15,
        x: 0,
        y: 0,
        z: -50,
        baseSpeed: 10,
        currentSpeed: 10,
        braking: false,
        blinking: 'none',
        weaveTimer: Math.random() * 4,
        honkCooldown: 0,
      });
    }

    this.rebuildCsm(QUALITY_TIERS[this.getEffectiveTier()].shadowsEnabled, QUALITY_TIERS[this.getEffectiveTier()].shadowMapSize, this.getEffectiveTier());
    this.applyAtmosphere();
    this.setupVehicle(this.vehicleId);
    this.resetMissionRun(this.missionId);

    const initW = Math.max(1, this.container.clientWidth || window.innerWidth);
    const initH = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    const pp = computePostProcessState(this.currentAtmo);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(initW, initH),
      pp.bloomStrength,
      pp.bloomRadius,
      pp.bloomThreshold,
    );
    this.composer.addPass(this.bloomPass);

    this.bokehPass = new BokehPass(this.scene, this.camera, {
      focus: 8.0,
      aperture: 0.00014,
      maxblur: 0.0042,
    });
    this.bokehPass.enabled = false;
    this.composer.addPass(this.bokehPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.filmicPass = new ShaderPass(FilmicGradeShader);
    this.composer.addPass(this.filmicPass);
    this.syncPostProcessing();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public setState(state: GameState): void {
    this.gameState = state;
    if (state !== 'playing') {
      if (this.photoMode) {
        this.setPhotoMode(false);
      }
      this.keys.clear();
      this.touchGas = false;
      this.touchBrake = false;
      this.touchHandbrake = false;
      this.touchSteer = null;
      this.audio.updateContinuous({
        playing: false,
        speedKmh: 0,
        gas: false,
        screechIntensity: 0,
        isRain: this.weather === 'rain',
      });
    } else {
      this.audio.unlock();
      this.lastTickMs = performance.now();
    }
  }

  public setExternalPaused(paused: boolean): void {
    this.externalPaused = paused;
    if (paused) {
      this.keys.clear();
      this.touchGas = false;
      this.touchBrake = false;
      this.touchHandbrake = false;
      this.touchSteer = null;
      this.audio.updateContinuous({
        playing: false,
        speedKmh: 0,
        gas: false,
        screechIntensity: 0,
        isRain: this.weather === 'rain',
      });
    } else {
      this.lastTickMs = performance.now();
      this.renderFrame();
    }
  }

  public spawnAtLocation(
    missionId: MissionId,
    x: number,
    z: number,
    yaw: number,
    label: string,
  ): void {
    this.resetMissionRun(missionId);
    this.physics.x = x;
    this.physics.z = z;
    this.physics.yaw = yaw;
    this.camYaw = yaw;
    this.physics.speed = 0;
    this.physics.lateralVel = 0;
    this.feedbackText = `Spawned at ${label}`;
    this.feedbackTone = 'good';
    this.feedbackTimer = 4.0;
    this.syncPlayerMesh(0);
    this.updateCamera(10);
    this.emitHudNow();
  }

  public setPhotoMode(enabled: boolean): void {
    if (this.photoMode === enabled) return;
    this.photoMode = enabled;
    if (enabled) {
      this.keys.clear();
      this.touchGas = false;
      this.touchBrake = false;
      this.touchHandbrake = false;
      this.touchSteer = null;
      this.audio.updateContinuous({
        playing: false,
        speedKmh: 0,
        gas: false,
        screechIntensity: 0,
        isRain: this.weather === 'rain',
      });
      this.prevBeaconVisible = this.world.destBeaconGroup.visible;
      this.prevParkingVisible = this.world.parkingZoneGroup.visible;
      this.world.destBeaconGroup.visible = false;
      this.world.parkingZoneGroup.visible = false;
      this.syncPostProcessing();
      this.renderFrame();
    } else {
      this.world.destBeaconGroup.visible = this.prevBeaconVisible;
      this.world.parkingZoneGroup.visible = this.prevParkingVisible;
      this.lastTickMs = performance.now();
      this.syncPostProcessing();
      this.renderFrame();
    }
  }

  public captureHighResScreenshot(): { dataUrl: string; width: number; height: number } {
    const baseW = Math.max(1, this.container.clientWidth || window.innerWidth);
    const baseH = Math.max(1, this.container.clientHeight || window.innerHeight);
    const scale = this.isSoftwareGl ? 1.5 : 2;
    const targetW = Math.min(3840, Math.max(1920, Math.round(baseW * scale)));
    const targetH = Math.max(1, Math.round((targetW * baseH) / baseW));

    const prevPixelRatio = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(targetW, targetH, false);
    this.composer.setPixelRatio(1);
    this.composer.setSize(targetW, targetH);
    this.camera.aspect = targetW / targetH;
    this.camera.updateProjectionMatrix();
    this.renderFrame();

    const dataUrl = this.renderer.domElement.toDataURL('image/png');

    // Restore viewport size & pixel ratio seamlessly without changing DOM layout
    this.renderer.setPixelRatio(prevPixelRatio);
    this.renderer.setSize(baseW, baseH, false);
    this.composer.setSize(baseW, baseH);
    this.composer.setPixelRatio(prevPixelRatio);
    this.camera.aspect = baseW / baseH;
    this.camera.updateProjectionMatrix();
    this.renderFrame();

    return { dataUrl, width: targetW, height: targetH };
  }

  public setTotalCoins(coins: number): void {
    this.totalCoins = coins;
  }

  public setVehicle(id: VehicleId): void {
    if (this.vehicleId !== id) {
      this.vehicleId = id;
      this.setupVehicle(id);
    }
    this.audio.setVehicle(id);
  }

  public setMission(id: MissionId): void {
    this.missionId = id;
    this.resetMissionRun(id);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (this.playerMesh) {
      const isCockpit = mode === 'cockpit';
      this.playerMesh.cockpitGroup.visible = isCockpit;
      for (const g of this.playerMesh.exteriorGlass) {
        g.visible = !isCockpit;
      }
    }
    if (this.photoMode) {
      this.updateCamera(10);
      this.renderFrame();
    }
  }

  public setWeather(weather: WeatherMode): void {
    this.weather = weather;
    this.applyAtmosphere();
  }

  public setTimeOfDay(timeOfDay: TimeOfDayId): void {
    this.timeOfDay = timeOfDay;
    this.applyAtmosphere();
    this.renderFrame();
  }

  public getTimeOfDay(): TimeOfDayId {
    return this.timeOfDay;
  }

  public setSteeringSensitivity(sensitivity: SteeringSensitivity): void {
    this.steeringSensitivity = sensitivity;
  }

  public setTrafficMode(mode: TrafficMode): void {
    this.trafficMode = mode;
    this.trafficSim = createTrafficSimState(mode);
    const mission = MISSIONS[this.missionId];
    this.spawnInitialTraffic(mission);
    this.emitHudNow();
  }

  public getEffectiveTier(): ResolvedQualityTier {
    return resolveEffectiveTier(this.qualityTier, this.autoScaler);
  }

  public setQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
    this.performanceMode = tierToPerformanceMode(tier);
    if (tier === 'auto') {
      this.autoScaler = createAutoQualityScaler('high');
    } else {
      this.autoScaler = createAutoQualityScaler(tier);
    }
    this.applyQualityConfig();
    const mission = MISSIONS[this.missionId];
    this.spawnInitialTraffic(mission);
    this.setFeedback(
      `Quality: ${QUALITY_TIERS[this.getEffectiveTier()].label}${tier === 'auto' ? ' (Auto)' : ''}`,
      'info',
      2.2,
    );
    this.emitHudNow();
    this.emitPerfNow();
    this.renderFrame();
  }

  public setPerformanceMode(enabled: boolean): void {
    this.setQualityTier(enabled ? 'low' : 'high');
  }

  private registerCsmMaterial(mat: THREE.Material): void {
    if (!this.csm || this.csmMaterials.has(mat)) return;
    if (
      mat instanceof THREE.MeshStandardMaterial ||
      mat instanceof THREE.MeshPhysicalMaterial ||
      mat instanceof THREE.MeshLambertMaterial ||
      mat instanceof THREE.MeshPhongMaterial
    ) {
      this.csm.setupMaterial(mat);
      this.csmMaterials.add(mat);
    }
  }

  private registerCsmForObject(obj: THREE.Object3D): void {
    if (!this.csm) return;
    obj.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.material) return;
      if (Array.isArray(mesh.material)) {
        for (const m of mesh.material) this.registerCsmMaterial(m);
      } else {
        this.registerCsmMaterial(mesh.material);
      }
    });
  }

  private rebuildCsm(
    shadowsOn: boolean,
    shadowMapSize: number,
    effective: ResolvedQualityTier,
  ): void {
    const useCsm = !this.isSoftwareGl && shadowsOn;
    const targetCascades = useCsm ? (effective === 'medium' ? 2 : 3) : 0;

    if (
      useCsm &&
      this.csm &&
      this.csmCascadesCount === targetCascades &&
      this.appliedShadowSize === shadowMapSize
    ) {
      this.registerCsmForObject(this.scene);
      return;
    }

    if (this.csm) {
      this.csm.remove();
      this.csm.dispose();
      this.csm = null;
      this.csmCascadesCount = 0;
      this.csmMaterials = new WeakSet<THREE.Material>();
    }

    if (!useCsm) {
      return;
    }

    this.appliedShadowSize = shadowMapSize;
    this.csmCascadesCount = targetCascades;
    const dir = this.currentAtmo.sunDir;
    this.csm = new CSM({
      maxFar: 260,
      cascades: targetCascades,
      mode: 'practical',
      parent: this.scene,
      shadowMapSize,
      shadowBias: -0.0004,
      lightDirection: new THREE.Vector3(-dir.x, -dir.y, -dir.z).normalize(),
      lightIntensity: this.currentAtmo.sunIntensity,
      lightMargin: 90,
      lightNear: 1,
      lightFar: 800,
      camera: this.camera,
    });
    this.csm.fade = true;
    for (const light of this.csm.lights) {
      light.shadow.normalBias = 0.025;
      light.shadow.radius = 2;
    }
    this.csmMaterials = new WeakSet<THREE.Material>();
    this.registerCsmForObject(this.scene);
    this.lastCsmFov = this.camera.fov;
    this.csm.updateFrustums();
  }

  private applyQualityConfig(): void {
    if (!this.renderer) return;
    const effective = this.getEffectiveTier();
    const cfg = QUALITY_TIERS[effective];
    this.performanceMode = effective === 'low';

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const scale = this.qualityTier === 'auto' ? this.autoScaler.renderScale : 1.0;
    const baseDpr = this.isSoftwareGl
      ? effective === 'low'
        ? 0.8
        : 1.0
      : Math.min(window.devicePixelRatio || 1, cfg.dprCap);
    const finalDpr = Math.max(0.65, Number((baseDpr * scale).toFixed(2)));
    this.renderer.setPixelRatio(finalDpr);
    this.renderer.setSize(width, height);
    this.composer?.setPixelRatio(finalDpr);
    this.composer?.setSize(width, height);

    const shadowsOn = !this.isSoftwareGl && cfg.shadowsEnabled;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.rebuildCsm(shadowsOn, cfg.shadowMapSize, effective);
    this.sunLight.castShadow = shadowsOn && !this.csm;
    if (this.sunLight.castShadow && this.appliedShadowSize !== cfg.shadowMapSize) {
      this.appliedShadowSize = cfg.shadowMapSize;
      this.sunLight.shadow.mapSize.set(cfg.shadowMapSize, cfg.shadowMapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }

    this.world?.setPerformanceMode(!cfg.detailGroupVisible);
    this.applyAtmosphere();
  }

  public forceSlowFrame(frameMs = 70): PerfMetricsSnapshot {
    if (this.qualityTier !== 'auto') {
      this.qualityTier = 'auto';
      this.autoScaler = createAutoQualityScaler('high');
    }
    const cfg = QUALITY_TIERS[this.getEffectiveTier()];
    for (let i = 0; i < 4; i++) {
      this.autoScaler = stepAutoQualityScaler(
        this.autoScaler,
        frameMs,
        cfg.targetFps,
        false,
      );
    }
    this.applyQualityConfig();
    this.emitPerfNow();
    this.renderFrame();
    return this.getPerfMetrics();
  }

  public getPerfMetrics(): PerfMetricsSnapshot {
    const effective = this.getEffectiveTier();
    const npcCounts = this.pedestrians
      ? this.pedestrians.getAgentCounts()
      : { total: 0, visible: 0, frustumCulled: 0 };
    const info = this.renderer?.info;
    const frameMs = Math.max(1, this.perfFrameEmaMs);
    return {
      fps: Math.round(1000 / frameMs),
      frameMs: Number(frameMs.toFixed(1)),
      jsMs: Number(this.perfJsEmaMs.toFixed(2)),
      drawCalls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      textures: info?.memory.textures ?? 0,
      geometries: info?.memory.geometries ?? 0,
      qualityTier: this.qualityTier,
      effectiveTier: effective,
      renderScale: this.qualityTier === 'auto' ? this.autoScaler.renderScale : 1.0,
      visibleTraffic: this.trafficVisibleCount,
      totalTraffic: this.activeTrafficCount,
      visibleNpcs: npcCounts.visible,
      totalNpcs: npcCounts.total,
      frustumCulledCount: this.trafficFrustumCulledCount + npcCounts.frustumCulled,
      autoScalerReason: this.autoScaler.lastActionReason,
    };
  }

  private emitPerfNow(): void {
    this.callbacks.onPerfUpdate?.(this.getPerfMetrics());
  }

  public applyHarnessPreset(presetId: ReferencePresetId): PerfMetricsSnapshot {
    const preset = REFERENCE_PRESETS[presetId];
    if (!preset) return this.getPerfMetrics();
    this.activeHarnessPreset = presetId;
    this.photoMode = false;
    this.gameState = 'playing';
    this.missionId = preset.missionId;
    this.playerMode = 'driving';
    if (this.pedMesh) this.pedMesh.root.visible = false;
    this.weather = preset.weather;
    this.timeOfDay = preset.timeOfDay;
    this.applyAtmosphere();
    this.callbacks.onAtmosphereSync?.(this.timeOfDay, this.weather);
    this.setCameraMode(preset.cameraMode);

    const mission = MISSIONS[preset.missionId];
    const vehicle = VEHICLES[this.vehicleId];
    this.physics = createInitialPhysicsState(mission, vehicle);
    this.physics.x = preset.vehicleX;
    this.physics.y = preset.vehicleY;
    this.physics.z = preset.vehicleZ;
    this.physics.yaw = preset.vehicleYaw;
    this.camYaw = preset.vehicleYaw;
    this.suspensionState = createInitialSuspensionState();
    this.world.configureForMission(mission, this.shadowTex, this.maxAniso);
    this.spawnInitialTraffic(mission);
    this.syncPlayerMesh(0);

    if (preset.useVehicleCameraRig) {
      this.updateCamera(10);
    } else {
      this.camera.fov = preset.fov;
      this.camera.position.set(preset.camX, preset.camY, preset.camZ);
      this.camera.lookAt(preset.lookX, preset.lookY, preset.lookZ);
      this.camera.updateProjectionMatrix();
    }
    this.updateCameraFrustum();
    this.stepTraffic(0.016, mission);
    this.pedestrians.update(
      0.016,
      this.elapsedTime,
      preset.vehicleX,
      preset.vehicleZ,
      this.world.isSignalGreenFor,
      this.performanceMode,
      _frustum,
      QUALITY_TIERS[this.getEffectiveTier()].npcVisDist,
      QUALITY_TIERS[this.getEffectiveTier()].npcAnimDist,
      this.weather,
    );
    this.renderFrame();
    this.emitHudNow();
    this.emitPerfNow();
    return this.getPerfMetrics();
  }

  public setHarnessView(
    camX: number,
    camY: number,
    camZ: number,
    lookX: number,
    lookY: number,
    lookZ: number,
    tod?: TimeOfDayId,
    weather?: WeatherMode,
    fov = 52,
  ): PerfMetricsSnapshot {
    this.harnessViewLocked = true;
    this.photoMode = false;
    this.gameState = 'playing';
    if (weather) this.weather = weather;
    if (tod) this.timeOfDay = tod;
    if (weather || tod) {
      this.applyAtmosphere();
      this.callbacks.onAtmosphereSync?.(this.timeOfDay, this.weather);
    }
    this.camera.fov = fov;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.updateProjectionMatrix();
    this.updateCameraFrustum();
    this.stepTraffic(0.016, MISSIONS[this.missionId]);
    this.world.update(lookX, lookZ, this.elapsedTime, 0.016, this.weather);
    this.pedestrians.update(
      0.016,
      this.elapsedTime,
      lookX,
      lookZ,
      this.world.isSignalGreenFor,
      this.performanceMode,
      _frustum,
      QUALITY_TIERS[this.getEffectiveTier()].npcVisDist,
      QUALITY_TIERS[this.getEffectiveTier()].npcAnimDist,
      this.weather,
    );
    this.renderFrame();
    this.emitPerfNow();
    return this.getPerfMetrics();
  }

  public clearHarnessPreset(): void {
    this.activeHarnessPreset = null;
    this.harnessViewLocked = false;
  }

  private updateCameraFrustum(): void {
    this.camera.updateMatrixWorld();
    _projScreenMatrix.multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse,
    );
    _frustum.setFromProjectionMatrix(_projScreenMatrix);
  }

  public toggleOnFoot(): void {
    if (this.gameState !== 'playing') return;
    if (this.playerMode === 'driving') {
      if (Math.abs(this.physics.speed) > 12) {
        this.setFeedback('Slow down before exiting vehicle!', 'warn', 1.8);
        return;
      }
      this.physics.speed = 0;
      this.physics.lateralVel = 0;
      this.autoDrive = false;
      const rx = Math.cos(this.physics.yaw);
      const rz = -Math.sin(this.physics.yaw);
      const ex = this.physics.x - rx * 1.95;
      const ez = this.physics.z - rz * 1.95;
      this.pedState = {
        x: ex,
        y: getFlyoverElevationAt(ex, ez),
        z: ez,
        yaw: this.physics.yaw,
        speedMs: 0,
        walkPhase: 0,
      };
      this.playerMode = 'on-foot';
      this.pedMesh.root.visible = true;
      this.pedMesh.root.position.set(this.pedState.x, this.pedState.y, this.pedState.z);
      this.pedMesh.root.rotation.y = this.pedState.yaw;
      if (this.cameraMode === 'cockpit' && this.playerMesh) {
        this.playerMesh.cockpitGroup.visible = false;
        for (const g of this.playerMesh.exteriorGlass) g.visible = true;
      }
      this.audio.playVehicleDoor();
      this.setFeedback('On Foot! Explore Bengaluru places [V] & errands [F to Enter]', 'good', 2.8);
    } else {
      const distToCar = Math.hypot(this.pedState.x - this.physics.x, this.pedState.z - this.physics.z);
      if (distToCar <= 6.5) {
        this.playerMode = 'driving';
        this.pedMesh.root.visible = false;
        if (this.cameraMode === 'cockpit' && this.playerMesh) {
          this.playerMesh.cockpitGroup.visible = true;
          for (const g of this.playerMesh.exteriorGlass) g.visible = false;
        }
        this.audio.playVehicleDoor();
        this.setFeedback('Back in driver seat!', 'good', 1.8);
      } else {
        const trafficCand = findNearestBoardableTraffic(
          this.pedState.x,
          this.pedState.y,
          this.pedState.z,
          this.trafficPool,
          4.8,
        );
        if (trafficCand) {
          const actor = this.trafficPool[trafficCand.index];
          const actorYaw = getTrafficYaw(actor.axis, actor.dir);
          this.physics.x = actor.x;
          this.physics.y = actor.y;
          this.physics.z = actor.z;
          this.physics.yaw = actorYaw;
          this.physics.speed = 0;
          this.physics.lateralVel = 0;
          this.camYaw = actorYaw;

          // Relocate the borrowed traffic actor cleanly down its avenue so it never overlaps immediately
          const span = Math.max(40, actor.maxAlong - actor.minAlong);
          const curAlong = actor.axis === 'NS' ? actor.z : actor.x;
          let shifted = curAlong + actor.dir * 180;
          if (shifted > actor.maxAlong) shifted = actor.minAlong + ((shifted - actor.maxAlong) % span);
          if (shifted < actor.minAlong) shifted = actor.maxAlong - ((actor.minAlong - shifted) % span);
          if (actor.axis === 'NS') {
            actor.z = shifted;
          } else {
            actor.x = shifted;
          }
          actor.y = getFlyoverElevationAt(actor.x, actor.z);
          actor.mesh.root.position.set(actor.x, actor.y, actor.z);

          this.setVehicle(trafficCand.mappedVehicleId);
          this.playerMode = 'driving';
          this.pedMesh.root.visible = false;
          if (this.cameraMode === 'cockpit' && this.playerMesh) {
            this.playerMesh.cockpitGroup.visible = true;
            for (const g of this.playerMesh.exteriorGlass) g.visible = false;
          }
          this.syncPlayerMesh(0);
          this.audio.playVehicleDoor();
          this.setFeedback(
            `Entered ${VEHICLES[this.vehicleId].name}! (Boarded ${actor.kind.replace(/-/g, ' ')})`,
            'good',
            2.4,
          );
        } else {
          this.setFeedback('Walk closer to your vehicle or nearby traffic to enter [F]', 'warn', 2.0);
        }
      }
    }
    this.emitHudNow();
  }

  public interactNearbyPlace(): boolean {
    if (this.gameState !== 'playing') return false;
    const focusX = this.playerMode === 'on-foot' ? this.pedState.x : this.physics.x;
    const focusZ = this.playerMode === 'on-foot' ? this.pedState.z : this.physics.z;
    const match = findNearestInteractivePlace(focusX, focusZ, this.visitedPlaces);
    if (!match) {
      this.setFeedback(
        'No landmark entrance nearby · Visit Vidhana Soudha, KBS, Lalbagh, ISKCON, Church St, or Cubbon Park',
        'warn',
        2.4,
      );
      return false;
    }
    if (this.playerMode !== 'on-foot') {
      this.setFeedback(`Exit vehicle [F] then press [V] to explore ${match.place.name}`, 'info', 2.4);
      return false;
    }

    const { place, alreadyVisited } = match;
    const vehicle = VEHICLES[this.vehicleId];
    if (!alreadyVisited) {
      this.visitedPlaces.add(place.id);
      this.runCoins += place.rewardCoins;
      this.smoothCoins += place.rewardCoins;
    }
    if (place.healsHull) {
      this.physics.health = vehicle.maxHealth;
      this.physics.fuel = 100;
    }
    this.audio.playPlaceDiscovery();
    this.spawnParticleBurst(
      this.pedState.x,
      this.pedState.y + 1.5,
      this.pedState.z,
      0xfacc15,
      20,
    );
    const rewardNote = alreadyVisited
      ? place.healsHull
        ? 'Refreshed hull & fuel'
        : 'Explored again'
      : `+${place.rewardCoins} ₹${place.healsHull ? ' · Hull & Fuel Restored' : ''}`;
    this.setFeedback(
      `${place.kannadaName} · ${place.description} (${rewardNote})`,
      'good',
      4.0,
    );
    this.emitHudNow();
    return true;
  }

  public placePlayerForTest(x: number, z: number, onFoot = true): void {
    const y = getFlyoverElevationAt(x, z);
    this.activeHarnessPreset = null;
    this.harnessViewLocked = false;
    if (this.gameState !== 'playing') {
      this.gameState = 'playing';
    }
    this.physics.x = x + 3.8;
    this.physics.y = getFlyoverElevationAt(x + 3.8, z);
    this.physics.z = z;
    this.physics.speed = 0;
    this.physics.lateralVel = 0;
    this.syncPlayerMesh(0);

    if (onFoot) {
      this.playerMode = 'on-foot';
      this.pedState = { x, y, z, yaw: 0, speedMs: 0, walkPhase: 0 };
      this.pedMesh.root.visible = true;
      this.pedMesh.root.position.set(x, y, z);
      this.pedMesh.root.rotation.y = 0;
    } else {
      this.playerMode = 'driving';
      this.pedMesh.root.visible = false;
    }
    this.camYaw = 0;
    this.updateCamera(10);
    this.updateCameraFrustum();
    this.renderFrame();
    this.emitHudNow();
  }

  public toggleAutoDrive(): void {
    if (this.gameState !== 'playing') return;
    if (this.playerMode !== 'driving') {
      this.setFeedback('Enter your vehicle [F] to engage Auto-Drive', 'warn', 2.0);
      return;
    }
    this.autoDrive = !this.autoDrive;
    this.setFeedback(
      this.autoDrive ? 'Auto-Drive ENGAGED · Following Bengaluru GPS' : 'Manual Driving Control Restored',
      this.autoDrive ? 'good' : 'info',
      2.2,
    );
    this.emitHudNow();
  }

  public setRadioStation(station: RadioStationId): void {
    this.radioStation = station;
    this.audio.setRadioStation(station, true);
    const info = BENGALURU_FM_STATIONS.find((s) => s.id === station);
    if (station === 'off') {
      this.setFeedback('Car Stereo OFF', 'info', 1.6);
    } else if (info) {
      this.setFeedback(`📻 ${info.freq} · ${info.name}`, 'info', 2.2);
    }
  }

  public cycleRadioStation(dir: 1 | -1 = 1): void {
    const next = getNextRadioStation(this.radioStation, dir);
    this.setRadioStation(next);
    this.callbacks.onRadioChange?.(next);
  }

  public setTouchPedals(gas: boolean, brake: boolean, handbrake = false): void {
    this.touchGas = gas;
    this.touchBrake = brake;
    this.touchHandbrake = handbrake;
  }

  public setTouchSteer(norm: number | null): void {
    this.touchSteer = norm;
  }

  public setGear(gear: 'D' | 'R'): void {
    this.gear = gear;
    this.emitCurrentInput();
  }

  public toggleIndicator(side: 'left' | 'right'): void {
    this.indicator = this.indicator === side ? 'none' : side;
    this.blinkTimer = 0;
    this.blinkOn = this.indicator !== 'none';
    this.emitCurrentInput();
  }

  public honkHorn(): void {
    this.audio.playHorn('player');
    this.pedestrians.notifyPlayerHonk(this.physics.x, this.physics.z);
    this.setFeedback('PEEP PEEP! Traffic & pedestrians alerted', 'info', 1.4);
  }

  public setCustomDestination(x: number, z: number, label = 'Custom GPS Pin'): void {
    this.customDest = { x, z, label };
    const destY = getFlyoverElevationAt(x, z);
    this.world.destBeaconGroup.visible = true;
    this.world.destBeaconGroup.position.set(x, destY, z);
    this.setFeedback(`📍 GPS Pin set: ${label}`, 'info', 2.8);
    this.emitHudNow();
  }

  public clearCustomDestination(): void {
    this.customDest = null;
    const mission = MISSIONS[this.missionId];
    this.world.configureForMission(mission, this.shadowTex, this.maxAniso);
    this.emitHudNow();
  }

  private setupVehicle(id: VehicleId): void {
    if (this.playerMesh) {
      this.scene.remove(this.playerMesh.root);
    }
    this.playerMesh = createPlayerVehicle(id, this.shadowTex, this.isSoftwareGl, this.maxAniso);
    const isCockpit = this.cameraMode === 'cockpit';
    this.playerMesh.cockpitGroup.visible = isCockpit;
    for (const g of this.playerMesh.exteriorGlass) {
      g.visible = !isCockpit;
    }
    this.scene.add(this.playerMesh.root);
    this.registerCsmForObject(this.playerMesh.root);
    this.applyAtmosphere();
  }

  private getOrCreateOutdoorEnv(atmo: AtmosphereState): THREE.Texture {
    const key = `${atmo.timeOfDay}:${atmo.weather}`;
    const existing = this.outdoorEnvCache.get(key);
    if (existing) return existing;
    const tex = createOutdoorEnvironmentMap(this.renderer, atmo);
    this.outdoorEnvCache.set(key, tex);
    return tex;
  }

  private applyAtmosphere(): void {
    const atmo = computeAtmosphereState(this.timeOfDay, this.weather);
    this.currentAtmo = atmo;
    const isRain = atmo.weather === 'rain';
    const effective = this.getEffectiveTier();
    const cfg = QUALITY_TIERS[effective];

    this.renderer.toneMappingExposure = atmo.exposure;
    this.scene.environment = this.getOrCreateOutdoorEnv(atmo);
    this.scene.background = new THREE.Color(atmo.skyHorizonHex);
    this.scene.fog = new THREE.FogExp2(atmo.fogHex, atmo.fogDensity);
    this.scene.environmentIntensity = isRain
      ? cfg.envIntensityRain
      : Number((atmo.envIntensity * (cfg.envIntensityDay / 0.86)).toFixed(2));

    this.hemiLight.color.setHex(atmo.hemiSkyHex);
    this.hemiLight.groundColor.setHex(atmo.hemiGroundHex);
    this.hemiLight.intensity = atmo.hemiIntensity;

    if (this.csm) {
      this.csm.lightDirection
        .set(-atmo.sunDir.x, -atmo.sunDir.y, -atmo.sunDir.z)
        .normalize();
      for (const light of this.csm.lights) {
        light.color.setHex(atmo.sunColorHex);
        light.intensity = atmo.sunIntensity;
      }
      this.sunLight.intensity = 0;
      this.sunLight.castShadow = false;
    } else {
      this.sunLight.color.setHex(atmo.sunColorHex);
      this.sunLight.intensity = atmo.sunIntensity;
    }

    this.world?.setAtmosphere(atmo);
    syncTrafficVisualMaterials(atmo);
    this.syncPostProcessing();

    if (this.playerMesh) {
      for (const beam of this.playerMesh.headlightBeams) {
        beam.intensity = atmo.headlightsOn ? 4.4 : 0;
      }
      for (const cone of this.playerMesh.headlightCones) {
        cone.visible = atmo.headlightsOn;
      }
    }
    for (const actor of this.trafficPool) {
      for (const cone of actor.mesh.headlightCones) {
        cone.visible = atmo.headlightsOn;
      }
    }
  }

  private syncPostProcessing(): void {
    if (!this.composer || !this.bloomPass || !this.filmicPass) return;
    const cfg = QUALITY_TIERS[this.getEffectiveTier()];
    const postActive = (!this.isSoftwareGl || this.photoMode || this.forcePostHarness) && cfg.bloomEnabled;
    const pp = computePostProcessState(this.currentAtmo);

    this.bloomPass.enabled = postActive;
    this.bloomPass.strength = pp.bloomStrength;
    this.bloomPass.radius = pp.bloomRadius;
    this.bloomPass.threshold = pp.bloomThreshold;

    this.filmicPass.enabled = postActive;
    const u = this.filmicPass.uniforms as Record<string, THREE.IUniform>;
    u.uContrast.value = pp.contrast;
    u.uSaturation.value = pp.saturation;
    u.uVignette.value = pp.vignetteDarkness;
    u.uGrain.value = pp.grainAmount;
  }

  public resetMissionRun(missionId: MissionId = this.missionId): void {
    this.missionId = missionId;
    const mission = MISSIONS[missionId];
    const vehicle = VEHICLES[this.vehicleId];

    this.physics = createInitialPhysicsState(mission, vehicle);
    this.suspensionState = createInitialSuspensionState();
    this.prevSpeedMs = 0;
    this.pendingBumpImpulse = 0;
    this.playerMode = 'driving';
    this.autoDrive = false;
    if (this.pedMesh) this.pedMesh.root.visible = false;
    this.camYaw = this.physics.yaw;
    this.gear = 'D';
    this.indicator = 'none';
    this.timeRemaining = mission.timeLimit;
    this.elapsedTime = 0;
    this.runCoins = 0;
    this.smoothCoins = 0;
    this.indicatorBonuses = 0;
    this.collisions = 0;
    this.topSpeedKmh = 0;
    this.collisionCooldown = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.trafficSim = createTrafficSimState(this.trafficMode);
    this.visitedZones = new Set([getZoneNameAt(this.physics.x, this.physics.z)]);
    this.visitedPlaces = new Set();
    this.customDest = null;
    this.feedbackText = mission.isParkingMission
      ? 'Cruise 100ft Rd & parallel park in yellow P bay'
      : mission.isFreeRoam
        ? 'Explore KBS Majestic, Vidhana Soudha & City Errands · [F] Exit · [U] Auto-Drive'
        : `Follow GPS route: ${mission.routeLabel} · [U] Auto-Drive`;
    this.feedbackTone = 'info';
    this.feedbackTimer = 3.5;

    this.world.configureForMission(mission, this.shadowTex, this.maxAniso);
    this.world.configureErrand(CITY_ERRANDS[this.errandIndex] ?? null);
    this.syncPlayerMesh(0);
    this.updateCamera(10);
    this.spawnInitialTraffic(mission);
    this.emitHudNow();
    this.emitCurrentInput();
  }

  private getTargetTrafficCount(mission: MissionConfig, avgDensity: number): number {
    if (mission.isParkingMission) return 10;
    const cfg = QUALITY_TIERS[this.getEffectiveTier()];
    const cap = Math.min(this.trafficPool.length, cfg.trafficCap);
    const base = Math.round(mission.trafficDensity * cap);
    const modeBias =
      this.trafficMode === 'off-peak'
        ? 0.45
        : this.trafficMode === 'moderate'
          ? 0.76
          : this.trafficMode === 'peak-jam'
            ? 1.0
            : 0.58 + avgDensity * 0.42;
    return Math.max(8, Math.min(cap, Math.round(base * modeBias)));
  }

  private spawnInitialTraffic(mission: MissionConfig): void {
    const summary = summarizeTrafficSim(this.trafficSim, this.activeTrafficCount);
    const activeCount = this.getTargetTrafficCount(mission, summary.overallDensity);
    this.activeTrafficCount = activeCount;

    const secondaryCorridors: Array<{
      axis: 'NS' | 'EW';
      coord: number;
      minAlong: number;
      maxAlong: number;
    }> = [
      { axis: 'NS', coord: -110, minAlong: 28, maxAlong: 410 }, // Brigade Rd
      { axis: 'EW', coord: 110, minAlong: -195, maxAlong: 195 }, // Church St
      { axis: 'NS', coord: 330, minAlong: -410, maxAlong: 410 }, // 12th Main Indiranagar
      { axis: 'NS', coord: 110, minAlong: 28, maxAlong: 410 }, // 80ft Koramangala
      { axis: 'NS', coord: -330, minAlong: -410, maxAlong: -245 }, // Sampige Rd
      { axis: 'EW', coord: 330, minAlong: 28, maxAlong: 410 }, // HSR 27th Main
      { axis: 'NS', coord: 110, minAlong: -410, maxAlong: -245 }, // Ulsoor North
    ];

    for (let i = 0; i < this.trafficPool.length; i++) {
      const actor = this.trafficPool[i];
      if (i >= activeCount) {
        actor.activeInPool = false;
        actor.mesh.root.visible = false;
        actor.x = 9999;
        actor.z = 9999;
        continue;
      }
      actor.activeInPool = true;
      actor.mesh.root.visible = true;
      const isHeavyVehicle =
        actor.kind === 'bmtc-bus' ||
        actor.kind === 'ksrtc-bus' ||
        actor.kind === 'ac-vajra-bus' ||
        actor.kind === 'water-tanker';
      const useSecondary = i >= 64 && !isHeavyVehicle;
      actor.isSecondary = useSecondary;

      if (useSecondary) {
        const sc = secondaryCorridors[(i - 64) % secondaryCorridors.length];
        actor.axis = sc.axis;
        actor.avenueCoord = sc.coord;
        actor.minAlong = sc.minAlong;
        actor.maxAlong = sc.maxAlong;
        actor.dir = i % 2 === 0 ? -1 : 1;
        actor.laneSlot = 0;
        actor.lateralOffset = getTrafficLateralCoord(actor.axis, actor.dir, 0, true);
        const span = sc.maxAlong - sc.minAlong;
        const along = sc.minAlong + (((i * 67) % 100) / 100) * span;
        if (actor.axis === 'NS') {
          actor.x = actor.avenueCoord + actor.lateralOffset;
          actor.z = along;
        } else {
          actor.x = along;
          actor.z = actor.avenueCoord + actor.lateralOffset;
        }
      } else {
        // Ensure lively Vidhana Soudha / Ambedkar Veedhi (x=-220) and MG Road (z=0) foreground vehicles
        const featuredSpawns: Array<{ axis: 'NS' | 'EW'; coord: number; along: number; dir: 1 | -1; lane: 0 | 1 }> = [
          { axis: 'NS', coord: -220, along: -94, dir: 1, lane: 1 },
          { axis: 'NS', coord: -220, along: -70, dir: -1, lane: 0 },
          { axis: 'NS', coord: -220, along: -46, dir: 1, lane: 0 },
          { axis: 'NS', coord: -220, along: -116, dir: -1, lane: 1 },
          { axis: 'NS', coord: -220, along: -34, dir: -1, lane: 1 },
          { axis: 'NS', coord: -220, along: -82, dir: 1, lane: 0 },
          { axis: 'EW', coord: 0, along: -165, dir: 1, lane: 0 },
          { axis: 'EW', coord: 0, along: -120, dir: -1, lane: 1 },
          { axis: 'EW', coord: 0, along: -78, dir: -1, lane: 0 },
          { axis: 'EW', coord: 0, along: -45, dir: 1, lane: 1 },
        ];
        if (i < featuredSpawns.length) {
          const fs = featuredSpawns[i];
          actor.axis = fs.axis;
          actor.avenueCoord = fs.coord;
          actor.minAlong = -(CITY_BOUND - 15);
          actor.maxAlong = CITY_BOUND - 15;
          actor.dir = fs.dir;
          actor.laneSlot = fs.lane;
          actor.lateralOffset = getTrafficLateralCoord(actor.axis, actor.dir, actor.laneSlot, false);
          if (actor.axis === 'NS') {
            actor.x = actor.avenueCoord + actor.lateralOffset;
            actor.z = fs.along;
          } else {
            actor.x = fs.along;
            actor.z = actor.avenueCoord + actor.lateralOffset;
          }
        } else {
          actor.axis = i % 2 === 0 ? 'NS' : 'EW';
          actor.avenueCoord = AVENUE_COORDS[i % AVENUE_COORDS.length];
          actor.minAlong = -(CITY_BOUND - 15);
          actor.maxAlong = CITY_BOUND - 15;
          actor.dir = i % 4 < 2 ? -1 : 1;
          actor.laneSlot = (i % 2) as 0 | 1;
          actor.lateralOffset = getTrafficLateralCoord(actor.axis, actor.dir, actor.laneSlot, false);

          let along = -500 + ((i * 113) % 1000);
          if (actor.axis === 'NS') {
            actor.x = actor.avenueCoord + actor.lateralOffset;
            actor.z = along;
          } else {
            actor.x = along;
            actor.z = actor.avenueCoord + actor.lateralOffset;
          }
          if (Math.hypot(actor.x - this.physics.x, actor.z - this.physics.z) < 48) {
            along = along > 0 ? along - 75 : along + 75;
            if (actor.axis === 'NS') actor.z = along;
            else actor.x = along;
          }
        }
      }

      actor.y = getFlyoverElevationAt(actor.x, actor.z);
      const base =
        actor.kind === 'bmtc-bus' || actor.kind === 'ksrtc-bus' || actor.kind === 'ac-vajra-bus'
          ? 9.2
          : actor.kind === 'water-tanker'
            ? 8.4
            : actor.kind === 'tempo'
              ? 9.8
              : actor.kind === 'ai-auto'
                ? 10.6
                : actor.kind === 'scooter' || actor.kind === 'delivery-scooter'
                  ? 12.8
                  : actor.kind === 'police-suv'
                    ? 12.6
                    : 11.8;
      actor.baseSpeed = (useSecondary ? base * 0.78 : base) + (mission.id === 'nice-road' ? 4.0 : 0);
      actor.currentSpeed = actor.baseSpeed;
      actor.blinking = 'none';
      actor.mesh.root.position.set(actor.x, actor.y, actor.z);
      actor.mesh.root.rotation.y = getTrafficYaw(actor.axis, actor.dir);
    }
  }

  private spawnParticleBurst(x: number, y: number, z: number, colorHex: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      const idx = this.particleCursor;
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 6.5;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = 2.0 + Math.random() * 5.0;
      slot.vz = Math.sin(ang) * spd;
      slot.life = 0;
      slot.maxLife = 0.35 + Math.random() * 0.25;
      slot.color.setHex(colorHex);
      this.particleMesh.setColorAt(idx, slot.color);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private setFeedback(text: string, tone: 'good' | 'warn' | 'bad' | 'info', duration = 2.2): void {
    this.feedbackText = text;
    this.feedbackTone = tone;
    this.feedbackTimer = duration;
  }

  private getCurrentDrivingInput(): DrivingInput {
    const gas = this.touchGas || this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const brake = this.touchBrake || this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const handbrake = this.touchHandbrake || this.keys.has('Space');

    let steerTarget = 0;
    if (this.touchSteer !== null) {
      steerTarget = this.touchSteer;
    } else {
      const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
      const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
      if (left && !right) steerTarget = -1;
      else if (right && !left) steerTarget = 1;
    }

    return {
      gas,
      brake,
      handbrake,
      steerTarget,
      gear: this.gear,
      indicator: this.indicator,
    };
  }

  private emitCurrentInput(): void {
    this.callbacks.onInputSync(this.getCurrentDrivingInput());
  }

  private syncPlayerMesh(dt: number): void {
    if (!this.playerMesh) return;
    this.playerMesh.root.position.set(this.physics.x, this.physics.y, this.physics.z);
    this.playerMesh.root.rotation.y = this.physics.yaw;

    // 2nd-order Spring-Mass-Damper chassis suspension (heave, pitch, roll) above tarmac-planted wheels
    this.playerMesh.bodyGroup.position.y = this.suspensionState.heave;
    this.playerMesh.bodyGroup.rotation.x = this.suspensionState.pitch;
    this.playerMesh.bodyGroup.rotation.z = this.suspensionState.roll;

    for (const w of this.playerMesh.wheels) {
      w.rotation.x = -this.physics.wheelSpin;
    }
    for (const fp of this.playerMesh.frontPivots) {
      fp.rotation.y = -this.physics.steerAngle;
    }

    this.playerMesh.cockpitWheel.rotation.z = -(this.physics.steerAngle / MAX_STEER_RAD) * 2.2;

    if (this.weather === 'rain') {
      this.wiperPhase += dt * 4.8;
      const sweep = Math.sin(this.wiperPhase) * 0.72 - 0.55;
      this.playerMesh.wiperLeft.rotation.z = sweep;
      this.playerMesh.wiperRight.rotation.z = sweep;
    } else {
      this.playerMesh.wiperLeft.rotation.z = -1.42;
      this.playerMesh.wiperRight.rotation.z = -1.42;
    }

    const isBraking =
      this.playerMode === 'driving' &&
      (this.touchBrake ||
        this.touchHandbrake ||
        this.keys.has('KeyS') ||
        this.keys.has('ArrowDown') ||
        this.keys.has('Space'));
    for (const brk of this.playerMesh.brakeLights) {
      (brk.material as THREE.MeshStandardMaterial).emissiveIntensity = isBraking
        ? 2.6
        : this.currentAtmo.headlightsOn
          ? 0.92
          : 0.35;
    }

    const leftOn = this.indicator === 'left' && this.blinkOn;
    const rightOn = this.indicator === 'right' && this.blinkOn;
    for (const ind of this.playerMesh.leftIndicators) {
      (ind.material as THREE.MeshStandardMaterial).emissiveIntensity = leftOn ? 2.6 : 0.12;
    }
    for (const ind of this.playerMesh.rightIndicators) {
      (ind.material as THREE.MeshStandardMaterial).emissiveIntensity = rightOn ? 2.6 : 0.12;
    }
  }

  private stepTraffic(dt: number, mission: MissionConfig): void {
    const blinkPhase = Math.floor(this.elapsedTime * 2.6) % 2 === 0;
    const refX = this.harnessViewLocked
      ? this.camera.position.x
      : this.gameState === 'title'
        ? -230
        : this.playerMode === 'on-foot'
          ? this.pedState.x
          : this.physics.x;
    const refZ = this.harnessViewLocked
      ? this.camera.position.z
      : this.gameState === 'title'
        ? -68
        : this.playerMode === 'on-foot'
          ? this.pedState.z
          : this.physics.z;
    const cfg = QUALITY_TIERS[this.getEffectiveTier()];
    const TRAFFIC_VIS_DIST_SQ = cfg.trafficVisDist * cfg.trafficVisDist;
    const TRAFFIC_DETAIL_DIST_SQ = cfg.trafficDetailDist * cfg.trafficDetailDist;
    this.trafficVisibleCount = 0;
    this.trafficFrustumCulledCount = 0;

    for (let i = 0; i < this.trafficPool.length; i++) {
      const actor = this.trafficPool[i];
      if (!actor.activeInPool) continue;

      if (actor.honkCooldown > 0) actor.honkCooldown -= dt;

      // 1. Pothole swerve detection + scooter lane weaving
      let potholeAhead = false;
      const along = actor.axis === 'NS' ? actor.z : actor.x;
      for (const h of this.world.hazards) {
        if (h.type !== 'pothole') continue;
        const hAlong = actor.axis === 'NS' ? h.z : h.x;
        const hLat = actor.axis === 'NS' ? h.x : h.z;
        const distAlong = (hAlong - along) * actor.dir;
        const latDiff = Math.abs(hLat - (actor.avenueCoord + actor.lateralOffset));
        if (distAlong > 2 && distAlong < 22 && latDiff < 1.9) {
          potholeAhead = true;
          break;
        }
      }

      if (!actor.isSecondary && potholeAhead) {
        const nextSlot: 0 | 1 = actor.laneSlot === 0 ? 1 : 0;
        actor.blinking = nextSlot > actor.laneSlot ? 'right' : 'left';
        actor.laneSlot = nextSlot;
      } else if (
        !actor.isSecondary &&
        (actor.kind === 'scooter' || actor.kind === 'delivery-scooter') &&
        !mission.isParkingMission
      ) {
        actor.weaveTimer -= dt;
        if (actor.weaveTimer <= 0) {
          actor.weaveTimer = 3.2 + Math.random() * 3.5;
          const nextSlot: 0 | 1 = actor.laneSlot === 0 ? 1 : 0;
          actor.blinking = nextSlot > actor.laneSlot ? 'right' : 'left';
          actor.laneSlot = nextSlot;
        }
      }

      const targetLat = getTrafficLateralCoord(
        actor.axis,
        actor.dir,
        actor.laneSlot,
        actor.isSecondary,
      );
      actor.lateralOffset = THREE.MathUtils.damp(actor.lateralOffset, targetLat, 3.6, dt);
      if (Math.abs(actor.lateralOffset - targetLat) < 0.25) {
        actor.blinking = 'none';
      }

      // 2. Traffic light compliance before each signalized intersection (unless elevated on flyover!)
      let mustStopForRed = false;
      const onFlyover = actor.y > 0.7;
      if (!onFlyover && !actor.isSecondary) {
        for (const ic of AVENUE_COORDS) {
          const distToLine = (ic - along) * actor.dir;
          if (distToLine > 12.5 && distToLine < 26.0) {
            const ax = actor.axis === 'NS' ? actor.avenueCoord : ic;
            const az = actor.axis === 'NS' ? ic : actor.avenueCoord;
            if (!this.world.isSignalGreenFor(ax, az, actor.axis)) {
              mustStopForRed = true;
              break;
            }
          }
        }
      }

      // 3. Safe vehicle spacing ahead (other traffic + player), scaling gap with congestion!
      const corridorCong = getCorridorCongestionAt(
        this.trafficSim,
        actor.axis,
        actor.avenueCoord,
      );
      const safeGap = 13 + corridorCong * 7;
      let mustBrakeTraffic = false;
      for (let j = 0; j < this.trafficPool.length; j++) {
        if (i === j) continue;
        const other = this.trafficPool[j];
        if (!other.activeInPool) continue;
        if (Math.abs(actor.x - other.x) < 2.2 && Math.abs(actor.z - other.z) < safeGap + 2) {
          const fwdDot =
            actor.axis === 'NS'
              ? (other.z - actor.z) * actor.dir
              : (other.x - actor.x) * actor.dir;
          const latGap =
            actor.axis === 'NS' ? Math.abs(other.x - actor.x) : Math.abs(other.z - actor.z);
          if (fwdDot > 0 && fwdDot < safeGap && latGap < 2.2) {
            mustBrakeTraffic = true;
            break;
          }
        }
      }

      const pFwdDot =
        actor.axis === 'NS'
          ? (this.physics.z - actor.z) * actor.dir
          : (this.physics.x - actor.x) * actor.dir;
      const pLatGap =
        actor.axis === 'NS'
          ? Math.abs(this.physics.x - actor.x)
          : Math.abs(this.physics.z - actor.z);
      if (pFwdDot > 0 && pFwdDot < 13 && pLatGap < 2.2 && Math.abs(this.physics.y - actor.y) < 2.0) {
        mustBrakeTraffic = true;
        if (actor.honkCooldown <= 0 && this.gameState === 'playing') {
          actor.honkCooldown = 4.5;
          this.audio.playHorn(
            actor.kind === 'bmtc-bus' ||
              actor.kind === 'ksrtc-bus' ||
              actor.kind === 'ac-vajra-bus' ||
              actor.kind === 'water-tanker'
              ? 'bus'
              : actor.kind === 'scooter' || actor.kind === 'delivery-scooter'
                ? 'scooter'
                : 'auto',
          );
        }
      }

      const jamSlowFactor = Math.max(0.32, 1.0 - corridorCong * 0.65);
      actor.braking = mustStopForRed || mustBrakeTraffic;
      const targetSpeed = mustStopForRed
        ? 0
        : mustBrakeTraffic
          ? 1.5
          : actor.baseSpeed * jamSlowFactor;
      actor.currentSpeed = THREE.MathUtils.damp(actor.currentSpeed, targetSpeed, 5.2, dt);

      // Advance along avenue or secondary street and turn/wrap cleanly without entering parks!
      const nextAlong = along + actor.dir * actor.currentSpeed * dt;
      let wrappedAlong = nextAlong;
      if (actor.isSecondary) {
        if (wrappedAlong >= actor.maxAlong) {
          wrappedAlong = actor.maxAlong;
          actor.dir = -1;
          actor.lateralOffset = getTrafficLateralCoord(actor.axis, actor.dir, 0, true);
        } else if (wrappedAlong <= actor.minAlong) {
          wrappedAlong = actor.minAlong;
          actor.dir = 1;
          actor.lateralOffset = getTrafficLateralCoord(actor.axis, actor.dir, 0, true);
        }
      } else {
        if (wrappedAlong > actor.maxAlong) wrappedAlong = actor.minAlong;
        else if (wrappedAlong < actor.minAlong) wrappedAlong = actor.maxAlong;
      }

      if (actor.axis === 'NS') {
        actor.x = actor.avenueCoord + actor.lateralOffset;
        actor.z = wrappedAlong;
      } else {
        actor.x = wrappedAlong;
        actor.z = actor.avenueCoord + actor.lateralOffset;
      }
      if (actor.isSecondary && isSpecialParkZone(actor.x, actor.z)) {
        actor.dir = (actor.dir === 1 ? -1 : 1) as 1 | -1;
      }
      actor.y = getFlyoverElevationAt(actor.x, actor.z);

      // Distance + Camera Frustum culling for AI traffic meshes (simulation continues seamlessly)
      const dx = actor.x - refX;
      const dz = actor.z - refZ;
      const distSq = dx * dx + dz * dz;
      let isVis = distSq < TRAFFIC_VIS_DIST_SQ;
      if (isVis) {
        const radius =
          actor.kind === 'bmtc-bus' ||
          actor.kind === 'ksrtc-bus' ||
          actor.kind === 'ac-vajra-bus' ||
          actor.kind === 'water-tanker'
            ? 5.2
            : 2.8;
        _cullSphere.center.set(actor.x, actor.y + 1.2, actor.z);
        _cullSphere.radius = radius;
        if (!_frustum.intersectsSphere(_cullSphere)) {
          isVis = false;
          this.trafficFrustumCulledCount += 1;
        }
      }
      if (actor.mesh.root.visible !== isVis) actor.mesh.root.visible = isVis;
      if (!isVis) continue;
      this.trafficVisibleCount += 1;

      actor.mesh.root.position.set(actor.x, actor.y, actor.z);
      actor.mesh.root.rotation.y = getTrafficYaw(actor.axis, actor.dir);

      if (distSq < TRAFFIC_DETAIL_DIST_SQ) {
        for (const w of actor.mesh.wheels) {
          w.rotation.x -= actor.currentSpeed * dt * 2.4;
        }
        const brkMat = actor.braking ? TRAFFIC_LIGHT_MATS.brakeOn : TRAFFIC_LIGHT_MATS.brakeOff;
        for (const b of actor.mesh.brakeLights) {
          b.material = brkMat;
        }
        const lMat =
          actor.blinking === 'left' && blinkPhase ? TRAFFIC_LIGHT_MATS.indOn : TRAFFIC_LIGHT_MATS.indOff;
        for (const lInd of actor.mesh.leftIndicators) {
          lInd.material = lMat;
        }
        const rMat =
          actor.blinking === 'right' && blinkPhase ? TRAFFIC_LIGHT_MATS.indOn : TRAFFIC_LIGHT_MATS.indOff;
        for (const rInd of actor.mesh.rightIndicators) {
          rInd.material = rMat;
        }
      }
    }
  }

  private stepParticles(dt: number): void {
    let anyUpdated = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyUpdated = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummyPos.set(0, -50, 0);
        _dummyScale.set(0.001, 0.001, 0.001);
        _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
        this.particleMesh.setMatrixAt(i, _dummyMat);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const s = Math.max(0.05, 1 - p.life / p.maxLife);
      _dummyPos.set(p.x, p.y, p.z);
      _dummyScale.set(s, s, s);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      this.particleMesh.setMatrixAt(i, _dummyMat);
    }
    if (anyUpdated) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private triggerCollision(reasonLabel: string, bounceBackSpeed = 0.35): void {
    if (this.collisionCooldown > 0) return;
    this.collisionCooldown = 0.9;
    this.collisions += 1;
    if (!MISSIONS[this.missionId].isFreeRoam) {
      this.physics.health = Math.max(0, this.physics.health - 1);
    }
    this.physics.speed *= -bounceBackSpeed;
    this.hitstopTimer = 0.055;
    this.trauma = Math.min(1, this.trauma + 0.85);
    this.audio.playCollision(1);
    this.spawnParticleBurst(
      this.physics.x,
      this.physics.y + 0.7,
      this.physics.z,
      0xf97316,
      18,
    );
    this.setFeedback(reasonLabel, 'bad', 2.2);

    if (this.physics.health <= 0 && !MISSIONS[this.missionId].isFreeRoam) {
      this.finishMission(false, 'Vehicle damaged beyond repair!');
    }
  }

  private finishMission(victory: boolean, failReason: string): void {
    const mission = MISSIONS[this.missionId];
    const vehicle = VEHICLES[this.vehicleId];
    this.gameState = 'gameover';
    this.audio.updateContinuous({
      playing: false,
      speedKmh: 0,
      gas: false,
      screechIntensity: 0,
      isRain: this.weather === 'rain',
    });
    this.audio.playOutcome(victory);

    const outcome = computeMissionOutcome(mission, {
      victory,
      failReason,
      vehicleId: this.vehicleId,
      timeRemaining: Math.max(0, this.timeRemaining),
      elapsedTime: this.elapsedTime,
      distanceTraveled: this.physics.distanceTraveled,
      fuelRemaining: this.physics.fuel,
      healthRemaining: this.physics.health,
      maxHealth: vehicle.maxHealth,
      collisions: this.collisions,
      indicatorBonuses: this.indicatorBonuses,
      smoothCoins: this.smoothCoins,
      topSpeedKmh: this.topSpeedKmh,
    });
    this.emitHudNow();
    this.callbacks.onMissionEnd(outcome);
  }

  private stepPlaying(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    const mission = MISSIONS[this.missionId];
    const vehicle = VEHICLES[this.vehicleId];

    if (this.feedbackTimer > 0) {
      this.feedbackTimer -= dt;
      if (this.feedbackTimer <= 0) this.feedbackText = '';
    }
    if (this.collisionCooldown > 0) this.collisionCooldown -= dt;
    if (this.trauma > 0) this.trauma = Math.max(0, this.trauma - 1.9 * dt);

    if (this.indicator !== 'none') {
      this.blinkTimer += dt;
      if (this.blinkTimer >= 0.42) {
        this.blinkTimer = 0;
        this.blinkOn = !this.blinkOn;
        this.audio.playIndicatorClick(this.blinkOn);
      }
    } else {
      this.blinkOn = false;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.stepParticles(dt);
      this.updateCamera(dt);
      return;
    }

    this.elapsedTime += dt;
    if (!mission.isFreeRoam) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    }

    const activeErrand = CITY_ERRANDS[this.errandIndex] ?? null;
    const focusX = this.playerMode === 'on-foot' ? this.pedState.x : this.physics.x;
    const focusZ = this.playerMode === 'on-foot' ? this.pedState.z : this.physics.z;
    let input = this.getCurrentDrivingInput();
    let speedKmh = Math.abs(this.physics.speed) * 3.6;

    if (this.playerMode === 'on-foot') {
      const forward =
        (this.touchGas || this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.touchBrake || this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const strafe =
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
      const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

      const stepped = stepOnFootMovement(this.pedState, { forward, strafe, sprint }, dt);
      this.pedState.x = stepped.x;
      this.pedState.y = stepped.y;
      this.pedState.z = stepped.z;
      this.pedState.yaw = stepped.yaw;
      this.pedState.speedMs = stepped.speedMs;

      this.pedMesh.root.position.set(this.pedState.x, this.pedState.y, this.pedState.z);
      this.pedMesh.root.rotation.y = this.pedState.yaw;

      if (stepped.speedMs > 0.2) {
        this.pedState.walkPhase += stepped.speedMs * dt * 3.1;
        const swing = Math.sin(this.pedState.walkPhase) * 0.62;
        this.pedMesh.leftLeg.rotation.x = swing;
        this.pedMesh.rightLeg.rotation.x = -swing;
        this.pedMesh.leftArm.rotation.x = -swing * 0.78;
        this.pedMesh.rightArm.rotation.x = swing * 0.78;
        this.pedMesh.torsoGroup.rotation.x = sprint ? 0.14 : 0.06;
        this.pedMesh.root.position.y =
          this.pedState.y + Math.abs(Math.sin(this.pedState.walkPhase)) * 0.045;
      } else {
        this.pedMesh.leftLeg.rotation.x = THREE.MathUtils.damp(this.pedMesh.leftLeg.rotation.x, 0, 9, dt);
        this.pedMesh.rightLeg.rotation.x = THREE.MathUtils.damp(this.pedMesh.rightLeg.rotation.x, 0, 9, dt);
        this.pedMesh.leftArm.rotation.x = THREE.MathUtils.damp(this.pedMesh.leftArm.rotation.x, 0, 9, dt);
        this.pedMesh.rightArm.rotation.x = THREE.MathUtils.damp(this.pedMesh.rightArm.rotation.x, 0, 9, dt);
        this.pedMesh.torsoGroup.rotation.x = THREE.MathUtils.damp(this.pedMesh.torsoGroup.rotation.x, 0, 9, dt);
      }

      // Check On-Foot Errand objective completion!
      if (activeErrand) {
        const distErrand = Math.hypot(
          this.pedState.x - activeErrand.x,
          this.pedState.z - activeErrand.z,
        );
        if (distErrand <= 5.2) {
          this.runCoins += activeErrand.rewardCoins;
          this.smoothCoins += activeErrand.rewardCoins;
          this.errandsCompleted += 1;
          this.audio.playCoin();
          this.spawnParticleBurst(
            this.pedState.x,
            this.pedState.y + 1.5,
            this.pedState.z,
            0xfacc15,
            18,
          );
          this.setFeedback(
            `✓ ${activeErrand.locationLabel} Errand Complete! (+${activeErrand.rewardCoins} ₹)`,
            'good',
            3.2,
          );
          this.errandIndex = (this.errandIndex + 1) % CITY_ERRANDS.length;
          this.world.configureErrand(CITY_ERRANDS[this.errandIndex]);
        }
      }

      // Allow on-foot arrival at custom GPS pin or non-parking mission destination
      if (!mission.isParkingMission && !mission.isFreeRoam && !this.customDest) {
        const distDestFoot = Math.hypot(
          this.pedState.x - mission.destX,
          this.pedState.z - mission.destZ,
        );
        if (distDestFoot <= Math.max(7, mission.destRadius * 0.6)) {
          this.finishMission(true, '');
          return;
        }
      }

      this.audio.updateContinuous({
        playing: false,
        speedKmh: 0,
        gas: false,
        screechIntensity: 0,
        isRain: this.weather === 'rain',
      });
    } else {
      // Optional Auto-Drive along Bengaluru GPS path (with signal & traffic gap compliance)
      if (this.autoDrive) {
        const activeDest = this.customDest
          ? { x: this.customDest.x, z: this.customDest.z }
          : mission.isFreeRoam
            ? {
                x: [-372, -220, 220, 0, 440][
                  Math.floor(this.elapsedTime / 35) % 5
                ],
                z: [-110, 0, 0, 220, -220][
                  Math.floor(this.elapsedTime / 35) % 5
                ],
              }
            : { x: mission.destX, z: mission.destZ };
        const autoPath = computeGpsRoute(
          this.physics.x,
          this.physics.z,
          activeDest.x,
          activeDest.z,
          this.trafficSim,
        );
        let redLightAhead = false;
        let vehicleGapAhead = 999;
        const fwdX = -Math.sin(this.physics.yaw);
        const fwdZ = -Math.cos(this.physics.yaw);
        const absNs = Math.abs(fwdZ) >= Math.abs(fwdX);
        if (this.physics.y < 0.7) {
          for (const ax of AVENUE_COORDS) {
            for (const az of AVENUE_COORDS) {
              const dx = ax - this.physics.x;
              const dz = az - this.physics.z;
              const proj = dx * fwdX + dz * fwdZ;
              const lat = Math.abs(dx * -fwdZ + dz * fwdX);
              if (proj > 12 && proj < 27 && lat < 11) {
                if (!this.world.isSignalGreenFor(ax, az, absNs ? 'NS' : 'EW')) {
                  redLightAhead = true;
                  break;
                }
              }
            }
            if (redLightAhead) break;
          }
        }
        for (const actor of this.trafficPool) {
          if (!actor.activeInPool || Math.abs(actor.y - this.physics.y) > 2.0) continue;
          const dx = actor.x - this.physics.x;
          const dz = actor.z - this.physics.z;
          const proj = dx * fwdX + dz * fwdZ;
          const lat = Math.abs(dx * -fwdZ + dz * fwdX);
          if (proj > 0 && proj < vehicleGapAhead && lat < 3.0) {
            vehicleGapAhead = proj;
          }
        }
        input = computeAutoCruiseInput(
          { x: this.physics.x, z: this.physics.z, yaw: this.physics.yaw, speed: this.physics.speed },
          autoPath,
          {
            redLightAhead,
            vehicleGapAhead,
            maxCruiseSpeedMs: Math.min(18, (vehicle.maxSpeedKmh / 3.6) * 0.72),
          },
        );
        this.indicator = input.indicator;
        this.gear = 'D';
      }

      const prevLaneBucket = this.physics.lastLaneBucket;
      const prevRoadId = this.physics.prevRoadId;

      this.physics = stepVehiclePhysics(this.physics, input, vehicle, dt, {
        isRain: this.weather === 'rain',
        isFuelSaver: mission.id === 'mg-road-fuel',
        sensitivity: this.steeringSensitivity,
      });

      speedKmh = Math.abs(this.physics.speed) * 3.6;
      if (speedKmh > this.topSpeedKmh) this.topSpeedKmh = Math.round(speedKmh);

      // Indicator lane-change bonus
      if (this.physics.prevRoadId === prevRoadId && this.physics.lastLaneBucket !== prevLaneBucket) {
        const res = scoreLaneChange(
          prevLaneBucket,
          this.physics.lastLaneBucket,
          input.indicator,
          this.physics.speed,
        );
        if (res.matched) {
          this.runCoins += res.coins;
          this.smoothCoins += res.coins;
          this.indicatorBonuses += 1;
          this.audio.playCoin();
          this.spawnParticleBurst(this.physics.x, this.physics.y + 1.4, this.physics.z, 0xfacc15, 10);
          this.setFeedback(`+${res.coins} ₹ · Clean Indicator Lane Change!`, 'good', 2.0);
        }
      }

      // City road hazards (potholes & speed breakers)
      if (this.physics.y < 0.6) {
        for (const h of this.world.hazards) {
          if (h.cooldown > 0) continue;
          if (
            checkBoxOverlap(
              this.physics.x,
              this.physics.z,
              vehicle.width * 0.82,
              vehicle.length * 0.85,
              h.x,
              h.z,
              h.width,
              h.length,
            )
          ) {
            h.cooldown = 3.0;
            if (h.type === 'speedbreaker') {
              this.pendingBumpImpulse += speedKmh > 38 ? 2.6 : 0.85;
              if (speedKmh > 38) {
                this.physics.bounceVelY = 4.6;
                this.trauma = Math.min(1, this.trauma + 0.35);
                this.audio.playCollision(0.45);
                this.setFeedback('Speed Breaker! Slow down over humps', 'warn', 1.6);
              } else {
                this.runCoins += 10;
                this.smoothCoins += 10;
                this.audio.playCoin();
                this.setFeedback('+10 ₹ Smooth Hump Crossing', 'good', 1.4);
              }
            } else if (speedKmh > 25) {
              this.pendingBumpImpulse -= 2.2;
              this.physics.bounceVelY = 3.5;
              this.physics.speed *= 0.82;
              this.trauma = Math.min(1, this.trauma + 0.45);
              this.audio.playCollision(0.55);
              this.setFeedback('Bengaluru Pothole! Dodge dark patches', 'warn', 1.7);
            }
          }
        }
      }

      // Spring-Mass-Damper vehicle suspension solver (heave, pitch, roll)
      const surface = getRoadSurfaceIntensityAt(this.physics.x, this.physics.z);
      this.suspensionState = stepSuspensionSpringDamper(
        this.suspensionState,
        {
          speedMs: this.physics.speed,
          prevSpeedMs: this.prevSpeedMs,
          steerNorm: this.physics.steerAngle / MAX_STEER_RAD,
          surfaceIntensity: surface.intensity,
          bumpSignal: surface.bumpSignal,
          bumpImpulse: this.pendingBumpImpulse,
        },
        dt,
      );
      this.prevSpeedMs = this.physics.speed;
      this.pendingBumpImpulse = 0;

      // Traffic collisions (with vertical clearance check for flyovers!)
      for (const actor of this.trafficPool) {
        if (!actor.activeInPool) continue;
        if (Math.abs(this.physics.y - actor.y) > 2.2) continue;
        if (
          checkBoxOverlap(
            this.physics.x,
            this.physics.z,
            vehicle.width * 0.84,
            vehicle.length * 0.86,
            actor.x,
            actor.z,
            actor.mesh.width * 0.84,
            actor.mesh.length * 0.84,
          )
        ) {
          this.triggerCollision(`Crashed into ${actor.kind.replace(/-/g, ' ')}!`, 0.45);
          break;
        }
      }

      // Indiranagar Parking evaluation
      if (mission.isParkingMission && mission.parkingSlot) {
        const slot = mission.parkingSlot;
        if (
          checkBoxOverlap(
            this.physics.x,
            this.physics.z,
            vehicle.width * 0.84,
            vehicle.length * 0.84,
            slot.x + 6.6,
            slot.z,
            3.9,
            1.8,
          ) ||
          checkBoxOverlap(
            this.physics.x,
            this.physics.z,
            vehicle.width * 0.84,
            vehicle.length * 0.84,
            slot.x - 6.3,
            slot.z,
            2.8,
            1.5,
          )
        ) {
          this.triggerCollision('Scratched a parked vehicle!', 0.35);
        }

        const align = evaluateParkingAlignment(
          this.physics.x,
          this.physics.z,
          this.physics.yaw,
          this.physics.speed,
          slot,
        );
        if (align.inZone && align.aligned && align.stopped) {
          this.physics.parkingHoldTime += dt;
          this.world.parkingZoneMat.color.setHex(0x4ade80);
          if (this.physics.parkingHoldTime >= slot.requiredHoldSec) {
            this.finishMission(true, '');
            return;
          }
        } else {
          this.physics.parkingHoldTime = Math.max(0, this.physics.parkingHoldTime - dt * 2);
          this.world.parkingZoneMat.color.setHex(align.inZone ? 0xfacc15 : 0xffffff);
        }
      } else if (this.customDest) {
        const distCustom = Math.hypot(
          this.physics.x - this.customDest.x,
          this.physics.z - this.customDest.z,
        );
        if (distCustom <= 18) {
          const label = this.customDest.label;
          this.runCoins += 50;
          this.smoothCoins += 50;
          this.audio.playCoin();
          this.spawnParticleBurst(this.physics.x, this.physics.y + 1.5, this.physics.z, 0xfacc15, 16);
          this.setFeedback(`📍 Arrived at ${label}! (+50 ₹)`, 'good', 3.0);
          this.clearCustomDestination();
        }
      } else if (!mission.isFreeRoam) {
        const distDest = Math.hypot(this.physics.x - mission.destX, this.physics.z - mission.destZ);
        if (distDest <= mission.destRadius) {
          this.finishMission(true, '');
          return;
        }
      }

      const { sprayProb, smokeProb } = computeTireVfxRate({
        speedKmh,
        weather: this.weather,
        handbrake: input.handbrake,
        brake: input.brake,
        steerNorm: this.physics.steerAngle / MAX_STEER_RAD,
      });
      this.tireVfxAccum += dt;
      if (this.tireVfxAccum >= 0.048 && (sprayProb > 0.05 || smokeProb > 0.05)) {
        this.tireVfxAccum = 0;
        const sinY = Math.sin(this.physics.yaw);
        const cosY = Math.cos(this.physics.yaw);
        const rearOffset = vehicle.length * 0.36;
        const halfTrack = vehicle.width * 0.36;
        const baseRearX = this.physics.x + sinY * rearOffset;
        const baseRearZ = this.physics.z + cosY * rearOffset;
        if (smokeProb > 0 && Math.random() < smokeProb) {
          this.spawnParticleBurst(
            baseRearX - cosY * halfTrack,
            this.physics.y + 0.18,
            baseRearZ + sinY * halfTrack,
            0x94a3b8,
            1,
          );
          this.spawnParticleBurst(
            baseRearX + cosY * halfTrack,
            this.physics.y + 0.18,
            baseRearZ - sinY * halfTrack,
            0x94a3b8,
            1,
          );
        } else if (sprayProb > 0 && Math.random() < sprayProb) {
          this.spawnParticleBurst(
            baseRearX - cosY * halfTrack,
            this.physics.y + 0.16,
            baseRearZ + sinY * halfTrack,
            0xdbeafe,
            1,
          );
          this.spawnParticleBurst(
            baseRearX + cosY * halfTrack,
            this.physics.y + 0.16,
            baseRearZ - sinY * halfTrack,
            0xdbeafe,
            1,
          );
        }
      }

      const screech =
        input.handbrake && speedKmh > 18
          ? Math.min(1, speedKmh / 55)
          : (Math.abs(input.steerTarget) > 0.65 && speedKmh > 38) ||
              (input.brake && speedKmh > 35)
            ? Math.min(1, speedKmh / 70)
            : 0;

      this.audio.updateContinuous({
        playing: true,
        speedKmh,
        gas: input.gas,
        screechIntensity: screech,
        isRain: this.weather === 'rain',
      });
    }

    // Zone discovery toast in Free Roam & across Bengaluru (works both driving & on foot!)
    const curZone = getZoneNameAt(focusX, focusZ);
    if (!this.visitedZones.has(curZone)) {
      this.visitedZones.add(curZone);
      this.runCoins += 30;
      this.smoothCoins += 30;
      this.audio.playCoin();
      this.setFeedback(`Entering ${curZone} (+30 ₹)`, 'info', 2.4);
    }

    // Time or Fuel failure (skipped in Free Roam, auto-refill in Free Roam)
    if (mission.isFreeRoam && this.physics.fuel < 15) {
      this.physics.fuel = 100;
    } else if (!mission.isFreeRoam) {
      if (this.timeRemaining <= 0) {
        this.finishMission(false, 'Time ran out in Bengaluru traffic!');
        return;
      }
      if (this.playerMode === 'driving' && this.physics.fuel <= 0 && Math.abs(this.physics.speed) < 0.25) {
        this.finishMission(false, 'Out of fuel! Coast smoothly next time.');
        return;
      }
    }

    // Step dynamic peak-hour traffic state & scale active vehicles smoothly
    this.trafficSim = stepTrafficSim(
      this.trafficSim,
      dt,
      this.elapsedTime,
      this.activeTrafficCount,
    );
    const trafficSummary = summarizeTrafficSim(this.trafficSim, this.activeTrafficCount);
    const targetCount = this.getTargetTrafficCount(mission, trafficSummary.overallDensity);
    if (targetCount !== this.activeTrafficCount) {
      this.activeTrafficCount = targetCount;
      for (let idx = 0; idx < this.trafficPool.length; idx++) {
        const act = this.trafficPool[idx];
        const distPlayer = Math.hypot(act.x - focusX, act.z - focusZ);
        if (idx < targetCount && !act.activeInPool && distPlayer > 55) {
          act.activeInPool = true;
          act.mesh.root.visible = distPlayer < (this.performanceMode ? 175 : 275);
        } else if (idx >= targetCount && act.activeInPool && distPlayer > 65) {
          act.activeInPool = false;
          act.mesh.root.visible = false;
        }
      }
    }

    this.syncPlayerMesh(dt);
    this.updateCamera(dt);
    this.updateCameraFrustum();
    this.stepTraffic(dt, mission);
    this.world.update(
      focusX,
      focusZ,
      this.elapsedTime,
      dt,
      this.weather,
      trafficSummary,
    );
    const tierCfg = QUALITY_TIERS[this.getEffectiveTier()];
    this.pedestrians.update(
      dt,
      this.elapsedTime,
      focusX,
      focusZ,
      this.world.isSignalGreenFor,
      this.performanceMode,
      _frustum,
      tierCfg.npcVisDist,
      tierCfg.npcAnimDist,
      this.weather,
    );
    this.stepParticles(dt);

    // Sun shadow frustum tracks active focus across the 1120m Bengaluru city when CSM fallback is active
    if (!this.csm && this.sunLight.castShadow) {
      const sd = this.currentAtmo.sunDir;
      this.sunLight.position.set(focusX + sd.x * 85, Math.max(24, sd.y * 85), focusZ + sd.z * 85);
      this.sunLight.target.position.set(focusX, 0, focusZ);
      this.sunLight.target.updateMatrixWorld();
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.12) {
      this.hudEmitAccum = 0;
      this.emitHudNow();
    }
  }

  private updateCamera(dt: number): void {
    const shake = this.trauma * this.trauma * 0.45;
    const shakeX = (Math.random() - 0.5) * shake;
    const shakeY = (Math.random() - 0.5) * shake;

    if (this.playerMode === 'on-foot') {
      let yawDiff = this.pedState.yaw - this.camYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.camYaw += yawDiff * (1 - Math.exp(-8.5 * Math.min(dt, 0.25)));

      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      _camTargetPos.set(
        this.pedState.x + sinY * 4.4 + shakeX * 0.3,
        this.pedState.y + 2.35 + shakeY * 0.3,
        this.pedState.z + cosY * 4.4,
      );
      this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-11 * dt));
      _camLookAt.set(
        this.pedState.x - Math.sin(this.pedState.yaw) * 4.2,
        this.pedState.y + 1.45,
        this.pedState.z - Math.cos(this.pedState.yaw) * 4.2,
      );
      this.camera.lookAt(_camLookAt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 60, 6, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.cameraMode === 'cockpit' && this.playerMesh) {
      const offset = this.playerMesh.cockpitEyeOffset;
      const sinY = Math.sin(this.physics.yaw);
      const cosY = Math.cos(this.physics.yaw);
      const wx = this.physics.x + offset.x * cosY + offset.z * sinY;
      const wz = this.physics.z - offset.x * sinY + offset.z * cosY;
      const wy = this.physics.y + offset.y + this.suspensionState.heave * 0.72;

      this.camera.position.set(wx + shakeX * 0.25, wy + shakeY * 0.25, wz);
      _camLookAt.set(wx - sinY * 20, wy - 0.5, wz - cosY * 20);
      this.camera.lookAt(_camLookAt);
      const targetFov = 68 + Math.min(10, Math.abs(this.physics.speed) * 0.3);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Smooth yaw-lag chase camera so cornering feels weighty and natural
    let yawDiff = this.physics.yaw - this.camYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.camYaw += yawDiff * (1 - Math.exp(-7.2 * Math.min(dt, 0.25)));

    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const chaseDist = 7.8;
    const chaseHeight = 3.45;

    _camTargetPos.set(
      this.physics.x + sinY * chaseDist + shakeX,
      this.physics.y + chaseHeight + shakeY,
      this.physics.z + cosY * chaseDist,
    );
    const alpha = 1 - Math.exp(-10.0 * dt);
    this.camera.position.lerp(_camTargetPos, alpha);

    const lookSin = Math.sin(this.physics.yaw);
    const lookCos = Math.cos(this.physics.yaw);
    _camLookAt.set(
      this.physics.x - lookSin * 8.5,
      this.physics.y + 1.38,
      this.physics.z - lookCos * 8.5,
    );
    this.camera.lookAt(_camLookAt);

    const gasHeld = this.touchGas || this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const targetFov = computeDynamicChaseFov(this.physics.speed, gasHeld);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();
  }

  private stepTitleTour(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    this.elapsedTime += dt;
    const t = this.elapsedTime;
    const mission = MISSIONS[this.missionId];

    if (!this.activeHarnessPreset && !this.harnessViewLocked) {
      // Panoramic front vista mirroring Photo 1: Ambedkar Veedhi traffic & curbs, pointed fence,
      // Dr. B.R. Ambedkar bronze statue, topiary gardens & full 96m Vidhana Soudha right of menu
      this.camera.position.set(
        -186 + Math.sin(t * 0.2) * 3.0,
        9.8 + Math.sin(t * 0.3) * 0.5,
        -34 + Math.cos(t * 0.2) * 3.0,
      );
      this.camera.lookAt(-278, 12.0, -56);
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
    }
    this.updateCameraFrustum();

    this.stepTraffic(dt, mission);
    this.world.update(-220, -60, this.elapsedTime, dt, this.weather);
    const tierCfg = QUALITY_TIERS[this.getEffectiveTier()];
    this.pedestrians.update(
      dt,
      this.elapsedTime,
      -220,
      -60,
      this.world.isSignalGreenFor,
      this.performanceMode,
      _frustum,
      tierCfg.npcVisDist,
      tierCfg.npcAnimDist,
      this.weather,
    );
  }

  private emitHudNow(): void {
    const mission = MISSIONS[this.missionId];
    const vehicle = VEHICLES[this.vehicleId];
    const activeErrand = CITY_ERRANDS[this.errandIndex] ?? null;

    const focusX = this.playerMode === 'on-foot' ? this.pedState.x : this.physics.x;
    const focusZ = this.playerMode === 'on-foot' ? this.pedState.z : this.physics.z;
    const focusYaw = this.playerMode === 'on-foot' ? this.pedState.yaw : this.physics.yaw;

    const activeDestX = this.customDest
      ? this.customDest.x
      : mission.isFreeRoam && activeErrand
        ? activeErrand.x
        : mission.destX;
    const activeDestZ = this.customDest
      ? this.customDest.z
      : mission.isFreeRoam && activeErrand
        ? activeErrand.z
        : mission.destZ;

    const distToDest = Math.round(Math.hypot(focusX - activeDestX, focusZ - activeDestZ));
    const initialDist = Math.max(
      1,
      Math.hypot(activeDestX - mission.startX, activeDestZ - mission.startZ),
    );

    let progressPct = 0;
    let parkingPct = 0;
    let parkingInZone = false;

    if (mission.isParkingMission && mission.parkingSlot && !this.customDest) {
      const slot = mission.parkingSlot;
      progressPct = Math.max(0, Math.min(100, Math.round((1 - distToDest / initialDist) * 100)));
      parkingPct = Math.min(
        100,
        Math.round((this.physics.parkingHoldTime / slot.requiredHoldSec) * 100),
      );
      parkingInZone = evaluateParkingAlignment(
        this.physics.x,
        this.physics.z,
        this.physics.yaw,
        this.physics.speed,
        slot,
      ).inZone;
    } else if (mission.isFreeRoam && !this.customDest) {
      progressPct = 100;
    } else {
      progressPct = Math.max(0, Math.min(100, Math.round((1 - distToDest / initialDist) * 100)));
    }

    const gpsPath =
      mission.isFreeRoam && !this.customDest && !activeErrand
        ? []
        : computeGpsRoute(
            focusX,
            focusZ,
            activeDestX,
            activeDestZ,
            this.trafficSim,
          );
    const { etaSeconds, delaySeconds } = computeRouteEtaAndDelay(gpsPath, this.trafficSim);
    const trafficSummary = summarizeTrafficSim(this.trafficSim, this.activeTrafficCount);

    const trafficDots: HudSnapshot['trafficDots'] = [];
    for (const actor of this.trafficPool) {
      if (!actor.activeInPool) continue;
      const dx = actor.x - focusX;
      const dz = actor.z - focusZ;
      if (dx * dx + dz * dz > 480 * 480) continue;
      trafficDots.push({
        x: actor.x,
        z: actor.z,
        yaw: getTrafficYaw(actor.axis, actor.dir),
        kind: actor.kind,
      });
    }

    const distToCar = Math.hypot(this.pedState.x - this.physics.x, this.pedState.z - this.physics.z);
    const canEnterVehicle = this.playerMode === 'on-foot' && distToCar <= 6.5;
    const nearestPlace = findNearestInteractivePlace(focusX, focusZ, this.visitedPlaces);
    const boardableTraffic =
      this.playerMode === 'on-foot' && !canEnterVehicle
        ? findNearestBoardableTraffic(this.pedState.x, this.pedState.y, this.pedState.z, this.trafficPool, 4.8)
        : null;
    const canInteractPlace = this.playerMode === 'on-foot' && nearestPlace !== null;

    let interactPrompt: string | null = null;
    if (this.playerMode === 'on-foot') {
      if (canEnterVehicle) {
        interactPrompt = 'Press [F] to Enter Your Vehicle';
      } else if (boardableTraffic) {
        interactPrompt = `Press [F] to Drive Nearby ${boardableTraffic.kind.replace(/-/g, ' ')}`;
      } else if (nearestPlace) {
        interactPrompt = `Press [V] to Explore ${nearestPlace.place.name}${
          nearestPlace.alreadyVisited ? '' : ` (+${nearestPlace.place.rewardCoins} ₹)`
        }`;
      } else if (activeErrand && Math.hypot(focusX - activeErrand.x, focusZ - activeErrand.z) < 28) {
        interactPrompt = `Walk into Beacon (${Math.round(Math.hypot(focusX - activeErrand.x, focusZ - activeErrand.z))}m) · ${activeErrand.locationLabel}`;
      }
    } else if (Math.abs(this.physics.speed) < 3.5) {
      interactPrompt = nearestPlace
        ? `Press [F] to Exit & [V] Explore ${nearestPlace.place.name}`
        : 'Press [F] to Exit Vehicle · [U] Auto-Drive';
    }

    this.callbacks.onHudUpdate({
      speedKmh: Math.round(
        (this.playerMode === 'on-foot' ? this.pedState.speedMs : Math.abs(this.physics.speed)) *
          3.6,
      ),
      gear: this.gear,
      gearNumber: this.physics.gearNumber,
      fuel: Math.round(this.physics.fuel),
      health: this.physics.health,
      maxHealth: vehicle.maxHealth,
      timeRemaining: Math.ceil(this.timeRemaining),
      progressPct,
      distanceToDestMeters: distToDest,
      odometerMeters: Math.round(this.physics.distanceTraveled),
      runCoins: this.runCoins,
      totalCoins: this.totalCoins + this.runCoins,
      indicator: this.indicator,
      indicatorBlinkOn: this.blinkOn,
      steerAngleNorm: this.physics.steerAngle / MAX_STEER_RAD,
      parkingPct,
      parkingInZone,
      feedbackText: this.feedbackText,
      feedbackTone: this.feedbackTone,
      zoneName: getZoneNameAt(focusX, focusZ),
      playerX: focusX,
      playerZ: focusZ,
      playerYaw: focusYaw,
      destX: activeDestX,
      destZ: activeDestZ,
      gpsPath,
      trafficDots,
      signalDots: this.world.getSignalDots(),
      isFreeRoam: mission.isFreeRoam && !this.customDest,
      trafficSummary,
      routeEtaSeconds: etaSeconds,
      routeDelaySeconds: delaySeconds,
      playerMode: this.playerMode,
      autoDrive: this.autoDrive,
      canEnterVehicle,
      canInteractPlace,
      interactPrompt,
      activeErrandLabel: activeErrand ? `${activeErrand.title} (+${activeErrand.rewardCoins} ₹)` : null,
      errandsCompleted: this.errandsCompleted,
      placesVisited: this.visitedPlaces.size,
    });
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      if (this.externalPaused) {
        this.frameId = window.setTimeout(tick, 180);
        return;
      }
      const nowMs = performance.now();
      const rawDt = Math.max(0.001, (nowMs - this.lastTickMs) * 0.001);
      const frameMs = Math.min(250, rawDt * 1000);
      this.lastTickMs = nowMs;

      const jsStart = performance.now();
      if (this.gameState === 'title') {
        this.stepTitleTour(rawDt);
      } else if (
        this.gameState === 'playing' &&
        !this.photoMode &&
        !this.activeHarnessPreset &&
        !this.harnessViewLocked
      ) {
        this.stepPlaying(rawDt);
      }
      this.renderFrame();
      const jsMs = performance.now() - jsStart;

      this.perfFrameEmaMs = this.perfFrameEmaMs * 0.85 + frameMs * 0.15;
      this.perfJsEmaMs = this.perfJsEmaMs * 0.85 + jsMs * 0.15;

      if (this.qualityTier === 'auto') {
        const prevTier = this.autoScaler.effectiveTier;
        const prevScale = this.autoScaler.renderScale;
        const targetFps = QUALITY_TIERS[prevTier].targetFps;
        this.autoScaler = stepAutoQualityScaler(
          this.autoScaler,
          frameMs,
          targetFps,
          this.isSoftwareGl,
        );
        if (
          this.autoScaler.effectiveTier !== prevTier ||
          this.autoScaler.renderScale !== prevScale
        ) {
          this.applyQualityConfig();
        }
      }

      this.perfEmitAccum += rawDt;
      if (this.perfEmitAccum >= 0.25) {
        this.perfEmitAccum = 0;
        this.emitPerfNow();
      }

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    tick();
  }

  private updateDepthOfField(): void {
    if (!this.bokehPass) return;

    if (!this.photoMode || this.gameState === 'title') {
      this.bokehPass.enabled = false;
      return;
    }

    this.bokehPass.enabled = true;
    const uniforms = this.bokehPass.materialBokeh.uniforms as Record<string, THREE.IUniform>;
    uniforms.aspect.value = this.camera.aspect;

    if (this.cameraMode === 'cockpit') {
      uniforms.focus.value = 12.0;
      uniforms.aperture.value = 0.00022;
      uniforms.maxblur.value = 0.0055;
      return;
    }

    // Focus plane locked precisely to the player vehicle's center along camera forward axis
    this.camera.getWorldDirection(_camForward);
    _toCar.set(this.physics.x, this.physics.y + 0.85, this.physics.z).sub(this.camera.position);
    const carFocusDist = Math.max(2.0, _toCar.dot(_camForward));

    uniforms.focus.value = carFocusDist;
    uniforms.aperture.value = 0.00026;
    uniforms.maxblur.value = 0.006;
  }

  private renderFrame(): void {
    if (this.csm) {
      if (Math.abs(this.camera.fov - this.lastCsmFov) > 0.35) {
        this.lastCsmFov = this.camera.fov;
        this.csm.updateFrustums();
      }
      this.csm.update();
    }
    const cfg = QUALITY_TIERS[this.getEffectiveTier()];
    const usePhoto = this.photoMode && this.gameState !== 'title';
    const usePost = (!this.isSoftwareGl || this.forcePostHarness) && cfg.bloomEnabled;
    if (usePhoto || usePost) {
      this.updateDepthOfField();
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'F3' || e.code === 'Backquote') {
      e.preventDefault();
      this.callbacks.onTogglePerfOverlay?.();
      this.emitPerfNow();
      return;
    }

    if (this.gameState !== 'playing') return;

    if (this.photoMode) {
      if (e.code === 'Escape' || e.code === 'KeyO') {
        e.preventDefault();
        this.callbacks.onTogglePhotoMode();
      } else if (e.code === 'KeyC') {
        this.callbacks.onToggleCamera();
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      this.callbacks.onRequestPause();
      return;
    }

    if (e.repeat) return;

    if (e.code === 'KeyO') {
      this.callbacks.onTogglePhotoMode();
      return;
    }
    if (e.code === 'KeyC') {
      this.callbacks.onToggleCamera();
      return;
    }
    if (e.code === 'KeyT') {
      this.callbacks.onToggleWeather();
      return;
    }
    if (e.code === 'KeyM') {
      this.callbacks.onToggleMute();
      return;
    }
    if (e.code === 'KeyR') {
      this.setGear(this.gear === 'D' ? 'R' : 'D');
      return;
    }
    if (e.code === 'KeyQ') {
      this.toggleIndicator('left');
      return;
    }
    if (e.code === 'KeyE') {
      this.toggleIndicator('right');
      return;
    }
    if (e.code === 'KeyH') {
      this.honkHorn();
      return;
    }
    if (e.code === 'KeyB') {
      this.cycleRadioStation(1);
      return;
    }
    if (e.code === 'KeyG') {
      e.preventDefault();
      this.callbacks.onToggleCityMap?.();
      return;
    }
    if (e.code === 'KeyF') {
      e.preventDefault();
      this.toggleOnFoot();
      return;
    }
    if (e.code === 'KeyV') {
      e.preventDefault();
      this.interactNearbyPlace();
      return;
    }
    if (e.code === 'KeyU') {
      e.preventDefault();
      this.toggleAutoDrive();
      return;
    }
    if (
      this.autoDrive &&
      this.playerMode === 'driving' &&
      (e.code === 'KeyW' ||
        e.code === 'KeyS' ||
        e.code === 'KeyA' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space')
    ) {
      this.autoDrive = false;
      this.setFeedback('Manual Driving Takeover', 'info', 1.4);
    }
    if (e.code === 'Space') {
      e.preventDefault();
    }

    this.keys.add(e.code);
    this.emitCurrentInput();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (this.gameState === 'playing') {
      this.emitCurrentInput();
    }
  };

  private onWindowBlur = () => {
    this.keys.clear();
    this.touchGas = false;
    this.touchBrake = false;
    this.touchHandbrake = false;
    this.touchSteer = null;
    if (this.gameState === 'playing') {
      this.emitCurrentInput();
    }
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.csm?.updateFrustums();
    this.renderFrame();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onWindowBlur);

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(this.container);

    (window as unknown as Record<string, unknown>).__NAMMA_HARNESS__ = {
      applyPreset: (id: ReferencePresetId) => this.applyHarnessPreset(id),
      setView: (
        camX: number,
        camY: number,
        camZ: number,
        lookX: number,
        lookY: number,
        lookZ: number,
        tod?: TimeOfDayId,
        weather?: WeatherMode,
        fov?: number,
      ) => this.setHarnessView(camX, camY, camZ, lookX, lookY, lookZ, tod, weather, fov),
      clearPreset: () => this.clearHarnessPreset(),
      setForcePost: (enabled: boolean) => {
        this.forcePostHarness = enabled;
        this.syncPostProcessing();
        this.renderFrame();
      },
      setQualityTier: (tier: QualityTier) => this.setQualityTier(tier),
      setTimeOfDay: (tod: TimeOfDayId) => this.setTimeOfDay(tod),
      getTimeOfDay: () => this.getTimeOfDay(),
      forceSlowFrame: (ms?: number) => this.forceSlowFrame(ms),
      getPerfMetrics: () => this.getPerfMetrics(),
      togglePerfOverlay: () => this.callbacks.onTogglePerfOverlay?.(),
      placePlayerForTest: (x: number, z: number, onFoot?: boolean) =>
        this.placePlayerForTest(x, z, onFoot),
      getVisitedPlacesCount: () => this.visitedPlaces.size,
    };
  }

  public dispose(): void {
    this.disposed = true;
    delete (window as unknown as Record<string, unknown>).__NAMMA_HARNESS__;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onWindowBlur);
    this.resizeObserver?.disconnect();
    if (this.csm) {
      this.csm.remove();
      this.csm.dispose();
      this.csm = null;
    }
    for (const tex of this.outdoorEnvCache.values()) {
      tex.dispose();
    }
    this.outdoorEnvCache.clear();
    this.bloomPass?.dispose();
    this.filmicPass?.dispose();
    this.bokehPass?.dispose();
    this.outputPass?.dispose();
    this.renderPass?.dispose();
    this.composer?.dispose();
    this.pedestrians?.dispose();
    this.world.dispose();
    this.shadowTex.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
