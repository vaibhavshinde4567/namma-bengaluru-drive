import type { ResolvedQualityTier } from './types';

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra' | 'auto';

export interface QualityTierConfig {
  id: ResolvedQualityTier;
  label: string;
  dprCap: number;
  renderScaleMin: number;
  renderScaleMax: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  trafficCap: number;
  trafficVisDist: number;
  trafficDetailDist: number;
  npcVisDist: number;
  npcAnimDist: number;
  envIntensityDay: number;
  envIntensityRain: number;
  rainMultiplier: number;
  detailGroupVisible: boolean;
  bloomEnabled: boolean;
  targetFps: number;
}

export const QUALITY_TIER_ORDER: QualityTier[] = ['low', 'medium', 'high', 'ultra', 'auto'];

export const QUALITY_TIER_LABELS: Record<QualityTier, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  ultra: 'Ultra',
  auto: 'Auto',
};

export const QUALITY_TIERS: Record<ResolvedQualityTier, QualityTierConfig> = {
  low: {
    id: 'low',
    label: 'Low (Zero-Lag)',
    dprCap: 1.0,
    renderScaleMin: 0.65,
    renderScaleMax: 0.85,
    shadowsEnabled: false,
    shadowMapSize: 512,
    trafficCap: 26,
    trafficVisDist: 175,
    trafficDetailDist: 70,
    npcVisDist: 85,
    npcAnimDist: 48,
    envIntensityDay: 0.55,
    envIntensityRain: 0.30,
    rainMultiplier: 0.5,
    detailGroupVisible: false,
    bloomEnabled: false,
    targetFps: 30,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    dprCap: 1.25,
    renderScaleMin: 0.75,
    renderScaleMax: 1.0,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    trafficCap: 48,
    trafficVisDist: 225,
    trafficDetailDist: 90,
    npcVisDist: 105,
    npcAnimDist: 65,
    envIntensityDay: 0.74,
    envIntensityRain: 0.34,
    rainMultiplier: 0.75,
    detailGroupVisible: true,
    bloomEnabled: false,
    targetFps: 45,
  },
  high: {
    id: 'high',
    label: 'High (60 FPS Target)',
    dprCap: 1.5,
    renderScaleMin: 0.80,
    renderScaleMax: 1.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    trafficCap: 72,
    trafficVisDist: 275,
    trafficDetailDist: 115,
    npcVisDist: 132,
    npcAnimDist: 82,
    envIntensityDay: 0.86,
    envIntensityRain: 0.36,
    rainMultiplier: 1.0,
    detailGroupVisible: true,
    bloomEnabled: true,
    targetFps: 60,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    dprCap: 2.0,
    renderScaleMin: 0.90,
    renderScaleMax: 1.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    trafficCap: 84,
    trafficVisDist: 330,
    trafficDetailDist: 145,
    npcVisDist: 165,
    npcAnimDist: 100,
    envIntensityDay: 0.96,
    envIntensityRain: 0.42,
    rainMultiplier: 1.0,
    detailGroupVisible: true,
    bloomEnabled: true,
    targetFps: 60,
  },
};

export interface AutoQualityScalerState {
  effectiveTier: ResolvedQualityTier;
  renderScale: number;
  emaFrameMs: number;
  slowFrameStreak: number;
  fastFrameStreak: number;
  cooldownFrames: number;
  lastActionReason: string;
}

export function createAutoQualityScaler(
  initialTier: ResolvedQualityTier = 'high',
): AutoQualityScalerState {
  return {
    effectiveTier: initialTier,
    renderScale: 1.0,
    emaFrameMs: 16.6,
    slowFrameStreak: 0,
    fastFrameStreak: 0,
    cooldownFrames: 0,
    lastActionReason: 'nominal',
  };
}

const RESOLVED_ORDER: ResolvedQualityTier[] = ['low', 'medium', 'high', 'ultra'];

export function stepAutoQualityScaler(
  state: AutoQualityScalerState,
  frameMs: number,
  targetFps = 45,
  isSoftwareGl = false,
): AutoQualityScalerState {
  const clampedMs = Math.max(1, Math.min(250, frameMs));
  const ema = state.emaFrameMs * 0.72 + clampedMs * 0.28;
  const budgetMs = 1000 / Math.max(15, targetFps);
  const slowThreshold = isSoftwareGl ? 140 : budgetMs * 1.28;
  const fastThreshold = isSoftwareGl ? 65 : budgetMs * 0.72;

  let nextTier = state.effectiveTier;
  let nextScale = state.renderScale;
  let slowStreak = state.slowFrameStreak;
  let fastStreak = state.fastFrameStreak;
  let cooldown = Math.max(0, state.cooldownFrames - 1);
  let reason = state.lastActionReason;

  if (ema > slowThreshold || clampedMs > slowThreshold * 1.35) {
    slowStreak += 1;
    fastStreak = 0;
  } else if (ema < fastThreshold) {
    fastStreak += 1;
    slowStreak = 0;
  } else {
    slowStreak = Math.max(0, slowStreak - 1);
    fastStreak = Math.max(0, fastStreak - 1);
  }

  if (cooldown === 0 && slowStreak >= 3) {
    if (nextScale > 0.72) {
      nextScale = Math.max(0.65, Number((nextScale - 0.15).toFixed(2)));
      reason = `downscale-res:${nextScale}`;
    } else {
      const idx = RESOLVED_ORDER.indexOf(nextTier);
      if (idx > 0) {
        nextTier = RESOLVED_ORDER[idx - 1];
        nextScale = 0.85;
        reason = `downgrade-tier:${nextTier}`;
      }
    }
    slowStreak = 0;
    cooldown = 18;
  } else if (cooldown === 0 && fastStreak >= 24) {
    if (nextScale < 1.0) {
      nextScale = Math.min(1.0, Number((nextScale + 0.1).toFixed(2)));
      reason = `upscale-res:${nextScale}`;
    } else {
      const idx = RESOLVED_ORDER.indexOf(nextTier);
      if (idx < RESOLVED_ORDER.length - 1 && idx < 2) {
        nextTier = RESOLVED_ORDER[idx + 1];
        reason = `upgrade-tier:${nextTier}`;
      }
    }
    fastStreak = 0;
    cooldown = 30;
  }

  return {
    effectiveTier: nextTier,
    renderScale: nextScale,
    emaFrameMs: ema,
    slowFrameStreak: slowStreak,
    fastFrameStreak: fastStreak,
    cooldownFrames: cooldown,
    lastActionReason: reason,
  };
}

export function resolveEffectiveTier(
  requested: QualityTier,
  autoState: AutoQualityScalerState,
): ResolvedQualityTier {
  return requested === 'auto' ? autoState.effectiveTier : requested;
}

export function tierToPerformanceMode(tier: QualityTier): boolean {
  return tier === 'low';
}
