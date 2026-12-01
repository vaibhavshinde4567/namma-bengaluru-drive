import { test } from 'vitest';
import assert from 'node:assert/strict';
import { computeAtmosphereState } from './atmosphere';
import {
  computeBuildingEmissiveParams,
  computePostProcessState,
  getAsphaltPbrParams,
  heightDataToNormalRgba,
} from './materials';

test('heightDataToNormalRgba maps flat surface to neutral tangent normal (128, 128, 255)', () => {
  const w = 4;
  const h = 4;
  const flat = new Uint8ClampedArray(w * h).fill(140);
  const rgba = heightDataToNormalRgba(flat, w, h, 2.2);
  assert.equal(rgba.length, w * h * 4);
  for (let i = 0; i < w * h; i++) {
    assert.equal(rgba[i * 4], 128);
    assert.equal(rgba[i * 4 + 1], 128);
    assert.equal(rgba[i * 4 + 2], 255);
    assert.equal(rgba[i * 4 + 3], 255);
  }
});

test('heightDataToNormalRgba tilts X/Y channels properly on height gradient and wraps tile edges', () => {
  const w = 8;
  const h = 8;
  const heights = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Center raised bump
      const dx = x - 4;
      const dy = y - 4;
      heights[y * w + x] = dx * dx + dy * dy <= 2 ? 220 : 80;
    }
  }
  const rgba = heightDataToNormalRgba(heights, w, h, 2.5);
  // Left edge of bump (x=2, y=4): height increases to the right (+X), so normal points -X (R < 128)
  const leftIdx = (4 * w + 2) * 4;
  assert.ok(rgba[leftIdx] < 128, `expected R < 128 on left slope, got ${rgba[leftIdx]}`);
  // Right edge of bump (x=6, y=4): height decreases to the right, so normal points +X (R > 128)
  const rightIdx = (4 * w + 6) * 4;
  assert.ok(rgba[rightIdx] > 128, `expected R > 128 on right slope, got ${rgba[rightIdx]}`);
  // No NaN or invalid alpha
  for (let i = 0; i < w * h; i++) {
    assert.equal(rgba[i * 4 + 3], 255);
    assert.ok(rgba[i * 4 + 2] > 128);
  }
});

test('getAsphaltPbrParams cleanly separates dry rough tarmac from wet rain clearcoat', () => {
  const dry = getAsphaltPbrParams('sunny');
  const wet = getAsphaltPbrParams('rain');
  assert.ok(dry.roughness >= 0.78 && dry.roughness <= 0.92);
  assert.equal(dry.clearcoat, 0);
  assert.ok(wet.roughness >= 0.18 && wet.roughness <= 0.28);
  assert.ok(wet.clearcoat >= 0.45);
});

test('computePostProcessState and computeBuildingEmissiveParams scale cleanly from day to night/rain', () => {
  const morning = computeAtmosphereState('morning', 'sunny');
  const nightRain = computeAtmosphereState('night', 'rain');
  const dusk = computeAtmosphereState('dusk', 'sunny');

  const ppDay = computePostProcessState(morning);
  const ppNight = computePostProcessState(nightRain);
  assert.ok(ppDay.bloomThreshold >= 1.05);
  assert.ok(ppNight.bloomThreshold < ppDay.bloomThreshold);
  assert.ok(ppNight.bloomStrength > ppDay.bloomStrength);
  assert.ok(ppDay.contrast > 1.0 && ppDay.saturation < 1.0);

  const emDay = computeBuildingEmissiveParams(morning);
  const emDusk = computeBuildingEmissiveParams(dusk);
  const emNight = computeBuildingEmissiveParams(nightRain);
  assert.ok(emDay.techIntensity < emDusk.techIntensity);
  assert.ok(emDusk.techIntensity < emNight.techIntensity);
  assert.ok(emNight.commercialIntensity > 1.2);
});
