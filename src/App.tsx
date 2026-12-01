import { useCallback, useEffect, useRef, useState } from 'react';
import { BengaluruAtlasView } from './components/BengaluruAtlasView';
import { BengaluruMapModal } from './components/BengaluruMapModal';
import { CineReelLabView, type CapturedPhotoItem } from './components/CineReelLabView';
import { DrivingHUD } from './components/DrivingHUD';
import { PhotoModeOverlay } from './components/PhotoModeOverlay';
import { PerfOverlay } from './components/PerfOverlay';
import { StatusModals } from './components/StatusModals';
import { TitleOverlay } from './components/TitleOverlay';
import { WorkspaceHeader, type WorkspaceTab } from './components/WorkspaceHeader';
import { BengaluruSceneController } from './game/BengaluruScene';
import type { BengaluruDistrictPoint } from './game/bengaluruLocations';
import {
  createTrafficSimState,
  getNextRadioStation,
  loadSaveData,
  persistSaveData,
  purchaseOrSelectVehicle,
  summarizeTrafficSim,
} from './game/rules';
import { TIME_OF_DAY_ORDER } from './game/atmosphere';
import type {
  CameraMode,
  DrivingInput,
  GameState,
  GarageSaveData,
  HudSnapshot,
  MissionId,
  PerfMetricsSnapshot,
  QualityTier,
  RadioStationId,
  RunStats,
  SteeringSensitivity,
  TimeOfDayId,
  TrafficMode,
  VehicleId,
  WeatherMode,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  gear: 'D',
  gearNumber: 1,
  fuel: 100,
  health: 4,
  maxHealth: 4,
  timeRemaining: 92,
  progressPct: 0,
  distanceToDestMeters: 416,
  odometerMeters: 0,
  runCoins: 0,
  totalCoins: 150,
  indicator: 'none',
  indicatorBlinkOn: false,
  steerAngleNorm: 0,
  parkingPct: 0,
  parkingInZone: false,
  feedbackText: '',
  feedbackTone: 'info',
  zoneName: 'Electronic City & Silk Board',
  playerX: -3.2,
  playerZ: 536,
  playerYaw: 0,
  destX: 0,
  destZ: 120,
  gpsPath: [],
  trafficDots: [],
  signalDots: [],
  isFreeRoam: false,
  trafficSummary: summarizeTrafficSim(createTrafficSimState('auto'), 20),
  routeEtaSeconds: 32,
  routeDelaySeconds: 8,
  playerMode: 'driving',
  autoDrive: false,
  canEnterVehicle: false,
  canInteractPlace: false,
  interactPrompt: null,
  activeErrandLabel: null,
  errandsCompleted: 0,
  placesVisited: 0,
};

