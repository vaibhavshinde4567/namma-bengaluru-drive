import React from 'react';
import type { PerfMetricsSnapshot } from '../game/types';

interface PerfOverlayProps {
  metrics: PerfMetricsSnapshot;
  onClose: () => void;
}

export const PerfOverlay: React.FC<PerfOverlayProps> = ({ metrics, onClose }) => {
  return (
    <aside
      data-testid="dev-perf-overlay"
      aria-label="Developer Performance Overlay"
      className="fixed bottom-4 right-4 z-40 w-64 rounded-xl border border-emerald-400/70 p-3 text-[11px] font-mono text-stone-100 shadow-2xl"
      style={{ backgroundColor: 'rgba(10, 14, 20, 0.92)' }}
    >
      <div className="flex items-center justify-between border-b border-stone-700 pb-1.5 mb-2">
        <span className="font-bold text-emerald-300 uppercase tracking-wider">
          Perf Telemetry [F3]
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Performance Telemetry"
          className="text-stone-400 hover:text-stone-100 font-bold px-1 cursor-pointer"
        >
          ×
        </button>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 tabular-nums">
        <span className="text-stone-400">FPS / Frame</span>
        <span className="text-right font-bold text-yellow-300">
          {metrics.fps} · {metrics.frameMs} ms
        </span>

        <span className="text-stone-400">JS Loop</span>
        <span className="text-right font-bold text-stone-100">{metrics.jsMs} ms</span>

        <span className="text-stone-400">Draw Calls</span>
        <span
          className={`text-right font-bold ${
            metrics.drawCalls <= 1500 ? 'text-emerald-300' : 'text-red-400'
          }`}
        >
          {metrics.drawCalls} / 1500
        </span>

        <span className="text-stone-400">Triangles</span>
        <span className="text-right font-bold text-stone-100">
          {metrics.triangles.toLocaleString()}
        </span>

        <span className="text-stone-400">GPU Tex / Geo</span>
        <span className="text-right text-stone-200">
          {metrics.textures} / {metrics.geometries}
        </span>

        <span className="text-stone-400">Quality Tier</span>
        <span className="text-right font-bold text-cyan-300 uppercase">
          {metrics.qualityTier} → {metrics.effectiveTier} ({Math.round(metrics.renderScale * 100)}%)
        </span>

        <span className="text-stone-400">Traffic Vis</span>
        <span className="text-right text-stone-200">
          {metrics.visibleTraffic} / {metrics.totalTraffic}
        </span>

        <span className="text-stone-400">NPC Vis</span>
        <span className="text-right text-stone-200">
          {metrics.visibleNpcs} / {metrics.totalNpcs}
        </span>

        <span className="text-stone-400">Frustum Culled</span>
        <span className="text-right font-bold text-amber-300">{metrics.frustumCulledCount}</span>
      </div>
      {metrics.qualityTier === 'auto' && (
        <div className="mt-1.5 pt-1 border-t border-stone-800 text-[10px] text-stone-400 truncate">
          Scaler: {metrics.autoScalerReason}
        </div>
      )}
    </aside>
  );
};
