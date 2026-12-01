import React, { useEffect, useRef, useState } from 'react';
import {
  CITY_BUILDINGS,
  SECONDARY_STREETS,
  isSecondarySegmentAllowed,
} from '../game/cityLayout';
import {
  AVENUE_COORDS,
  BENGALURU_FM_STATIONS,
  MISSIONS,
  STEERING_PROFILES,
} from '../game/rules';
import { TIME_OF_DAY_ICONS, TIME_OF_DAY_LABELS } from '../game/atmosphere';
import type {
  CameraMode,
  DrivingInput,
  HudSnapshot,
  MissionId,
  RadioStationId,
  SteeringSensitivity,
  TimeOfDayId,
  WeatherMode,
} from '../game/types';

interface DrivingHUDProps {
  hud: HudSnapshot;
  input: DrivingInput;
  missionId: MissionId;
  cameraMode: CameraMode;
  weather: WeatherMode;
  timeOfDay: TimeOfDayId;
  muted: boolean;
  steeringSensitivity: SteeringSensitivity;
  radioStation: RadioStationId;
  onSteerChange: (norm: number | null) => void;
  onPedalsChange: (gas: boolean, brake: boolean, handbrake: boolean) => void;
  onToggleGear: () => void;
  onToggleIndicator: (side: 'left' | 'right') => void;
  onHorn: () => void;
  onToggleCamera: () => void;
  onCycleTimeOfDay: () => void;
  onToggleWeather: () => void;
  onToggleMute: () => void;
  onCycleSensitivity: () => void;
  onCycleRadio: (dir: 1 | -1) => void;
  onToggleRadioPower: () => void;
  onToggleOnFoot: () => void;
  onInteractPlace?: () => void;
  onToggleAutoDrive: () => void;
  onPhotoMode: () => void;
  onOpenCityMap: () => void;
  onOpenAtlas: () => void;
  onPause: () => void;
}

