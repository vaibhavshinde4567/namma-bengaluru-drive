import React, { useState } from 'react';
import {
  BENGALURU_FM_STATIONS,
  MISSION_ORDER,
  MISSIONS,
  STEERING_PROFILES,
  VEHICLE_ORDER,
  VEHICLES,
  canPurchaseVehicle,
} from '../game/rules';
import { QUALITY_TIER_LABELS, QUALITY_TIER_ORDER } from '../game/quality';
import {
  TIME_OF_DAY_ICONS,
  TIME_OF_DAY_LABELS,
  TIME_OF_DAY_ORDER,
} from '../game/atmosphere';
import type {
  GarageSaveData,
  MissionId,
  QualityTier,
  RadioStationId,
  SteeringSensitivity,
  TimeOfDayId,
  TrafficMode,
  VehicleId,
  WeatherMode,
} from '../game/types';

interface TitleOverlayProps {
  save: GarageSaveData;
  weather: WeatherMode;
  muted: boolean;
  onSelectMission: (id: MissionId) => void;
  onSelectOrUnlockVehicle: (id: VehicleId) => void;
  onSelectSensitivity: (s: SteeringSensitivity) => void;
  onSelectTrafficMode: (m: TrafficMode) => void;
  onSelectRadioStation: (r: RadioStationId) => void;
  onTogglePerformanceMode: () => void;
  onSelectQualityTier: (tier: QualityTier) => void;
  onSelectTimeOfDay: (tod: TimeOfDayId) => void;
  onCycleTimeOfDay: () => void;
  onToggleWeather: () => void;
  onToggleMute: () => void;
  onStart: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  save,
  weather,
  muted,
  onSelectMission,
  onSelectOrUnlockVehicle,
  onSelectSensitivity,
  onSelectTrafficMode,
  onSelectRadioStation,
  onTogglePerformanceMode,
  onSelectQualityTier,
  onSelectTimeOfDay,
  onCycleTimeOfDay,
  onToggleWeather,
  onToggleMute,
  onStart,
}) => {
  const [tab, setTab] = useState<'missions' | 'garage' | 'setup'>('missions');
  const activeMission = MISSIONS[save.selectedMission];
  const activeVehicle = VEHICLES[save.selectedVehicle];

  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-6">
      {/* Top Bar: Bespoke SVG Bengaluru Signboard Lockup + Coin / Utility Strip */}
      <div className="flex items-start justify-between gap-4">
        <div
          className="pointer-events-auto rounded-2xl border-2 border-yellow-400/90 px-4 py-3 shadow-2xl"
          style={{ backgroundColor: 'rgba(15, 46, 28, 0.92)' }}
        >
          <svg
            viewBox="0 0 380 76"
            className="w-64 sm:w-80 h-auto"
            role="img"
            aria-label="Namma Driving Bengaluru 3D"
          >
            <rect
              x="2"
              y="2"
              width="376"
              height="72"
              rx="10"
              fill="#14532d"
              stroke="#facc15"
              strokeWidth="3"
            />
            <g transform="translate(16, 16)">
              <path
                d="M6 32 L10 12 L34 12 L42 24 L42 36 L6 36 Z"
                fill="#16a34a"
                stroke="#facc15"
                strokeWidth="2.5"
              />
              <path d="M10 12 L34 12 L36 6 L14 6 Z" fill="#facc15" />
              <circle cx="13" cy="38" r="5.5" fill="#09090b" stroke="#e2e8f0" strokeWidth="2" />
              <circle cx="35" cy="38" r="5.5" fill="#09090b" stroke="#e2e8f0" strokeWidth="2" />
            </g>
            <text
              x="74"
              y="33"
              fill="#facc15"
              fontSize="24"
              fontWeight="900"
              letterSpacing="1"
            >
              NAMMA DRIVING
            </text>
            <text
              x="75"
              y="56"
              fill="#f8fafc"
              fontSize="14"
              fontWeight="700"
              letterSpacing="1.8"
            >
              ಬೆಂಗಳೂರು · OPEN WORLD 3D
            </text>
          </svg>
        </div>

        {/* Top-Right: Coin Purse + Weather & Audio Toggles */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
          <div
            className="flex items-center gap-2 rounded-xl border border-yellow-500/60 px-3.5 py-2 font-bold text-yellow-300 shadow-lg tabular-nums"
            style={{ backgroundColor: 'rgba(18, 22, 28, 0.9)' }}
            aria-label={`Coins ${save.coins}`}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
              <circle cx="12" cy="12" r="10" fill="#eab308" stroke="#713f12" strokeWidth="2" />
              <text x="12" y="16" textAnchor="middle" fontSize="12" fontWeight="900" fill="#422006">
                ₹
              </text>
            </svg>
            <span className="text-lg">{save.coins}</span>
          </div>

          <button
            type="button"
            data-testid="title-tod-cycle"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleTimeOfDay();
            }}
            aria-label={`Time of Day: ${TIME_OF_DAY_LABELS[save.timeOfDay]}`}
            className="rounded-xl border border-stone-600 px-3 py-2 text-xs font-bold uppercase tracking-wide text-amber-200 hover:border-yellow-400 transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(18, 22, 28, 0.9)' }}
          >
            {TIME_OF_DAY_ICONS[save.timeOfDay]} {TIME_OF_DAY_LABELS[save.timeOfDay]}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleWeather();
            }}
            aria-label={weather === 'sunny' ? 'Switch to Evening Rain' : 'Switch to Sunny'}
            className="rounded-xl border border-stone-600 px-3 py-2 text-xs font-bold uppercase tracking-wide text-stone-100 hover:border-yellow-400 transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(18, 22, 28, 0.9)' }}
          >
            {weather === 'sunny' ? '☀ Clear' : '🌧 Rain'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            className="rounded-xl border border-stone-600 p-2 text-stone-100 hover:border-yellow-400 transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(18, 22, 28, 0.9)' }}
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Left-Docked Compact Selector Panel */}
      <div className="my-auto flex flex-col gap-3 max-w-md w-full pointer-events-auto">
        <div
          className="rounded-2xl border border-stone-700/90 p-3.5 shadow-2xl"
          style={{ backgroundColor: 'rgba(15, 20, 26, 0.92)' }}
        >
          <div className="grid grid-cols-3 gap-1.5 mb-3">
            <button
              type="button"
              onClick={() => setTab('missions')}
              className={`py-2 px-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'missions'
                  ? 'bg-emerald-700 text-yellow-300 border border-yellow-400/70'
                  : 'bg-stone-800/80 text-stone-300 hover:bg-stone-700'
              }`}
            >
              Modes ({MISSION_ORDER.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('garage')}
              className={`py-2 px-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'garage'
                  ? 'bg-emerald-700 text-yellow-300 border border-yellow-400/70'
                  : 'bg-stone-800/80 text-stone-300 hover:bg-stone-700'
              }`}
            >
              Garage ({save.unlockedVehicles.length}/{VEHICLE_ORDER.length})
            </button>
            <button
              type="button"
              data-testid="title-setup-tab"
              onClick={() => setTab('setup')}
              className={`py-2 px-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'setup'
                  ? 'bg-emerald-700 text-yellow-300 border border-yellow-400/70'
                  : 'bg-stone-800/80 text-stone-300 hover:bg-stone-700'
              }`}
            >
              Tune &amp; FM
            </button>
          </div>

          {tab === 'missions' ? (
            <div className="space-y-2 max-h-[305px] overflow-y-auto pr-0.5">
              {MISSION_ORDER.map((mId) => {
                const m = MISSIONS[mId];
                const selected = save.selectedMission === mId;
                const best = save.bestScores[mId];
                return (
                  <button
                    key={mId}
                    type="button"
                    onClick={() => onSelectMission(mId)}
                    className={`w-full text-left rounded-xl p-2.5 border transition-colors cursor-pointer ${
                      selected
                        ? 'border-yellow-400 bg-emerald-950/80'
                        : 'border-stone-700/80 bg-stone-900/70 hover:border-stone-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-stone-100">{m.name}</span>
                      <span className="text-xs font-bold text-yellow-400 tabular-nums">
                        {m.isFreeRoam ? 'OPEN CITY' : `+${m.rewardCoins} ₹`}
                      </span>
                    </div>
                    <div className="text-[11px] text-emerald-300/90 font-medium">
                      {m.kannadaTitle} · {m.routeLabel}
                    </div>
                    <div className="text-xs text-stone-400 mt-0.5 flex items-center justify-between">
                      <span>{m.subtitle}</span>
                      {best !== undefined && (
                        <span className="text-[11px] text-stone-300 font-semibold ml-2 shrink-0 tabular-nums">
                          Best {best}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : tab === 'garage' ? (
            <div className="space-y-2 max-h-[305px] overflow-y-auto pr-0.5">
              {VEHICLE_ORDER.map((vId) => {
                const v = VEHICLES[vId];
                const unlocked = save.unlockedVehicles.includes(vId);
                const selected = save.selectedVehicle === vId;
                const affordable = canPurchaseVehicle(save, vId);
                return (
                  <button
                    key={vId}
                    type="button"
                    onClick={() => onSelectOrUnlockVehicle(vId)}
                    disabled={!unlocked && !affordable}
                    className={`w-full text-left rounded-xl p-2.5 border transition-colors ${
                      selected
                        ? 'border-yellow-400 bg-emerald-950/80 cursor-pointer'
                        : unlocked || affordable
                          ? 'border-stone-700/80 bg-stone-900/70 hover:border-stone-500 cursor-pointer'
                          : 'border-stone-800 bg-stone-900/40 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-sm border border-white/40 inline-block"
                          style={{ backgroundColor: v.primaryColor }}
                        />
                        <span className="font-bold text-sm text-stone-100">{v.name}</span>
                        <span className="text-[11px] text-stone-400">{v.kannadaTag}</span>
                      </div>
                      {selected ? (
                        <span className="text-xs font-extrabold text-emerald-400 uppercase">
                          Selected
                        </span>
                      ) : unlocked ? (
                        <span className="text-xs font-bold text-stone-300 uppercase">
                          Select
                        </span>
                      ) : (
                        <span
                          className={`text-xs font-extrabold tabular-nums ${
                            affordable ? 'text-yellow-400' : 'text-red-400'
                          }`}
                        >
                          Unlock {v.price} ₹
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-stone-400 mt-1 flex items-center justify-between">
                      <span>{v.handlingLabel}</span>
                      <span className="tabular-nums text-stone-300">
                        Top {v.maxSpeedKmh} km/h · HP {v.maxHealth}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3 max-h-[305px] overflow-y-auto pr-0.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1.5">
                  Steering Feel
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['chill', 'realistic', 'sport'] as const).map((sKey) => {
                    const prof = STEERING_PROFILES[sKey];
                    const active = save.steeringSensitivity === sKey;
                    return (
                      <button
                        key={sKey}
                        type="button"
                        onClick={() => onSelectSensitivity(sKey)}
                        className={`rounded-xl border p-2 text-left cursor-pointer ${
                          active
                            ? 'border-yellow-400 bg-emerald-950/80 text-yellow-300'
                            : 'border-stone-700 bg-stone-900/70 text-stone-300 hover:border-stone-500'
                        }`}
                      >
                        <div className="text-xs font-extrabold">{prof.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1.5">
                  Bengaluru Traffic Density
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'Dynamic Peak Wave' },
                      { id: 'off-peak', label: 'Early Morning Breeze' },
                      { id: 'moderate', label: 'Midday City Flow' },
                      { id: 'peak-jam', label: 'Peak-Hour Gridlock' },
                    ] as const
                  ).map((tm) => (
                    <button
                      key={tm.id}
                      type="button"
                      onClick={() => onSelectTrafficMode(tm.id)}
                      className={`rounded-xl border px-2.5 py-2 text-left text-xs font-bold cursor-pointer ${
                        save.trafficMode === tm.id
                          ? 'border-yellow-400 bg-emerald-950/80 text-yellow-300'
                          : 'border-stone-700 bg-stone-900/70 text-stone-300 hover:border-stone-500'
                      }`}
                    >
                      {tm.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1.5">
                  Bengaluru FM Radio Preset
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {BENGALURU_FM_STATIONS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onSelectRadioStation(st.id)}
                      className={`rounded-xl border px-2.5 py-1.5 text-left cursor-pointer ${
                        save.radioStation === st.id
                          ? 'border-yellow-400 bg-emerald-950/80'
                          : 'border-stone-700 bg-stone-900/70 hover:border-stone-500'
                      }`}
                    >
                      <div
                        className="text-xs font-black tabular-nums"
                        style={{ color: st.accentColor }}
                      >
                        {st.freq} · {st.name}
                      </div>
                      <div className="text-[10px] text-stone-400 truncate">{st.genre}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1.5">
                  Bengaluru Time of Day &amp; Sky
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {TIME_OF_DAY_ORDER.map((todId) => (
                    <button
                      key={todId}
                      type="button"
                      data-testid={`title-tod-${todId}`}
                      aria-pressed={save.timeOfDay === todId}
                      onClick={() => onSelectTimeOfDay(todId)}
                      className={`py-1.5 px-1 rounded-lg border text-[10px] font-extrabold cursor-pointer leading-tight ${
                        save.timeOfDay === todId
                          ? 'border-yellow-400 bg-emerald-950/80 text-yellow-300'
                          : 'border-stone-700 bg-stone-900/70 text-stone-300 hover:border-stone-500'
                      }`}
                    >
                      {TIME_OF_DAY_LABELS[todId]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1.5">
                  Graphics Quality Tier &amp; Frame Rate
                </div>
                <div className="grid grid-cols-5 gap-1 mb-1.5">
                  {QUALITY_TIER_ORDER.map((tId) => (
                    <button
                      key={tId}
                      type="button"
                      data-testid={`title-quality-${tId}`}
                      aria-pressed={save.qualityTier === tId}
                      onClick={() => onSelectQualityTier(tId)}
                      className={`py-1.5 px-1 rounded-lg border text-[11px] font-extrabold cursor-pointer ${
                        save.qualityTier === tId
                          ? 'border-yellow-400 bg-emerald-950/80 text-yellow-300'
                          : 'border-stone-700 bg-stone-900/70 text-stone-300 hover:border-stone-500'
                      }`}
                    >
                      {QUALITY_TIER_LABELS[tId]}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  data-testid="title-performance-toggle"
                  aria-pressed={save.performanceMode}
                  onClick={onTogglePerformanceMode}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                    save.performanceMode
                      ? 'border-emerald-400 bg-emerald-950/80 text-emerald-200'
                      : 'border-stone-700 bg-stone-900/70 text-stone-200 hover:border-stone-500'
                  }`}
                >
                  <span>Performance Mode (Zero-Lag)</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      save.performanceMode
                        ? 'bg-emerald-400 text-stone-950'
                        : 'bg-stone-800 text-stone-300'
                    }`}
                  >
                    {save.performanceMode ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            </div>
          )}

          <div className="mt-3 pt-3 border-t border-stone-700/70 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-stone-400 font-bold">
                Ready to Drive
              </div>
              <div className="text-sm font-bold text-stone-100 truncate">
                {activeVehicle.name} · {activeMission.name}
              </div>
            </div>
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStart();
              }}
              className="shrink-0 rounded-xl bg-yellow-400 hover:bg-yellow-300 active:scale-95 text-stone-950 font-black uppercase tracking-wider px-5 py-3 text-sm shadow-lg transition-transform cursor-pointer"
            >
              Drive Now
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Flat Control Hint Line */}
      <div className="flex justify-center">
        <div
          className="rounded-xl border border-stone-700/80 px-4 py-1.5 text-center text-xs font-semibold tracking-wide text-stone-100 shadow-lg"
          style={{ backgroundColor: 'rgba(12, 16, 22, 0.82)' }}
        >
          WASD / Arrows Drive · F Exit/Enter · U Auto-Drive · Space Handbrake · H Horn · B FM Radio · C Camera · Esc Pause
        </div>
      </div>
    </div>
  );
};
