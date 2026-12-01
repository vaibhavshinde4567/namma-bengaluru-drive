import React from 'react';
import {
  BENGALURU_FM_STATIONS,
  MISSION_ORDER,
  MISSIONS,
  STEERING_PROFILES,
  VEHICLES,
} from '../game/rules';
import { QUALITY_TIER_LABELS, QUALITY_TIER_ORDER } from '../game/quality';
import { TIME_OF_DAY_LABELS, TIME_OF_DAY_ORDER } from '../game/atmosphere';
import type {
  GameState,
  MissionId,
  QualityTier,
  RadioStationId,
  RunStats,
  SteeringSensitivity,
  TimeOfDayId,
  TrafficMode,
} from '../game/types';

interface StatusModalsProps {
  gameState: GameState;
  missionId: MissionId;
  runStats: RunStats | null;
  steeringSensitivity: SteeringSensitivity;
  trafficMode: TrafficMode;
  radioStation: RadioStationId;
  performanceMode: boolean;
  qualityTier: QualityTier;
  timeOfDay: TimeOfDayId;
  onSelectSensitivity: (s: SteeringSensitivity) => void;
  onSelectTrafficMode: (m: TrafficMode) => void;
  onSelectRadioStation: (r: RadioStationId) => void;
  onTogglePerformanceMode: () => void;
  onSelectQualityTier: (tier: QualityTier) => void;
  onSelectTimeOfDay: (tod: TimeOfDayId) => void;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
  onNextMission: (nextId: MissionId) => void;
}

