import * as THREE from 'three';
import type { AtmosphereState } from './atmosphere';

/**
 * Deterministically perturbs a subdivided sphere/icosahedron geometry with organic
 * multi-octave crown lobes so tree canopies and topiaries read as natural broadleaf foliage
 * rather than faceted low-poly crystals.
 */
export function perturbOrganicCanopyGeometry<T extends THREE.BufferGeometry>(
  geo: T,
  seed = 1,
  radialAmp = 0.22,
  verticalSquash = 1.0,
): T {
  const pos = geo.getAttribute('position');
  if (!pos) return geo;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const len = Math.hypot(vx, vy, vz);
    if (len < 1e-5) continue;

    const nx = vx / len;
    const ny = vy / len;
    const nz = vz / len;

    // Multi-harmonic spherical lobe modulation (continuous across shared vertices!)
    const h1 = Math.sin(nx * 3.1 + seed * 1.3) * Math.cos(nz * 2.9 - seed * 0.7);
    const h2 = Math.sin((nx + ny) * 5.7 + nz * 4.3 + seed * 2.1) * 0.45;
    const h3 = Math.cos(ny * 6.4 - nx * 3.8 + seed * 0.9) * 0.25;
    const delta = (h1 * 0.55 + h2 + h3) * radialAmp;
    const factor = Math.max(1 - radialAmp, Math.min(1 + radialAmp, 1 + delta));

    pos.setXYZ(i, vx * factor, vy * factor * verticalSquash, vz * factor);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export interface LandmarkIlluminationParams {
  lalbaghGlassEmissive: number;
  lalbaghInteriorLight: number;
  templeSanctumGold: number;
  templeCyanFlood: number;
  fairyCurtainIntensity: number;
  vidhanaWingAmber: number;
  vidhanaCenterCyan: number;
  vidhanaWingEmerald: number;
}

/**
 * Computes atmosphere-driven architectural illumination for Lalbagh Glass House (REF-14),
 * ISKCON Temple (REF-05), Vidhana Soudha tricolor dusk floods (REF-16), and
 * Church St / Udupi Aaradhya fairy-light facades (REF-08, REF-17).
 */
export function computeLandmarkIllumination(
  atmo: AtmosphereState,
): LandmarkIlluminationParams {
  const isRain = atmo.weather === 'rain';
  const tod = atmo.timeOfDay;

  if (tod === 'night') {
    return {
      lalbaghGlassEmissive: isRain ? 1.05 : 1.28,
      lalbaghInteriorLight: isRain ? 1.45 : 1.75,
      templeSanctumGold: isRain ? 1.35 : 1.65,
      templeCyanFlood: isRain ? 1.05 : 1.32,
      fairyCurtainIntensity: isRain ? 1.55 : 1.85,
      vidhanaWingAmber: 0.72,
      vidhanaCenterCyan: 0.62,
      vidhanaWingEmerald: 0.65,
    };
  }
  if (tod === 'dusk') {
    return {
      lalbaghGlassEmissive: isRain ? 0.95 : 1.15,
      lalbaghInteriorLight: isRain ? 1.3 : 1.55,
      templeSanctumGold: 1.25,
      templeCyanFlood: 0.95,
      fairyCurtainIntensity: 1.45,
      vidhanaWingAmber: 0.68,
      vidhanaCenterCyan: 0.58,
      vidhanaWingEmerald: 0.6,
    };
  }
  if (tod === 'golden-hour') {
    return {
      lalbaghGlassEmissive: isRain ? 0.52 : 0.44,
      lalbaghInteriorLight: isRain ? 0.72 : 0.62,
      templeSanctumGold: 0.55,
      templeCyanFlood: 0.16,
      fairyCurtainIntensity: isRain ? 0.68 : 0.42,
      vidhanaWingAmber: 0.14,
      vidhanaCenterCyan: 0.04,
      vidhanaWingEmerald: 0.08,
    };
  }
  // Morning / Afternoon
  return {
    lalbaghGlassEmissive: isRain ? 0.28 : 0.12,
    lalbaghInteriorLight: isRain ? 0.36 : 0.14,
    templeSanctumGold: isRain ? 0.38 : 0.18,
    templeCyanFlood: isRain ? 0.18 : 0.04,
    fairyCurtainIntensity: isRain ? 0.55 : 0.14,
    vidhanaWingAmber: 0.0,
    vidhanaCenterCyan: 0.0,
    vidhanaWingEmerald: 0.0,
  };
}

/**
 * Maps avenue & park canopy colors to matching fallen Bengaluru Tabebuia blossom
 * or rain-tree leaf litter tints for street-level ground scatter.
 */
export function getPetalCarpetColorHex(treeHex: number): number {
  if (treeHex === 0xdb2777 || treeHex === 0xe11d48) return 0xf472b6;
  if (treeHex === 0xeab308 || treeHex === 0xf59e0b) return 0xfacc15;
  return 0x4d7c0f;
}
