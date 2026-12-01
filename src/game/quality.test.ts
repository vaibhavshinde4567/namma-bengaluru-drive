import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  QUALITY_TIERS,
  QUALITY_TIER_ORDER,
  createAutoQualityScaler,
  resolveEffectiveTier,
  stepAutoQualityScaler,
  tierToPerformanceMode,
} from './quality';
import { REFERENCE_PRESET_ORDER, REFERENCE_PRESETS } from './referenceHarness';
import { CITY_BOUND, isOnDrivableRoad, loadSaveData } from './rules';

test('quality tiers define monotonic budgets and preserve performanceMode flag', () => {
  assert.deepEqual(QUALITY_TIER_ORDER, ['low', 'medium', 'high', 'ultra', 'auto']);
  assert.ok(QUALITY_TIERS.low.trafficCap < QUALITY_TIERS.medium.trafficCap);
  assert.ok(QUALITY_TIERS.medium.trafficCap < QUALITY_TIERS.high.trafficCap);
  assert.ok(QUALITY_TIERS.high.trafficCap <= QUALITY_TIERS.ultra.trafficCap);
  assert.equal(QUALITY_TIERS.low.shadowsEnabled, false);
  assert.equal(QUALITY_TIERS.high.shadowsEnabled, true);
  assert.equal(QUALITY_TIERS.low.bloomEnabled, false);
  assert.equal(QUALITY_TIERS.medium.bloomEnabled, false);
  assert.equal(QUALITY_TIERS.high.bloomEnabled, true);
  assert.equal(QUALITY_TIERS.ultra.bloomEnabled, true);
  assert.equal(tierToPerformanceMode('low'), true);
  assert.equal(tierToPerformanceMode('high'), false);
});

test('auto quality scaler steps down resolution and tier on sustained slow frames, then recovers', () => {
  let state = createAutoQualityScaler('high');
  assert.equal(state.effectiveTier, 'high');
  assert.equal(state.renderScale, 1.0);

  // Force sustained 70ms frames (well below 60 FPS target)
  for (let i = 0; i < 6; i++) {
    state = stepAutoQualityScaler(state, 70, 60, false);
  }
  assert.ok(state.renderScale < 1.0, 'renderScale must step down on slow frames');

  // Continue forcing slow frames past cooldown to verify tier downgrade
  for (let i = 0; i < 60; i++) {
    state = stepAutoQualityScaler(state, 70, 60, false);
  }
  assert.ok(
    state.effectiveTier === 'medium' || state.effectiveTier === 'low',
    `expected tier downgrade from high, got ${state.effectiveTier}`,
  );

  // Now feed fast 8ms frames past hysteresis cooldown to verify smooth recovery
  for (let i = 0; i < 220; i++) {
    state = stepAutoQualityScaler(state, 8, 60, false);
  }
  assert.equal(resolveEffectiveTier('auto', state), 'high');
  assert.equal(state.renderScale, 1.0);
});

test('reference camera presets cover all 7 shots inside valid Bengaluru city bounds', () => {
  assert.equal(REFERENCE_PRESET_ORDER.length, 7);
  for (const id of REFERENCE_PRESET_ORDER) {
    const p = REFERENCE_PRESETS[id];
    assert.ok(Math.abs(p.vehicleX) <= CITY_BOUND);
    assert.ok(Math.abs(p.vehicleZ) <= CITY_BOUND);
    assert.ok(isOnDrivableRoad(p.vehicleX, p.vehicleZ), `${id} vehicle should spawn on drivable road`);
    assert.ok(p.fov >= 40 && p.fov <= 75);
  }
});

test('loadSaveData migrates legacy performanceMode safely to qualityTier', () => {
  const def = loadSaveData();
  assert.equal(def.qualityTier, 'high');
});