const INITIAL_INPUT: DrivingInput = {
  gas: false,
  brake: false,
  handbrake: false,
  steerTarget: 0,
  gear: 'D',
  indicator: 'none',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BengaluruSceneController | null>(null);

  const [save, setSave] = useState<GarageSaveData>(() => loadSaveData());
  const [workspace, setWorkspace] = useState<WorkspaceTab>('drive');
  const [gameState, setGameState] = useState<GameState>('title');
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [weather, setWeather] = useState<WeatherMode>('sunny');
  const [muted, setMuted] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [showCityMap, setShowCityMap] = useState(false);
  const [lastSavedPhoto, setLastSavedPhoto] = useState<string | null>(null);
  const [capturedPhotos, setCapturedPhotos] = useState<CapturedPhotoItem[]>([]);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [input, setInput] = useState<DrivingInput>(INITIAL_INPUT);
  const [showPerfOverlay, setShowPerfOverlay] = useState(false);
  const [perfMetrics, setPerfMetrics] = useState<PerfMetricsSnapshot | null>(null);
  const [runStats, setRunStats] = useState<RunStats | null>(null);

  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '',
  );
  const [mapsKeyLoading, setMapsKeyLoading] = useState<boolean>(
    () => !(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''),
  );

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    if (mapsApiKey) {
      setMapsKeyLoading(false);
      return;
    }
    let cancelled = false;
    fetch('/api/maps-config')
      .then((res) => (res.ok ? res.json() : { mapsApiKey: '' }))
      .then((data: { mapsApiKey?: string }) => {
        if (!cancelled && data.mapsApiKey) {
          setMapsApiKey(data.mapsApiKey);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setMapsKeyLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mapsApiKey]);

  useEffect(() => {
    document.body.dataset.state = gameState;
    document.body.dataset.photomode = photoMode ? 'true' : 'false';
    document.body.dataset.workspace = workspace;
    document.body.dataset.playermode = hud.playerMode;
    document.body.dataset.autodrive = String(hud.autoDrive);
    document.body.dataset.performancemode = String(save.performanceMode);
  }, [gameState, photoMode, workspace, hud.playerMode, hud.autoDrive, save.performanceMode]);

  useEffect(() => {
    sceneRef.current?.setExternalPaused(workspace !== 'drive' || showCityMap);
  }, [workspace, showCityMap]);

  const startMission = useCallback(
    (missionOverride?: MissionId) => {
      const ctrl = sceneRef.current;
      const targetMission = missionOverride ?? save.selectedMission;
      if (missionOverride && missionOverride !== save.selectedMission) {
        const nextSave = { ...save, selectedMission: missionOverride };
        setSave(nextSave);
        persistSaveData(nextSave);
      }
      if (ctrl) {
        ctrl.setTotalCoins(save.coins);
        ctrl.setVehicle(save.selectedVehicle);
        ctrl.resetMissionRun(targetMission);
        ctrl.setExternalPaused(false);
        ctrl.setState('playing');
      }
      setWorkspace('drive');
      setShowCityMap(false);
      setPhotoMode(false);
      setLastSavedPhoto(null);
      setRunStats(null);
      setGameState('playing');
    },
    [save],
  );

  const handleDriveDistrict = useCallback(
    (district: BengaluruDistrictPoint, customLabel?: string) => {
      const ctrl = sceneRef.current;
      const targetMission: MissionId = customLabel ? 'free-roam' : district.missionId;
      const nextSave = { ...save, selectedMission: targetMission };
      setSave(nextSave);
      persistSaveData(nextSave);

      if (ctrl) {
        ctrl.setTotalCoins(nextSave.coins);
        ctrl.setVehicle(nextSave.selectedVehicle);
        ctrl.spawnAtLocation(
          targetMission,
          district.spawnX,
          district.spawnZ,
          district.spawnYaw,
          customLabel || district.name,
        );
        ctrl.setExternalPaused(false);
        ctrl.setState('playing');
      }

      setPhotoMode(false);
      setLastSavedPhoto(null);
      setRunStats(null);
      setGameState('playing');
      setWorkspace('drive');
    },
    [save],
  );

  const toggleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const next = prev === 'chase' ? 'cockpit' : 'chase';
      sceneRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  const toggleWeather = useCallback(() => {
    setWeather((prev) => {
      const next = prev === 'sunny' ? 'rain' : 'sunny';
      sceneRef.current?.setWeather(next);
      return next;
    });
  }, []);

  const toggleMute = useCallback(() => {
    const ctrl = sceneRef.current;
    if (!ctrl) return;
    const nextMuted = ctrl.audio.toggleMute();
    setMuted(nextMuted);
  }, []);

  const togglePhotoMode = useCallback(() => {
    setPhotoMode((prev) => {
      const next = !prev;
      sceneRef.current?.setPhotoMode(next);
      if (!next) setLastSavedPhoto(null);
      return next;
    });
  }, []);

  const captureFrameItem = useCallback((): CapturedPhotoItem | null => {
    const ctrl = sceneRef.current;
    if (!ctrl) return null;
    const { dataUrl, width, height } = ctrl.captureHighResScreenshot();
    const item: CapturedPhotoItem = {
      id: `capture-${Date.now()}`,
      label: `${hud.zoneName} (${cameraMode})`,
      dataUrl,
      width,
      height,
      createdAt: new Date().toLocaleTimeString(),
    };
    setCapturedPhotos((prev) => [item, ...prev].slice(0, 8));
    return item;
  }, [hud.zoneName, cameraMode]);

  const handleCapturePhoto = useCallback(() => {
    const item = captureFrameItem();
    if (!item) return;
    const link = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    link.href = item.dataUrl;
    link.download = `namma-driving-bengaluru-${stamp}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setLastSavedPhoto(`Saved ${item.width}×${item.height} PNG`);
  }, [captureFrameItem]);

  const handleSendToCineReel = useCallback(() => {
    captureFrameItem();
    setPhotoMode(false);
    sceneRef.current?.setPhotoMode(false);
    setWorkspace('cinereel');
  }, [captureFrameItem]);

  const handlePause = useCallback(() => {
    setPhotoMode(false);
    setShowCityMap(false);
    setLastSavedPhoto(null);
    setGameState((prev) => {
      if (prev !== 'playing') return prev;
      sceneRef.current?.setState('paused');
      return 'paused';
    });
  }, []);

  const handleResume = useCallback(() => {
    sceneRef.current?.setState('playing');
    setGameState('playing');
  }, []);

  const handleMissionEnd = useCallback((stats: RunStats) => {
    setPhotoMode(false);
    setLastSavedPhoto(null);
    setRunStats(stats);
    setGameState('gameover');
    setSave((prev) => {
      const prevBest = prev.bestScores[stats.missionId] ?? 0;
      const nextSave: GarageSaveData = {
        ...prev,
        coins: prev.coins + stats.totalCoinsEarned,
        bestScores: {
          ...prev.bestScores,
          [stats.missionId]: Math.max(prevBest, stats.score),
        },
      };
      persistSaveData(nextSave);
      sceneRef.current?.setTotalCoins(nextSave.coins);
      return nextSave;
    });
  }, []);

  const handleRadioChangeFromScene = useCallback((station: RadioStationId) => {
    setSave((prev) => {
      const next = { ...prev, radioStation: station };
      persistSaveData(next);
      return next;
    });
  }, []);

  const toggleCityMap = useCallback(() => {
    setShowCityMap((prev) => !prev);
  }, []);

  const togglePerfOverlay = useCallback(() => {
    setShowPerfOverlay((prev) => !prev);
  }, []);

  const callbacksRef = useRef({
    onHudUpdate: setHud,
    onMissionEnd: handleMissionEnd,
    onRequestPause: handlePause,
    onToggleCamera: toggleCamera,
    onToggleWeather: toggleWeather,
    onToggleMute: toggleMute,
    onTogglePhotoMode: togglePhotoMode,
    onToggleCityMap: toggleCityMap,
    onRadioChange: handleRadioChangeFromScene,
    onPerfUpdate: setPerfMetrics,
    onTogglePerfOverlay: togglePerfOverlay,
    onAtmosphereSync: (tod: TimeOfDayId, w: WeatherMode) => {
      setWeather(w);
      setSave((prev) => (prev.timeOfDay === tod ? prev : { ...prev, timeOfDay: tod }));
    },
    onInputSync: setInput,
  });

  useEffect(() => {
    callbacksRef.current = {
      onHudUpdate: setHud,
      onMissionEnd: handleMissionEnd,
      onRequestPause: handlePause,
      onToggleCamera: toggleCamera,
      onToggleWeather: toggleWeather,
      onToggleMute: toggleMute,
      onTogglePhotoMode: togglePhotoMode,
      onToggleCityMap: toggleCityMap,
      onRadioChange: handleRadioChangeFromScene,
      onPerfUpdate: setPerfMetrics,
      onTogglePerfOverlay: togglePerfOverlay,
      onAtmosphereSync: (tod: TimeOfDayId, w: WeatherMode) => {
        setWeather(w);
        setSave((prev) => (prev.timeOfDay === tod ? prev : { ...prev, timeOfDay: tod }));
      },
      onInputSync: setInput,
    };
  }, [
    handleMissionEnd,
    handlePause,
    toggleCamera,
    toggleWeather,
    toggleMute,
    togglePhotoMode,
    toggleCityMap,
    handleRadioChangeFromScene,
    togglePerfOverlay,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initialSave = loadSaveData();
    const ctrl = new BengaluruSceneController(
      container,
      {
        onHudUpdate: (h) => callbacksRef.current.onHudUpdate(h),
        onMissionEnd: (s) => callbacksRef.current.onMissionEnd(s),
        onRequestPause: () => callbacksRef.current.onRequestPause(),
        onToggleCamera: () => callbacksRef.current.onToggleCamera(),
        onToggleWeather: () => callbacksRef.current.onToggleWeather(),
        onToggleMute: () => callbacksRef.current.onToggleMute(),
        onTogglePhotoMode: () => callbacksRef.current.onTogglePhotoMode(),
        onToggleCityMap: () => callbacksRef.current.onToggleCityMap(),
        onRadioChange: (st) => callbacksRef.current.onRadioChange(st),
        onPerfUpdate: (p) => callbacksRef.current.onPerfUpdate(p),
        onTogglePerfOverlay: () => callbacksRef.current.onTogglePerfOverlay(),
        onAtmosphereSync: (tod, w) => callbacksRef.current.onAtmosphereSync(tod, w),
        onInputSync: (inp) => callbacksRef.current.onInputSync(inp),
      },
      {
        missionId: initialSave.selectedMission,
        vehicleId: initialSave.selectedVehicle,
        weather: 'sunny',
        timeOfDay: initialSave.timeOfDay,
        totalCoins: initialSave.coins,
        steeringSensitivity: initialSave.steeringSensitivity,
        trafficMode: initialSave.trafficMode,
        radioStation: initialSave.radioStation,
        performanceMode: initialSave.performanceMode,
        qualityTier: initialSave.qualityTier,
      },
    );
    sceneRef.current = ctrl;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      ctrl.resetMissionRun(initialSave.selectedMission);
      ctrl.setState('playing');
      setGameState('playing');
    }

    return () => {
      ctrl.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (workspace !== 'drive' || gameState !== 'title') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        startMission();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [workspace, gameState, startMission]);

  const handleSelectMission = (id: MissionId) => {
    const nextSave = { ...save, selectedMission: id };
    setSave(nextSave);
    persistSaveData(nextSave);
    sceneRef.current?.setMission(id);
  };

  const handleSelectOrUnlockVehicle = (id: VehicleId) => {
    const nextSave = purchaseOrSelectVehicle(save, id);
    if (nextSave !== save) {
      setSave(nextSave);
      persistSaveData(nextSave);
      sceneRef.current?.setTotalCoins(nextSave.coins);
      sceneRef.current?.setVehicle(nextSave.selectedVehicle);
    }
  };

  const handleSelectSensitivity = (steeringSensitivity: SteeringSensitivity) => {
    const nextSave = { ...save, steeringSensitivity };
    setSave(nextSave);
    persistSaveData(nextSave);
    sceneRef.current?.setSteeringSensitivity(steeringSensitivity);
  };

  const handleCycleSensitivity = () => {
    const order: SteeringSensitivity[] = ['chill', 'realistic', 'sport'];
    const next = order[(order.indexOf(save.steeringSensitivity) + 1) % order.length];
    handleSelectSensitivity(next);
  };

  const handleSelectTrafficMode = (trafficMode: TrafficMode) => {
    const nextSave = { ...save, trafficMode };
    setSave(nextSave);
    persistSaveData(nextSave);
    sceneRef.current?.setTrafficMode(trafficMode);
  };

  const handleSelectRadioStation = (radioStation: RadioStationId) => {
    const nextSave = { ...save, radioStation };
    setSave(nextSave);
    persistSaveData(nextSave);
    sceneRef.current?.setRadioStation(radioStation);
  };

  const handleCycleRadio = (dir: 1 | -1) => {
    const next = getNextRadioStation(save.radioStation, dir);
    handleSelectRadioStation(next);
  };

  const handleToggleRadioPower = () => {
    const next: RadioStationId = save.radioStation === 'off' ? 'radio-mirchi' : 'off';
    handleSelectRadioStation(next);
  };

  const handleSelectQualityTier = (qualityTier: QualityTier) => {
    const nextPerf = qualityTier === 'low';
    const nextSave = { ...save, qualityTier, performanceMode: nextPerf };
    setSave(nextSave);
    persistSaveData(nextSave);
    sceneRef.current?.setQualityTier(qualityTier);
  };

  const handleTogglePerformanceMode = () => {
    const nextPerf = !save.performanceMode;
    handleSelectQualityTier(nextPerf ? 'low' : 'high');
  };

  const handleSelectTimeOfDay = (timeOfDay: TimeOfDayId) => {
    const nextSave = { ...save, timeOfDay };
    setSave(nextSave);
    persistSaveData(nextSave);
    sceneRef.current?.setTimeOfDay(timeOfDay);
  };

  const handleCycleTimeOfDay = () => {
    const idx = TIME_OF_DAY_ORDER.indexOf(save.timeOfDay);
    const next = TIME_OF_DAY_ORDER[(idx + 1) % TIME_OF_DAY_ORDER.length];
    handleSelectTimeOfDay(next);
  };

  const handleBackToTitle = () => {
    sceneRef.current?.setState('title');
    sceneRef.current?.resetMissionRun(save.selectedMission);
    setRunStats(null);
    setGameState('title');
  };

  const showWorkspaceHeader =
    workspace !== 'drive' || (gameState !== 'playing' && !photoMode);

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-stone-950">
      {/* Case A Top-Level Google Maps Platform Quota Notice */}
      {quotaExceeded && (
        <div
          data-testid="gmp-quota-banner"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm shrink-0"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <main className="relative flex-1 overflow-hidden bg-stone-950">
        {/* Persistent 3D WebGL Canvas */}
        <div
          ref={mountRef}
          data-testid="game-canvas"
          className="absolute inset-0 w-full h-full"
        />

      {showWorkspaceHeader && (
        <WorkspaceHeader
          activeTab={workspace}
          captureCount={capturedPhotos.length}
          onSelectTab={(tab) => {
            if (tab !== 'drive' && gameState === 'playing') {
              sceneRef.current?.setState('paused');
              setGameState('paused');
            }
            setWorkspace(tab);
          }}
        />
      )}

      {workspace === 'drive' && gameState === 'title' && (
        <TitleOverlay
          save={save}
          weather={weather}
          muted={muted}
          onSelectMission={handleSelectMission}
          onSelectOrUnlockVehicle={handleSelectOrUnlockVehicle}
          onSelectSensitivity={handleSelectSensitivity}
          onSelectTrafficMode={handleSelectTrafficMode}
          onSelectRadioStation={handleSelectRadioStation}
          onTogglePerformanceMode={handleTogglePerformanceMode}
          onSelectQualityTier={handleSelectQualityTier}
          onSelectTimeOfDay={handleSelectTimeOfDay}
          onCycleTimeOfDay={handleCycleTimeOfDay}
          onToggleWeather={toggleWeather}
          onToggleMute={toggleMute}
          onStart={() => startMission()}
        />
      )}

      {workspace === 'drive' && gameState === 'playing' && !photoMode && (
        <DrivingHUD
          hud={hud}
          input={input}
          missionId={save.selectedMission}
          cameraMode={cameraMode}
          weather={weather}
          timeOfDay={save.timeOfDay}
          muted={muted}
          steeringSensitivity={save.steeringSensitivity}
          radioStation={save.radioStation}
          onSteerChange={(norm) => sceneRef.current?.setTouchSteer(norm)}
          onPedalsChange={(gas, brake, handbrake) =>
            sceneRef.current?.setTouchPedals(gas, brake, handbrake)
          }
          onToggleGear={() =>
            sceneRef.current?.setGear(input.gear === 'D' ? 'R' : 'D')
          }
          onToggleIndicator={(side) => sceneRef.current?.toggleIndicator(side)}
          onHorn={() => sceneRef.current?.honkHorn()}
          onToggleCamera={toggleCamera}
          onCycleTimeOfDay={handleCycleTimeOfDay}
          onToggleWeather={toggleWeather}
          onToggleMute={toggleMute}
          onCycleSensitivity={handleCycleSensitivity}
          onCycleRadio={handleCycleRadio}
          onToggleRadioPower={handleToggleRadioPower}
          onToggleOnFoot={() => sceneRef.current?.toggleOnFoot()}
          onInteractPlace={() => sceneRef.current?.interactNearbyPlace()}
          onToggleAutoDrive={() => sceneRef.current?.toggleAutoDrive()}
          onPhotoMode={togglePhotoMode}
          onOpenCityMap={() => setShowCityMap(true)}
          onOpenAtlas={() => {
            setShowCityMap(false);
            sceneRef.current?.setState('paused');
            setGameState('paused');
            setWorkspace('atlas');
          }}
          onPause={handlePause}
        />
      )}

      {workspace === 'drive' && gameState === 'playing' && showCityMap && !photoMode && (
        <BengaluruMapModal
          hud={hud}
          onSetCustomDestination={(x, z, label) => {
            sceneRef.current?.setCustomDestination(x, z, label);
            setShowCityMap(false);
          }}
          onClearCustomDestination={() => {
            sceneRef.current?.clearCustomDestination();
            setShowCityMap(false);
          }}
          onClose={() => setShowCityMap(false)}
        />
      )}

      {workspace === 'drive' && gameState === 'playing' && photoMode && (
        <PhotoModeOverlay
          lastSavedInfo={lastSavedPhoto}
          onCapture={handleCapturePhoto}
          onSendToCineReel={handleSendToCineReel}
          onExit={togglePhotoMode}
        />
      )}

      {workspace === 'drive' && (gameState === 'paused' || gameState === 'gameover') && (
        <StatusModals
          gameState={gameState}
          missionId={save.selectedMission}
          runStats={runStats}
          steeringSensitivity={save.steeringSensitivity}
          trafficMode={save.trafficMode}
          radioStation={save.radioStation}
          performanceMode={save.performanceMode}
          qualityTier={save.qualityTier}
          timeOfDay={save.timeOfDay}
          onSelectSensitivity={handleSelectSensitivity}
          onSelectTrafficMode={handleSelectTrafficMode}
          onSelectRadioStation={handleSelectRadioStation}
          onTogglePerformanceMode={handleTogglePerformanceMode}
          onSelectQualityTier={handleSelectQualityTier}
          onSelectTimeOfDay={handleSelectTimeOfDay}
          onResume={handleResume}
          onRestart={() => startMission()}
          onBackToTitle={handleBackToTitle}
          onNextMission={(nextId) => startMission(nextId)}
        />
      )}

      {showPerfOverlay && perfMetrics && (
        <PerfOverlay metrics={perfMetrics} onClose={() => setShowPerfOverlay(false)} />
      )}

      {workspace === 'atlas' && (
        <BengaluruAtlasView
          mapsApiKey={mapsApiKey}
          mapsKeyLoading={mapsKeyLoading}
          trafficMode={save.trafficMode}
          onChangeTrafficMode={handleSelectTrafficMode}
          onDriveDistrict={handleDriveDistrict}
        />
      )}

        {workspace === 'cinereel' && (
          <CineReelLabView
            capturedPhotos={capturedPhotos}
            onCaptureCurrent3DScene={captureFrameItem}
          />
        )}
      </main>
    </div>
  );
}