export const DrivingHUD: React.FC<DrivingHUDProps> = ({
  hud,
  input,
  missionId,
  cameraMode,
  weather,
  timeOfDay,
  muted,
  steeringSensitivity,
  radioStation,
  onSteerChange,
  onPedalsChange,
  onToggleGear,
  onToggleIndicator,
  onHorn,
  onToggleCamera,
  onCycleTimeOfDay,
  onToggleWeather,
  onToggleMute,
  onCycleSensitivity,
  onCycleRadio,
  onToggleRadioPower,
  onToggleOnFoot,
  onInteractPlace,
  onToggleAutoDrive,
  onPhotoMode,
  onOpenCityMap,
  onOpenAtlas,
  onPause,
}) => {
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const mission = MISSIONS[missionId];
  const activeStation = BENGALURU_FM_STATIONS.find((s) => s.id === radioStation) ?? null;
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingWheel = useRef(false);
  const gasHeld = useRef(false);
  const brakeHeld = useRef(false);
  const handbrakeHeld = useRef(false);
  const ghostFuelRef = useRef(hud.fuel);

  useEffect(() => {
    const id = window.setInterval(() => {
      ghostFuelRef.current += (hud.fuel - ghostFuelRef.current) * 0.2;
    }, 100);
    return () => window.clearInterval(id);
  }, [hud.fuel]);

  // Draw rotating 2D Bengaluru GPS Mini-Map Radar
  useEffect(() => {
    const canvas = radarCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const S = canvas.width;
    const cx = S * 0.5;
    const cy = S * 0.54;
    const scale = 0.19; // ~580m diameter radar view across the 5x5 city

    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, S, S);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, S * 0.5, S * 0.47, 0, Math.PI * 2);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(hud.playerYaw);
    ctx.translate(-hud.playerX * scale, -hud.playerZ * scale);

    // Cubbon Park & Lalbagh green turf + Ulsoor Lake water
    ctx.fillStyle = 'rgba(21, 128, 61, 0.36)';
    ctx.fillRect(-204 * scale, -204 * scale, 188 * scale, 188 * scale);
    ctx.fillRect(-424 * scale, 16 * scale, 188 * scale, 188 * scale);

    ctx.fillStyle = 'rgba(14, 116, 144, 0.58)';
    ctx.fillRect(38 * scale, -182 * scale, 144 * scale, 144 * scale);

    // City building footprints (small kiosks to skyscrapers) on radar
    for (const b of CITY_BUILDINGS) {
      if (Math.abs(b.x - hud.playerX) > 320 || Math.abs(b.z - hud.playerZ) > 320) continue;
      ctx.fillStyle =
        b.tier === 'skyscraper' || b.tier === 'high'
          ? 'rgba(148, 163, 184, 0.45)'
          : 'rgba(100, 116, 139, 0.34)';
      ctx.fillRect(
        (b.x - b.w * 0.5) * scale,
        (b.z - b.d * 0.5) * scale,
        Math.max(1.5, b.w * scale),
        Math.max(1.5, b.d * scale),
      );
    }

    // Secondary neighborhood streets (12m wide)
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.6, 12 * scale);
    ctx.lineCap = 'butt';
    for (const sc of SECONDARY_STREETS) {
      for (let along = -530; along <= 520; along += 20) {
        if (isSecondarySegmentAllowed('NS', sc, along + 10)) {
          ctx.beginPath();
          ctx.moveTo(sc * scale, along * scale);
          ctx.lineTo(sc * scale, (along + 20) * scale);
          ctx.stroke();
        }
        if (isSecondarySegmentAllowed('EW', sc, along + 10)) {
          ctx.beginPath();
          ctx.moveTo(along * scale, sc * scale);
          ctx.lineTo((along + 20) * scale, sc * scale);
          ctx.stroke();
        }
      }
    }

    // 5x5 Bengaluru avenue grid
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(2.5, 21 * scale);
    ctx.lineCap = 'round';
    for (const ax of AVENUE_COORDS) {
      ctx.beginPath();
      ctx.moveTo(ax * scale, -560 * scale);
      ctx.lineTo(ax * scale, 560 * scale);
      ctx.stroke();
    }
    for (const az of AVENUE_COORDS) {
      ctx.beginPath();
      ctx.moveTo(-560 * scale, az * scale);
      ctx.lineTo(560 * scale, az * scale);
      ctx.stroke();
    }

    // Dynamic Peak-Hour Traffic Jam Heat Overlay on Congested Corridors
    for (const cor of hud.trafficSummary.corridors) {
      if (cor.congestion < 0.58) continue;
      ctx.strokeStyle =
        cor.congestion >= 0.75 ? 'rgba(239, 68, 68, 0.72)' : 'rgba(245, 158, 11, 0.65)';
      ctx.lineWidth = Math.max(2.0, 14 * scale);
      ctx.beginPath();
      if (cor.axis === 'NS') {
        ctx.moveTo(cor.coord * scale, -540 * scale);
        ctx.lineTo(cor.coord * scale, 540 * scale);
      } else {
        ctx.moveTo(-540 * scale, cor.coord * scale);
        ctx.lineTo(540 * scale, cor.coord * scale);
      }
      ctx.stroke();
    }

    // Roundabouts: Trinity Circle (0,0) & Hebbal NE (440,-440)
    for (const rb of [
      { x: 0, z: 0 },
      { x: 440, z: -440 },
    ]) {
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = Math.max(2.5, 18 * scale);
      ctx.beginPath();
      ctx.arc(rb.x * scale, rb.z * scale, 24 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.arc(rb.x * scale, rb.z * scale, 9.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing GPS route polyline
    if (hud.gpsPath.length >= 2) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3.0;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(hud.gpsPath[0].x * scale, hud.gpsPath[0].z * scale);
      for (let i = 1; i < hud.gpsPath.length; i++) {
        ctx.lineTo(hud.gpsPath[i].x * scale, hud.gpsPath[i].z * scale);
      }
      ctx.stroke();
    }

    // Live intersection traffic light dots
    for (const sig of hud.signalDots) {
      ctx.fillStyle = sig.nsGreen ? '#22c55e' : '#ef4444';
      ctx.beginPath();
      ctx.arc(sig.x * scale, sig.z * scale, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Traffic dots
    for (const td of hud.trafficDots) {
      ctx.fillStyle =
        td.kind === 'bmtc-bus' || td.kind === 'ac-vajra-bus'
          ? '#38bdf8'
          : td.kind === 'ksrtc-bus'
            ? '#f87171'
            : td.kind === 'police-suv'
              ? '#60a5fa'
              : td.kind === 'ai-auto'
                ? '#4ade80'
                : td.kind === 'scooter' || td.kind === 'delivery-scooter'
                  ? '#fb923c'
                  : td.kind === 'sedan-cab'
                    ? '#fde047'
                    : '#e2e8f0';
      const isBus =
        td.kind === 'bmtc-bus' || td.kind === 'ksrtc-bus' || td.kind === 'ac-vajra-bus';
      ctx.beginPath();
      ctx.arc(td.x * scale, td.z * scale, isBus ? 2.6 : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Destination beacon pin
    if (!hud.isFreeRoam) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(hud.destX * scale, hud.destZ * scale, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    ctx.restore();

    // Radar outer ring + center player chevron
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, S * 0.5, S * 0.47, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx + 4.5, cy + 5);
    ctx.lineTo(cx, cy + 2.5);
    ctx.lineTo(cx - 4.5, cy + 5);
    ctx.closePath();
    ctx.fill();
  }, [
    hud.playerX,
    hud.playerZ,
    hud.playerYaw,
    hud.destX,
    hud.destZ,
    hud.gpsPath,
    hud.trafficDots,
    hud.signalDots,
    hud.isFreeRoam,
    hud.trafficSummary,
  ]);

  const handleWheelPointer = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const rawAngle = Math.atan2(dx, -dy);
    const norm = Math.max(-1, Math.min(1, rawAngle / 1.35));
    onSteerChange(norm);
  };

  const wheelDeg = Math.round(hud.steerAngleNorm * 135);
  const isLeftBlink = hud.indicator === 'left' && hud.indicatorBlinkOn;
  const isRightBlink = hud.indicator === 'right' && hud.indicatorBlinkOn;
  const gearLabel = hud.gear === 'R' ? 'R' : `D${Math.max(1, hud.gearNumber)}`;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Rotating GPS Radar + Mission + Fuel & Health (Collapsible) */}
        {hudCollapsed ? (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setHudCollapsed(false);
            }}
            className="pointer-events-auto rounded-xl border border-stone-700/80 px-3 py-1.5 text-xs font-extrabold text-yellow-300 shadow-lg cursor-pointer"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            {mission.name} · Expand HUD
          </button>
        ) : (
          <div
            className="pointer-events-auto rounded-2xl border border-stone-700/80 p-2.5 shadow-xl flex items-center gap-3"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
          <button
            type="button"
            tabIndex={-1}
            data-testid="minimap-open-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCityMap();
            }}
            title="Click to open Full Bengaluru City Map [G]"
            className="relative rounded-full shrink-0 cursor-pointer group"
          >
            <canvas
              ref={radarCanvasRef}
              width={112}
              height={112}
              aria-label="Bengaluru GPS Mini-Map Radar"
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border border-stone-600/80 group-hover:border-yellow-400 transition-colors"
            />
            <span className="absolute bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-stone-950/90 border border-stone-700 text-[9px] font-black text-yellow-300 tracking-wider">
              MAP [G]
            </span>
          </button>

          <div className="min-w-[148px]">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] uppercase tracking-wider font-extrabold text-yellow-400 truncate max-w-[120px]">
                {mission.name}
              </div>
              <div
                className={`text-base font-black tabular-nums ${
                  hud.isFreeRoam
                    ? 'text-cyan-300'
                    : hud.timeRemaining <= 10
                      ? 'text-red-400'
                      : 'text-stone-100'
                }`}
                aria-label={
                  hud.isFreeRoam
                    ? 'Free Roam Mode'
                    : `Time remaining ${hud.timeRemaining} seconds`
                }
              >
                {hud.isFreeRoam ? 'FREE' : `${hud.timeRemaining}s`}
              </div>
            </div>

            <div className="text-[11px] font-bold text-emerald-300 truncate max-w-[180px]">
              {hud.zoneName}
            </div>
            <div className="text-[11px] font-bold text-stone-300 tabular-nums mt-0.5">
              {mission.isParkingMission
                ? `Park Hold ${hud.parkingPct}% · ${hud.distanceToDestMeters}m`
                : hud.isFreeRoam
                  ? `Odo ${hud.odometerMeters}m · ${hud.trafficSummary.phaseLabel}`
                  : `GPS ${hud.distanceToDestMeters}m · ETA ${hud.routeEtaSeconds}s${hud.routeDelaySeconds > 2 ? ` (+${hud.routeDelaySeconds}s jam)` : ''}`}
            </div>
            {hud.trafficSummary.jammedCorridorLabel && (
              <div
                data-testid="traffic-jam-alert"
                className="text-[10px] font-bold text-amber-300 truncate max-w-[188px] mt-0.5"
              >
                ⚠ {hud.trafficSummary.jammedCorridorLabel}
              </div>
            )}

            {/* Fuel & Chassis */}
            <div className="mt-2 space-y-1.5">
              <div>
                <div className="flex justify-between text-[10px] font-bold uppercase text-stone-400">
                  <span>Fuel</span>
                  <span className="tabular-nums text-stone-200">{hud.fuel}%</span>
                </div>
                <div className="relative h-1.5 rounded-full bg-stone-800 overflow-hidden mt-0.5">
                  <div
                    className="absolute inset-y-0 left-0 bg-amber-300/40"
                    style={{ width: `${Math.max(hud.fuel, ghostFuelRef.current)}%` }}
                  />
                  <div
                    className={`relative h-full ${
                      hud.fuel < 20 ? 'bg-red-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${hud.fuel}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase text-stone-400">Hull</span>
                <div
                  className="flex gap-1 flex-1"
                  aria-label={`Health ${hud.health} of ${hud.maxHealth}`}
                >
                  {Array.from({ length: hud.maxHealth }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 flex-1 rounded-sm ${
                        idx < hud.health ? 'bg-emerald-400' : 'bg-stone-700'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
          </div>
        )}

        {/* Top-Center: Speedometer + Gear + Blinkers + Coins + Toast */}
        <div className="flex flex-col items-center gap-1.5">
          <div
            className="rounded-2xl border border-stone-700/80 px-4 py-1.5 shadow-xl flex items-center gap-4"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            <span
              className={`text-lg font-black ${
                isLeftBlink ? 'text-amber-400' : 'text-stone-600'
              }`}
              aria-hidden="true"
            >
              ◀
            </span>
            <div className="text-center">
              <div
                className="text-3xl sm:text-4xl font-black leading-none text-stone-50 tabular-nums"
                data-testid="speedometer"
              >
                {hud.speedKmh}
              </div>
              <div className="text-[10px] font-extrabold tracking-widest text-stone-400 uppercase tabular-nums">
                KM/H · {gearLabel}
              </div>
            </div>
            <span
              className={`text-lg font-black ${
                isRightBlink ? 'text-amber-400' : 'text-stone-600'
              }`}
              aria-hidden="true"
            >
              ▶
            </span>
            <div className="h-7 w-[1px] bg-stone-700" />
            <div className="text-right tabular-nums">
              <div className="text-base font-black text-yellow-400">₹ {hud.totalCoins}</div>
              <div className="text-[10px] font-bold text-emerald-400">+{hud.runCoins} RUN</div>
            </div>
          </div>

          {hud.feedbackText && (
            <div
              className={`px-3 py-1 rounded-lg text-xs font-extrabold tracking-wide shadow-md ${
                hud.feedbackTone === 'good'
                  ? 'bg-emerald-900/95 text-emerald-200 border border-emerald-500/60'
                  : hud.feedbackTone === 'bad'
                    ? 'bg-red-950/95 text-red-200 border border-red-500/70'
                    : hud.feedbackTone === 'warn'
                      ? 'bg-amber-950/95 text-amber-200 border border-amber-500/70'
                      : 'bg-stone-900/90 text-stone-100 border border-stone-600'
              }`}
            >
              {hud.feedbackText}
            </div>
          )}

          {hud.activeErrandLabel && (
            <div
              data-testid="active-errand-banner"
              className="px-3 py-1 rounded-lg text-[11px] font-bold border border-cyan-500/60 bg-stone-950/90 text-cyan-200 max-w-[340px] truncate"
            >
              ★ Errand ({hud.errandsCompleted} done): {hud.activeErrandLabel}
            </div>
          )}

          {mission.isParkingMission && (
            <div
              className={`px-3 py-1 rounded-lg text-xs font-extrabold border ${
                hud.parkingInZone
                  ? 'bg-emerald-900/95 text-yellow-300 border-yellow-400'
                  : 'bg-stone-900/85 text-stone-200 border-stone-600'
              }`}
            >
              {hud.parkingInZone
                ? `Hold steady inside bay (${hud.parkingPct}%)`
                : 'Parallel park in the Indiranagar yellow P bay'}
            </div>
          )}
        </div>

        {/* Top-Right: Compact Utility Icon Buttons */}
        <div className="pointer-events-auto flex flex-wrap xl:flex-nowrap items-center justify-end gap-1 shrink min-w-0">
          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-city-map-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCityMap();
            }}
            aria-label="Open Complete Bengaluru City Map [G]"
            title="Full City Map [G]"
            className="rounded-xl border border-stone-600 px-2 py-1.5 text-[11px] font-extrabold text-yellow-300 hover:border-yellow-400 cursor-pointer flex items-center gap-1 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            <span className="uppercase">Map [G]</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-atlas-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenAtlas();
            }}
            aria-label="Open Bengaluru Atlas"
            title="Open Bengaluru Atlas"
            className="rounded-xl border border-stone-600 px-2 py-1.5 text-[11px] font-extrabold text-cyan-300 hover:border-yellow-400 cursor-pointer flex items-center gap-1 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10z" />
              <circle cx="12" cy="11" r="2.2" />
            </svg>
            <span className="hidden sm:inline uppercase">Atlas</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setHudCollapsed((v) => !v);
            }}
            aria-label={hudCollapsed ? 'Show Full HUD' : 'Minimize HUD'}
            title={hudCollapsed ? 'Show Full HUD' : 'Minimize HUD'}
            className="rounded-xl border border-stone-600 px-2 py-1.5 text-[11px] font-extrabold text-stone-200 hover:border-yellow-400 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            {hudCollapsed ? 'Show' : 'HUD'}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-sensitivity-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleSensitivity();
            }}
            aria-label={`Steering Sensitivity: ${STEERING_PROFILES[steeringSensitivity].label}`}
            title="Cycle Steering Sensitivity"
            className="rounded-xl border border-stone-600 px-2 py-1.5 text-[11px] font-extrabold text-amber-300 hover:border-yellow-400 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            {steeringSensitivity === 'chill'
              ? 'Chill'
              : steeringSensitivity === 'sport'
                ? 'Sport'
                : 'Pro'}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="photo-mode-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onPhotoMode();
            }}
            aria-label="Enter Photo Mode"
            title="Photo Mode [O]"
            className="rounded-xl border border-stone-600 px-2 py-1.5 text-[11px] font-extrabold text-stone-100 hover:border-yellow-400 cursor-pointer flex items-center gap-1 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <circle cx="12" cy="12" r="3.5" />
            </svg>
            <span className="hidden sm:inline uppercase">Photo</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCamera();
            }}
            aria-label={`Switch Camera (Currently ${cameraMode})`}
            title="Toggle Camera [C]"
            className="rounded-xl border border-stone-600 px-2 py-1.5 text-[11px] font-extrabold text-stone-100 hover:border-yellow-400 cursor-pointer flex items-center gap-1 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <span className="hidden 2xl:inline uppercase">
              {cameraMode === 'chase' ? 'Chase' : 'Cockpit'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-tod-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleTimeOfDay();
            }}
            aria-label={`Time of Day: ${TIME_OF_DAY_LABELS[timeOfDay]}`}
            title={`Time of Day (${TIME_OF_DAY_LABELS[timeOfDay]})`}
            className="rounded-xl border border-stone-600 px-2 py-1.5 text-[11px] font-extrabold text-amber-200 hover:border-yellow-400 cursor-pointer flex items-center gap-1 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            <span>{TIME_OF_DAY_ICONS[timeOfDay]}</span>
            <span className="hidden lg:inline uppercase">{TIME_OF_DAY_LABELS[timeOfDay]}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleWeather();
            }}
            aria-label={weather === 'sunny' ? 'Enable Evening Rain' : 'Switch to Sunny'}
            title="Toggle Evening Rain [T]"
            className="rounded-xl border border-stone-600 p-1.5 text-stone-100 hover:border-yellow-400 cursor-pointer"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            {weather === 'sunny' ? '☀' : '🌧'}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
            title="Mute [M]"
            className="rounded-xl border border-stone-600 p-1.5 text-stone-100 hover:border-yellow-400 cursor-pointer"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              {muted ? (
                <>
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </>
              ) : (
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause Game"
            title="Pause [Esc]"
            className="rounded-xl border border-stone-600 p-1.5 text-stone-100 hover:border-yellow-400 cursor-pointer"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.88)' }}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* BOTTOM BAR */}
      {!hudCollapsed && (
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Steering Wheel + Indicators + Horn */}
        <div className="pointer-events-auto flex items-end gap-3">
          <div
            ref={wheelRef}
            role="slider"
            aria-label="Steering Wheel"
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round(hud.steerAngleNorm * 100)}
            tabIndex={-1}
            onPointerDown={(e) => {
              draggingWheel.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              handleWheelPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!draggingWheel.current) return;
              handleWheelPointer(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              draggingWheel.current = false;
              onSteerChange(null);
            }}
            onPointerCancel={() => {
              draggingWheel.current = false;
              onSteerChange(null);
            }}
            className="w-28 h-28 sm:w-32 sm:h-32 cursor-grab active:cursor-grabbing touch-none select-none"
          >
            <svg
              viewBox="0 0 120 120"
              className="w-full h-full drop-shadow-xl"
              style={{
                transform: `rotate(${wheelDeg}deg)`,
                transition: draggingWheel.current ? 'none' : 'transform 60ms linear',
              }}
            >
              <circle cx="60" cy="60" r="50" fill="none" stroke="#18181b" strokeWidth="14" />
              <circle cx="60" cy="60" r="50" fill="none" stroke="#3f3f46" strokeWidth="9" />
              <rect x="56" y="4" width="8" height="12" rx="2" fill="#facc15" />
              <rect x="14" y="55" width="92" height="10" rx="4" fill="#27272a" />
              <rect x="54" y="60" width="12" height="46" rx="4" fill="#27272a" />
              <circle cx="60" cy="60" r="18" fill="#18181b" stroke="#facc15" strokeWidth="2.5" />
              <text x="60" y="64" textAnchor="middle" fontSize="9" fontWeight="900" fill="#facc15">
                BLR
              </text>
            </svg>
          </div>

          <div className="flex flex-col gap-2 pb-1">
            <div className="flex gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleIndicator('left');
                }}
                aria-label="Left Turn Indicator"
                className={`w-11 h-10 rounded-xl border font-black text-sm cursor-pointer transition-colors ${
                  hud.indicator === 'left'
                    ? 'bg-amber-500 border-amber-300 text-stone-950'
                    : 'bg-stone-900/85 border-stone-600 text-stone-200 hover:border-amber-400'
                }`}
              >
                ◀ Q
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleIndicator('right');
                }}
                aria-label="Right Turn Indicator"
                className={`w-11 h-10 rounded-xl border font-black text-sm cursor-pointer transition-colors ${
                  hud.indicator === 'right'
                    ? 'bg-amber-500 border-amber-300 text-stone-950'
                    : 'bg-stone-900/85 border-stone-600 text-stone-200 hover:border-amber-400'
                }`}
              >
                E ▶
              </button>
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onHorn();
              }}
              aria-label="Honk Horn [H]"
              className="h-9 px-3 rounded-xl border border-yellow-500/80 bg-yellow-400/90 hover:bg-yellow-300 active:scale-95 text-stone-950 font-black text-xs uppercase tracking-wider shadow-lg cursor-pointer"
            >
              🔊 HORN [H]
            </button>
            <div className="flex gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                data-testid="toggle-onfoot-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleOnFoot();
                }}
                aria-label={hud.playerMode === 'on-foot' ? 'Enter Vehicle [F]' : 'Exit Vehicle [F]'}
                className={`h-8 px-2.5 rounded-xl border font-black text-[11px] uppercase tracking-wide cursor-pointer ${
                  hud.playerMode === 'on-foot'
                    ? 'bg-cyan-500 border-cyan-300 text-stone-950'
                    : 'bg-stone-900/90 border-stone-600 text-stone-100 hover:border-yellow-400'
                }`}
              >
                {hud.playerMode === 'on-foot' ? 'ENTER [F]' : 'EXIT [F]'}
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="toggle-autodrive-btn"
                aria-pressed={hud.autoDrive}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleAutoDrive();
                }}
                aria-label={hud.autoDrive ? 'Disable Auto-Drive [U]' : 'Enable Auto-Drive [U]'}
                className={`h-8 px-2.5 rounded-xl border font-black text-[11px] uppercase tracking-wide cursor-pointer ${
                  hud.autoDrive
                    ? 'bg-emerald-500 border-emerald-200 text-stone-950'
                    : 'bg-stone-900/90 border-stone-600 text-stone-100 hover:border-emerald-400'
                }`}
              >
                {hud.autoDrive ? 'AUTO ON [U]' : 'AUTO [U]'}
              </button>
              {hud.canInteractPlace && onInteractPlace && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="interact-place-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onInteractPlace();
                  }}
                  aria-label="Explore Nearby Place [V]"
                  className="h-8 px-2.5 rounded-xl border border-amber-300 bg-amber-400 hover:bg-amber-300 text-stone-950 font-black text-[11px] uppercase tracking-wide cursor-pointer"
                >
                  EXPLORE [V]
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Bottom-Center: Interact Prompt + Bengaluru FM Car Stereo Head-Unit */}
        <div className="flex flex-col items-center gap-1.5 mb-1">
          {hud.interactPrompt && (
            <div
              data-testid="interact-prompt"
              className="px-3 py-1 rounded-lg border border-yellow-400/70 bg-stone-950/90 text-[11px] font-extrabold text-yellow-300"
            >
              {hud.interactPrompt}
            </div>
          )}
          <div
            data-testid="fm-radio-widget"
            className="pointer-events-auto hidden md:flex items-center gap-2.5 rounded-2xl border border-stone-700/85 px-3 py-2 shadow-xl"
            style={{ backgroundColor: 'rgba(14, 18, 24, 0.90)' }}
          >
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleRadioPower();
              }}
              aria-label={radioStation === 'off' ? 'Turn FM Radio On' : 'Turn FM Radio Off'}
              title="Toggle Radio Power"
              className={`w-7 h-7 rounded-lg border text-[11px] font-black cursor-pointer ${
                radioStation === 'off'
                  ? 'border-stone-700 bg-stone-900 text-stone-500'
                  : 'border-emerald-400/70 bg-emerald-950 text-emerald-300'
              }`}
            >
              FM
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="radio-prev-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleRadio(-1);
              }}
              aria-label="Previous Bengaluru FM Station"
              className="w-6 h-7 rounded-lg border border-stone-700 bg-stone-900 hover:border-yellow-400 text-stone-200 text-xs font-black cursor-pointer"
            >
              ‹
            </button>
            <div className="min-w-[148px] text-left">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-black tracking-wide tabular-nums"
                  style={{ color: activeStation ? activeStation.accentColor : '#78716c' }}
                >
                  {activeStation ? `${activeStation.freq} · ${activeStation.name}` : 'RADIO OFF'}
                </span>
                <span className="text-[9px] font-bold text-stone-500">[B]</span>
              </div>
              <div className="text-[10px] text-stone-400 truncate max-w-[165px]">
                {activeStation ? activeStation.tagline : 'Press B or FM to tune Bengaluru FMs'}
              </div>
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-testid="radio-next-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleRadio(1);
              }}
              aria-label="Next Bengaluru FM Station"
              className="w-6 h-7 rounded-lg border border-stone-700 bg-stone-900 hover:border-yellow-400 text-stone-200 text-xs font-black cursor-pointer"
            >
              ›
            </button>
          </div>
        </div>

        {/* Bottom-Right: D/R Shifter + Handbrake + Brake + Gas */}
        <div className="pointer-events-auto flex items-end gap-2 pb-1">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleGear();
            }}
            aria-label={`Gear Shifter (Current ${input.gear === 'D' ? 'Drive' : 'Reverse'})`}
            className="w-11 h-24 rounded-xl border-2 border-stone-600 flex flex-col items-center justify-between p-1.5 shadow-xl cursor-pointer"
            style={{ backgroundColor: 'rgba(18, 22, 28, 0.92)' }}
          >
            <span
              className={`w-full py-1.5 rounded-lg text-xs font-black text-center ${
                input.gear === 'D' ? 'bg-emerald-500 text-stone-950' : 'text-stone-400'
              }`}
            >
              D
            </span>
            <span className="text-[9px] font-bold text-stone-400">[R]</span>
            <span
              className={`w-full py-1.5 rounded-lg text-xs font-black text-center ${
                input.gear === 'R' ? 'bg-red-500 text-white' : 'text-stone-400'
              }`}
            >
              R
            </span>
          </button>

          {/* Handbrake / Drift Button */}
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handbrakeHeld.current = true;
              onPedalsChange(gasHeld.current, brakeHeld.current, true);
            }}
            onPointerUp={() => {
              handbrakeHeld.current = false;
              onPedalsChange(gasHeld.current, brakeHeld.current, false);
            }}
            onPointerCancel={() => {
              handbrakeHeld.current = false;
              onPedalsChange(gasHeld.current, brakeHeld.current, false);
            }}
            aria-label="Handbrake [Space]"
            className={`w-14 h-16 rounded-xl border-2 font-black text-[10px] uppercase tracking-wider flex flex-col items-center justify-center shadow-xl cursor-pointer transition-transform ${
              input.handbrake
                ? 'bg-amber-500 border-amber-200 text-stone-950 scale-95'
                : 'bg-stone-800/95 border-stone-500 text-stone-200'
            }`}
          >
            <span>PARK</span>
            <span className="text-[9px] text-stone-400">[SPC]</span>
          </button>

          {/* Brake Pedal */}
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              brakeHeld.current = true;
              onPedalsChange(gasHeld.current, true, handbrakeHeld.current);
            }}
            onPointerUp={() => {
              brakeHeld.current = false;
              onPedalsChange(gasHeld.current, false, handbrakeHeld.current);
            }}
            onPointerCancel={() => {
              brakeHeld.current = false;
              onPedalsChange(gasHeld.current, false, handbrakeHeld.current);
            }}
            aria-label="Brake Pedal"
            className={`w-15 h-20 rounded-xl border-2 font-black text-xs uppercase tracking-wider flex flex-col items-center justify-end pb-2 shadow-xl cursor-pointer transition-transform ${
              input.brake
                ? 'bg-red-600 border-red-300 text-white scale-95'
                : 'bg-stone-800/95 border-stone-500 text-stone-200'
            }`}
          >
            <div className="w-9 h-1 bg-stone-500/60 rounded mb-1.5" />
            <div className="w-9 h-1 bg-stone-500/60 rounded mb-2" />
            <span>BRAKE</span>
          </button>

          {/* Gas Pedal */}
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              gasHeld.current = true;
              onPedalsChange(true, brakeHeld.current, handbrakeHeld.current);
            }}
            onPointerUp={() => {
              gasHeld.current = false;
              onPedalsChange(false, brakeHeld.current, handbrakeHeld.current);
            }}
            onPointerCancel={() => {
              gasHeld.current = false;
              onPedalsChange(false, brakeHeld.current, handbrakeHeld.current);
            }}
            aria-label="Gas Pedal"
            className={`w-16 h-28 rounded-xl border-2 font-black text-xs uppercase tracking-wider flex flex-col items-center justify-end pb-2 shadow-xl cursor-pointer transition-transform ${
              input.gas
                ? 'bg-emerald-500 border-emerald-200 text-stone-950 scale-95'
                : 'bg-stone-800/95 border-stone-500 text-stone-200'
            }`}
          >
            <div className="w-9 h-1 bg-stone-500/60 rounded mb-2" />
            <div className="w-9 h-1 bg-stone-500/60 rounded mb-2" />
            <div className="w-9 h-1 bg-stone-500/60 rounded mb-2.5" />
            <span>GAS</span>
          </button>
        </div>
      </div>
      )}
    </div>
  );
};
