import React, { useEffect, useRef, useState } from 'react';
import {
  CITY_BUILDINGS,
  PRIMARY_AVENUES,
  SECONDARY_STREETS,
  STREET_LABELS,
  getDrivableRoadNodes,
  isSecondarySegmentAllowed,
} from '../game/cityLayout';
import { getZoneNameAt, isOnDrivableRoad } from '../game/rules';
import type { HudSnapshot } from '../game/types';

interface BengaluruMapModalProps {
  hud: HudSnapshot;
  onSetCustomDestination: (x: number, z: number, label: string) => void;
  onClearCustomDestination: () => void;
  onClose: () => void;
}

const WORLD_SPAN = 1140; // -570 .. +570
const MAP_SIZE = 760;

const LANDMARK_BADGES: Array<{ name: string; x: number; z: number; color: string }> = [
  { name: 'Vidhana Soudha', x: -278, z: -98, color: '#fde047' },
  { name: 'Cubbon Park', x: -115, z: -115, color: '#4ade80' },
  { name: 'Ulsoor Lake', x: 110, z: -110, color: '#38bdf8' },
  { name: 'Lalbagh Glass House', x: -330, z: 110, color: '#4ade80' },
  { name: 'Majestic Hub', x: -330, z: -125, color: '#fbbf24' },
  { name: 'UB City', x: -162, z: 58, color: '#bae6fd' },
  { name: 'WTC North', x: -385, z: -385, color: '#bae6fd' },
  { name: 'Silk Board Flyover', x: -95, z: 468, color: '#f97316' },
  { name: 'Hebbal Flyover', x: 90, z: -468, color: '#f97316' },
  { name: 'EcoSpace ORR', x: 492, z: 165, color: '#bae6fd' },
];

function snapToNearestDrivablePoint(wx: number, wz: number): { x: number; z: number } {
  if (isOnDrivableRoad(wx, wz)) {
    return { x: Math.round(wx), z: Math.round(wz) };
  }
  // Search outward in rings up to 120m
  for (let r = 6; r <= 120; r += 6) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const cx = wx + Math.cos(ang) * r;
      const cz = wz + Math.sin(ang) * r;
      if (isOnDrivableRoad(cx, cz)) {
        return { x: Math.round(cx), z: Math.round(cz) };
      }
    }
  }
  // Fallback to closest road node
  const nodes = getDrivableRoadNodes();
  let best = nodes[0];
  let bestD = Infinity;
  for (const nd of nodes) {
    const d = Math.hypot(nd.x - wx, nd.z - wz);
    if (d < bestD) {
      bestD = d;
      best = nd;
    }
  }
  return { x: best.x, z: best.z };
}