export const StatusModals: React.FC<StatusModalsProps> = ({
  gameState,
  missionId,
  runStats,
  steeringSensitivity,
  trafficMode,
  radioStation,
  performanceMode,
  qualityTier,
  timeOfDay,
  onSelectSensitivity,
  onSelectTrafficMode,
  onSelectRadioStation,
  onTogglePerformanceMode,
  onSelectQualityTier,
  onSelectTimeOfDay,
  onResume,
  onRestart,
  onBackToTitle,
  onNextMission,
}) => {
  if (gameState === 'paused') {
    const mission = MISSIONS[missionId];
    return (
      <div
        className="fixed inset-0 z-20 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(8, 12, 18, 0.72)' }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Game Paused"
          className="w-full max-w-md rounded-2xl border-2 border-yellow-400/80 p-5 shadow-2xl text-center"
          style={{ backgroundColor: 'rgba(16, 22, 28, 0.96)' }}
        >
          <div className="text-xs font-extrabold uppercase tracking-widest text-yellow-400">
            {mission.name}
          </div>
          <h2 className="text-2xl font-black text-stone-100 mt-1">PAUSED</h2>

          <div className="mt-4 space-y-3 text-left">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                Steering Feel
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['chill', 'realistic', 'sport'] as const).map((sKey) => (
                  <button
                    key={sKey}
                    type="button"
                    onClick={() => onSelectSensitivity(sKey)}
                    className={`py-1.5 px-2 rounded-lg border text-xs font-bold cursor-pointer ${
                      steeringSensitivity === sKey
                        ? 'border-yellow-400 bg-emerald-950 text-yellow-300'
                        : 'border-stone-700 bg-stone-900 text-stone-300'
                    }`}
                  >
                    {STEERING_PROFILES[sKey].label.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                Dynamic Traffic Density
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'auto', label: 'Dynamic Peak' },
                    { id: 'off-peak', label: 'Off-Peak' },
                    { id: 'moderate', label: 'Moderate' },
                    { id: 'peak-jam', label: 'Peak Gridlock' },
                  ] as const
                ).map((tm) => (
                  <button
                    key={tm.id}
                    type="button"
                    onClick={() => onSelectTrafficMode(tm.id)}
                    className={`py-1.5 px-2 rounded-lg border text-xs font-bold cursor-pointer ${
                      trafficMode === tm.id
                        ? 'border-yellow-400 bg-emerald-950 text-yellow-300'
                        : 'border-stone-700 bg-stone-900 text-stone-300'
                    }`}
                  >
                    {tm.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                Bengaluru FM Radio
              </div>
              <select
                aria-label="Select Bengaluru FM Station"
                value={radioStation}
                onChange={(e) => onSelectRadioStation(e.target.value as RadioStationId)}
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-2 text-xs font-bold text-stone-100"
              >
                <option value="off">Radio OFF</option>
                {BENGALURU_FM_STATIONS.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.freq} · {st.name} ({st.genre})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                Time of Day &amp; Sky
              </div>
              <div className="grid grid-cols-5 gap-1">
                {TIME_OF_DAY_ORDER.map((todId) => (
                  <button
                    key={todId}
                    type="button"
                    data-testid={`pause-tod-${todId}`}
                    aria-pressed={timeOfDay === todId}
                    onClick={() => onSelectTimeOfDay(todId)}
                    className={`py-1.5 px-1 rounded-lg border text-[10px] font-extrabold cursor-pointer leading-tight ${
                      timeOfDay === todId
                        ? 'border-yellow-400 bg-emerald-950 text-yellow-300'
                        : 'border-stone-700 bg-stone-900 text-stone-300 hover:border-stone-500'
                    }`}
                  >
                    {TIME_OF_DAY_LABELS[todId]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                Graphics Quality Tier &amp; Frame Rate
              </div>
              <div className="grid grid-cols-5 gap-1 mb-1.5">
                {QUALITY_TIER_ORDER.map((tId) => (
                  <button
                    key={tId}
                    type="button"
                    data-testid={`quality-tier-${tId}`}
                    aria-pressed={qualityTier === tId}
                    onClick={() => onSelectQualityTier(tId)}
                    className={`py-1.5 px-1 rounded-lg border text-[11px] font-extrabold cursor-pointer ${
                      qualityTier === tId
                        ? 'border-yellow-400 bg-emerald-950 text-yellow-300'
                        : 'border-stone-700 bg-stone-900 text-stone-300 hover:border-stone-500'
                    }`}
                  >
                    {QUALITY_TIER_LABELS[tId]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                data-testid="performance-mode-toggle"
                aria-pressed={performanceMode}
                onClick={onTogglePerformanceMode}
                className={`w-full flex items-center justify-between gap-2 py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                  performanceMode
                    ? 'border-emerald-400 bg-emerald-950/85 text-emerald-200'
                    : 'border-stone-700 bg-stone-900 text-stone-200 hover:border-stone-500'
                }`}
              >
                <span>Performance Mode</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                    performanceMode
                      ? 'bg-emerald-400 text-stone-950'
                      : 'bg-stone-800 text-stone-300'
                  }`}
                >
                  {performanceMode ? 'ON · Smooth' : 'OFF · Full'}
                </span>
              </button>
              <div className="text-[10px] text-stone-400 mt-1">
                Auto scales resolution dynamically to hold target FPS; press [F3] for telemetry.
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-stone-950 font-black uppercase tracking-wider text-sm cursor-pointer"
            >
              Resume Driving
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-100 font-bold text-sm border border-stone-600 cursor-pointer"
            >
              Restart Mission
            </button>
            <button
              type="button"
              onClick={onBackToTitle}
              className="w-full py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-stone-300 font-bold text-sm border border-stone-700 cursor-pointer"
            >
              Garage &amp; Missions
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (gameState === 'gameover' && runStats) {
    const mission = MISSIONS[runStats.missionId];
    const vehicle = VEHICLES[runStats.vehicleId];
    const currentIdx = MISSION_ORDER.indexOf(runStats.missionId);
    const nextMissionId =
      currentIdx >= 0 && currentIdx < MISSION_ORDER.length - 1
        ? MISSION_ORDER[currentIdx + 1]
        : null;

    return (
      <div
        className="fixed inset-0 z-20 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(8, 12, 18, 0.78)' }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={runStats.victory ? 'Mission Complete' : 'Mission Failed'}
          className={`w-full max-w-md rounded-2xl border-2 p-6 shadow-2xl ${
            runStats.victory ? 'border-emerald-400' : 'border-red-500/80'
          }`}
          style={{ backgroundColor: 'rgba(16, 22, 28, 0.96)' }}
        >
          <div className="text-center">
            <div
              className={`text-xs font-extrabold uppercase tracking-widest ${
                runStats.victory ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {mission.name} · {vehicle.name}
            </div>
            <h2 className="text-3xl font-black text-stone-50 mt-1">
              {runStats.victory ? 'TRIP COMPLETE!' : 'TRIP FAILED'}
            </h2>
            {!runStats.victory && runStats.failReason && (
              <p className="text-sm font-semibold text-red-300 mt-1">
                {runStats.failReason}
              </p>
            )}
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-stone-900/90 border border-stone-700 p-2.5 text-center">
              <div className="text-[10px] font-bold uppercase text-stone-400">Earned</div>
              <div className="text-xl font-black text-yellow-400 tabular-nums">
                +₹{runStats.totalCoinsEarned}
              </div>
            </div>
            <div className="rounded-xl bg-stone-900/90 border border-stone-700 p-2.5 text-center">
              <div className="text-[10px] font-bold uppercase text-stone-400">Score</div>
              <div className="text-xl font-black text-stone-100 tabular-nums">
                {runStats.score}
              </div>
            </div>
            <div className="rounded-xl bg-stone-900/90 border border-stone-700 p-2.5 text-center">
              <div className="text-[10px] font-bold uppercase text-stone-400">Top Speed</div>
              <div className="text-xl font-black text-emerald-400 tabular-nums">
                {runStats.topSpeedKmh}
              </div>
            </div>
          </div>

          <div className="mt-3 rounded-xl bg-stone-900/70 border border-stone-800 px-3.5 py-2.5 text-xs space-y-1 text-stone-300 tabular-nums">
            <div className="flex justify-between">
              <span>Distance Covered</span>
              <span className="font-bold text-stone-100">
                {Math.round(runStats.distanceTraveled)}m / {runStats.targetDistance}m
              </span>
            </div>
            <div className="flex justify-between">
              <span>Clean Indicator Lane Changes</span>
              <span className="font-bold text-emerald-400">{runStats.indicatorBonuses}</span>
            </div>
            <div className="flex justify-between">
              <span>Collisions</span>
              <span className={`font-bold ${runStats.collisions === 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {runStats.collisions}
              </span>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2">
            {runStats.victory && nextMissionId && (
              <button
                type="button"
                data-start="true"
                onClick={() => onNextMission(nextMissionId)}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-black uppercase tracking-wider text-sm cursor-pointer"
              >
                Next: {MISSIONS[nextMissionId].name}
              </button>
            )}
            <button
              type="button"
              data-start={!(runStats.victory && nextMissionId) ? 'true' : undefined}
              onClick={onRestart}
              className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-stone-950 font-black uppercase tracking-wider text-sm cursor-pointer"
            >
              {runStats.victory ? 'Drive Again' : 'Try Again'}
            </button>
            <button
              type="button"
              onClick={onBackToTitle}
              className="w-full py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold text-sm border border-stone-600 cursor-pointer"
            >
              Garage &amp; Missions
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