export const BengaluruMapModal: React.FC<BengaluruMapModalProps> = ({
  hud,
  onSetCustomDestination,
  onClearCustomDestination,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    z: number;
    zone: string;
    street: string | null;
  } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyG') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const toPx = (v: number) => ((v + WORLD_SPAN * 0.5) / WORLD_SPAN) * MAP_SIZE;
    const scale = MAP_SIZE / WORLD_SPAN;

    // 1. Base city ground
    ctx.fillStyle = '#0b111b';
    ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);

    // Subtle urban block grid background
    ctx.fillStyle = '#111927';
    const blocks = [-495, -385, -275, -165, -55, 55, 165, 275, 385, 495];
    for (const bx of blocks) {
      for (const bz of blocks) {
        ctx.fillRect(toPx(bx - 48), toPx(bz - 48), 96 * scale, 96 * scale);
      }
    }

    // 2. Parks, Palace Grounds & Ulsoor Lake
    ctx.fillStyle = 'rgba(21, 128, 61, 0.45)';
    ctx.fillRect(toPx(-204), toPx(-204), 186 * scale, 186 * scale); // Cubbon Park
    ctx.fillRect(toPx(-424), toPx(18), 186 * scale, 186 * scale); // Lalbagh
    ctx.fillStyle = 'rgba(22, 163, 74, 0.32)';
    ctx.fillRect(toPx(-316), toPx(-124), 80 * scale, 102 * scale); // Vidhana Soudha lawn

    // Ulsoor Lake + Island
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(toPx(38), toPx(-182), 144 * scale, 144 * scale);
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(toPx(110), toPx(-110), 17 * scale, 0, Math.PI * 2);
    ctx.fill();

    // 3. Secondary 12m Streets (clipped around parks/lake/palace/flyovers)
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(4, 12 * scale);
    ctx.lineCap = 'butt';
    for (const sc of SECONDARY_STREETS) {
      for (let along = -530; along <= 520; along += 20) {
        if (isSecondarySegmentAllowed('NS', sc, along + 10)) {
          ctx.beginPath();
          ctx.moveTo(toPx(sc), toPx(along));
          ctx.lineTo(toPx(sc), toPx(along + 20));
          ctx.stroke();
        }
        if (isSecondarySegmentAllowed('EW', sc, along + 10)) {
          ctx.beginPath();
          ctx.moveTo(toPx(along), toPx(sc));
          ctx.lineTo(toPx(along + 20), toPx(sc));
          ctx.stroke();
        }
      }
    }

    // 4. Primary 5x5 Arterials (21m wide)
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(7, 21 * scale);
    for (const ax of PRIMARY_AVENUES) {
      ctx.beginPath();
      ctx.moveTo(toPx(ax), toPx(-555));
      ctx.lineTo(toPx(ax), toPx(555));
      ctx.stroke();
    }
    for (const az of PRIMARY_AVENUES) {
      ctx.beginPath();
      ctx.moveTo(toPx(-555), toPx(az));
      ctx.lineTo(toPx(555), toPx(az));
      ctx.stroke();
    }

    // Faint yellow arterial centerlines
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.36)';
    ctx.lineWidth = 1;
    for (const ax of PRIMARY_AVENUES) {
      ctx.beginPath();
      ctx.moveTo(toPx(ax), toPx(-555));
      ctx.lineTo(toPx(ax), toPx(555));
      ctx.stroke();
    }
    for (const az of PRIMARY_AVENUES) {
      ctx.beginPath();
      ctx.moveTo(toPx(-555), toPx(az));
      ctx.lineTo(toPx(555), toPx(az));
      ctx.stroke();
    }

    // Roundabouts
    for (const rb of [
      { x: 0, z: 0 },
      { x: 440, z: -440 },
    ]) {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 16 * scale;
      ctx.beginPath();
      ctx.arc(toPx(rb.x), toPx(rb.z), 22 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.arc(toPx(rb.x), toPx(rb.z), 9.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. All ~300 Building Footprints (Small Kiosks -> Tall Skyscrapers)
    for (const b of CITY_BUILDINGS) {
      const bx = toPx(b.x - b.w * 0.5);
      const bz = toPx(b.z - b.d * 0.5);
      const bw = Math.max(3, b.w * scale);
      const bd = Math.max(3, b.d * scale);

      // Height-based 2.5D drop shadow
      const shadowOff = Math.min(5, b.h * 0.065);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(bx + shadowOff, bz + shadowOff, bw, bd);

      ctx.fillStyle =
        b.tier === 'skyscraper'
          ? '#bae6fd'
          : b.tier === 'high'
            ? '#38bdf8'
            : b.tier === 'mid'
              ? '#64748b'
              : b.tier === 'low'
                ? '#9ca3af'
                : '#d97706';
      ctx.fillRect(bx, bz, bw, bd);

      if (b.tier === 'skyscraper' || b.tier === 'high') {
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, bz, bw, bd);
      }
    }

    // Hero Vidhana Soudha footprint
    ctx.fillStyle = '#d6d3d1';
    ctx.fillRect(toPx(-294), toPx(-108), 32 * scale, 72 * scale);

    // 6. Namma Metro Purple Line (Underground west of -140, Elevated east of -140)
    ctx.save();
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(toPx(-520), toPx(-15.8));
    ctx.lineTo(toPx(-140), toPx(-15.8));
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(toPx(-140), toPx(-15.8));
    ctx.lineTo(toPx(535), toPx(-15.8));
    ctx.stroke();
    ctx.restore();

    // 7. Dynamic Traffic Congestion Heatlines
    for (const cor of hud.trafficSummary.corridors) {
      if (cor.congestion < 0.52) continue;
      ctx.strokeStyle =
        cor.congestion >= 0.75 ? 'rgba(239, 68, 68, 0.65)' : 'rgba(245, 158, 11, 0.58)';
      ctx.lineWidth = Math.max(4, 14 * scale);
      ctx.beginPath();
      if (cor.axis === 'NS') {
        ctx.moveTo(toPx(cor.coord), toPx(-540));
        ctx.lineTo(toPx(cor.coord), toPx(540));
      } else {
        ctx.moveTo(toPx(-540), toPx(cor.coord));
        ctx.lineTo(toPx(540), toPx(cor.coord));
      }
      ctx.stroke();
    }

    // 8. GPS Route Polyline
    if (hud.gpsPath.length >= 2) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(toPx(hud.gpsPath[0].x), toPx(hud.gpsPath[0].z));
      for (let i = 1; i < hud.gpsPath.length; i++) {
        ctx.lineTo(toPx(hud.gpsPath[i].x), toPx(hud.gpsPath[i].z));
      }
      ctx.stroke();
    }

    // 9. Live Signals & Traffic Vehicles
    for (const sig of hud.signalDots) {
      ctx.fillStyle = sig.nsGreen ? '#22c55e' : '#ef4444';
      ctx.beginPath();
      ctx.arc(toPx(sig.x), toPx(sig.z), 3, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const td of hud.trafficDots) {
      ctx.fillStyle =
        td.kind === 'bmtc-bus'
          ? '#38bdf8'
          : td.kind === 'ai-auto'
            ? '#4ade80'
            : td.kind === 'scooter'
              ? '#fb923c'
              : '#f8fafc';
      ctx.beginPath();
      ctx.arc(toPx(td.x), toPx(td.z), td.kind === 'bmtc-bus' ? 3.2 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 10. Street Name Labels & Landmark Callouts
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const sl of STREET_LABELS) {
      const px = toPx(sl.x);
      const pz = toPx(sl.z);
      ctx.font = sl.tier === 'primary' ? 'bold 10px sans-serif' : 'bold 9px sans-serif';
      const w = ctx.measureText(sl.name).width + 8;
      ctx.fillStyle = sl.tier === 'primary' ? 'rgba(15, 23, 42, 0.88)' : 'rgba(30, 58, 138, 0.86)';
      ctx.fillRect(px - w * 0.5, pz - 7, w, 14);
      ctx.fillStyle = sl.tier === 'primary' ? '#f8fafc' : '#bfdbfe';
      ctx.fillText(sl.name, px, pz);
    }

    for (const lm of LANDMARK_BADGES) {
      const px = toPx(lm.x);
      const pz = toPx(lm.z);
      ctx.fillStyle = lm.color;
      ctx.beginPath();
      ctx.arc(px, pz, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 9.5px sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillText(lm.name, px + 1, pz - 9);
      ctx.fillStyle = lm.color;
      ctx.fillText(lm.name, px, pz - 10);
    }

    // 11. Active Destination Pin
    if (!hud.isFreeRoam || hud.gpsPath.length > 0) {
      const dx = toPx(hud.destX);
      const dz = toPx(hud.destZ);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(dx, dz, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 12. Player Chevron
    const px = toPx(hud.playerX);
    const pz = toPx(hud.playerZ);
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-hud.playerYaw);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [hud]);

  const getWorldCoordsFromEvent = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const wx = (nx - 0.5) * WORLD_SPAN;
    const wz = (ny - 0.5) * WORLD_SPAN;
    return { wx, wz };
  };

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getWorldCoordsFromEvent(e);
    if (!coords) return;
    let nearestStreet: string | null = null;
    let bestD = 90;
    for (const sl of STREET_LABELS) {
      const d = Math.hypot(sl.x - coords.wx, sl.z - coords.wz);
      if (d < bestD) {
        bestD = d;
        nearestStreet = sl.name;
      }
    }
    setHoverInfo({
      x: Math.round(coords.wx),
      z: Math.round(coords.wz),
      zone: getZoneNameAt(coords.wx, coords.wz),
      street: nearestStreet,
    });
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getWorldCoordsFromEvent(e);
    if (!coords) return;
    const snapped = snapToNearestDrivablePoint(coords.wx, coords.wz);
    let label = getZoneNameAt(snapped.x, snapped.z);
    for (const sl of STREET_LABELS) {
      if (Math.hypot(sl.x - snapped.x, sl.z - snapped.z) < 75) {
        label = `${sl.name} (${label})`;
        break;
      }
    }
    onSetCustomDestination(snapped.x, snapped.z, label);
  };

  return (
    <div
      data-testid="bengaluru-map-modal"
      className="absolute inset-0 z-30 flex items-center justify-center p-3 sm:p-5"
      style={{ backgroundColor: 'rgba(6, 10, 16, 0.90)' }}
    >
      <div
        className="w-full max-w-5xl rounded-2xl border border-stone-700 shadow-2xl overflow-hidden flex flex-col lg:flex-row"
        style={{ backgroundColor: '#0f172a' }}
      >
        {/* Interactive Full City Map Canvas */}
        <div className="relative flex-1 flex flex-col items-center justify-center gap-2 p-3 bg-stone-950">
          <canvas
            ref={canvasRef}
            width={MAP_SIZE}
            height={MAP_SIZE}
            onMouseMove={handleCanvasMove}
            onMouseLeave={() => setHoverInfo(null)}
            onClick={handleCanvasClick}
            aria-label="Interactive Complete Bengaluru Street & Building Map"
            className="w-full max-w-[610px] aspect-square rounded-xl border border-stone-700 cursor-crosshair shadow-inner"
          />
          <div
            className="w-full max-w-[610px] px-3 py-1.5 rounded-lg border border-stone-800 text-xs font-bold text-stone-300 text-center"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
          >
            {hoverInfo
              ? `${hoverInfo.street ? `${hoverInfo.street} · ` : ''}${hoverInfo.zone} (${hoverInfo.x}m, ${hoverInfo.z}m) — Click to set 3D GPS Pin`
              : 'Click any road or neighborhood on the map to drop a 3D GPS Waypoint'}
          </div>
        </div>

        {/* Right Tactical Sidebar & Legend */}
        <div className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l border-stone-800 p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-black uppercase tracking-widest text-yellow-400">
                  Bengaluru City Map
                </div>
                <h2 className="text-lg font-black text-stone-100 leading-tight">
                  1.1km × 1.1km Open Grid
                </h2>
              </div>
              <button
                type="button"
                data-testid="close-city-map-btn"
                onClick={onClose}
                className="px-2.5 py-1 rounded-lg border border-stone-600 bg-stone-900 hover:border-yellow-400 text-xs font-black text-stone-200 cursor-pointer"
              >
                Close [G]
              </button>
            </div>

            <div className="rounded-xl border border-stone-800 bg-stone-900/70 p-2.5 text-xs space-y-1">
              <div className="text-[10px] font-bold uppercase text-stone-400">Current Position</div>
              <div className="font-extrabold text-emerald-300">{hud.zoneName}</div>
              <div className="text-stone-300 tabular-nums">
                {hud.trafficSummary.phaseLabel} · {CITY_BUILDINGS.length} Mapped Structures
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="text-[10px] font-black uppercase tracking-wider text-stone-400">
                Building & Street Legend
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-stone-300">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-200 inline-block" /> Skyscrapers
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" /> High-Rises
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-500 inline-block" /> Apartments
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-600 inline-block" /> Kiosks & Darshinis
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-1 bg-purple-500 inline-block" /> Namma Metro
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-1 bg-red-500 inline-block" /> Peak Jam
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-wider text-stone-400">
                Quick GPS Waypoints
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { label: 'UB City', x: -165, z: 0 },
                  { label: 'Church St', x: -55, z: 110 },
                  { label: 'Brigade Rd', x: -110, z: 165 },
                  { label: '12th Main', x: 330, z: -55 },
                  { label: 'Ulsoor Lake', x: 220, z: -110 },
                  { label: 'Silk Board', x: 0, z: 440 },
                ].map((pt) => (
                  <button
                    key={pt.label}
                    type="button"
                    onClick={() => onSetCustomDestination(pt.x, pt.z, pt.label)}
                    className="px-2 py-1.5 rounded-lg border border-stone-700 bg-stone-900 hover:border-cyan-400 text-[11px] font-bold text-stone-200 text-left cursor-pointer"
                  >
                    📍 {pt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onClearCustomDestination}
              className="w-full py-2 rounded-xl border border-stone-700 bg-stone-900 hover:border-amber-400 text-xs font-extrabold text-stone-300 cursor-pointer"
            >
              Reset to Mission Route
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-stone-950 font-black text-xs uppercase tracking-wider cursor-pointer"
            >
              Back to Driving [G]
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
