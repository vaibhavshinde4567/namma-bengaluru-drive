import { describe, expect, test } from 'vitest';
import {
  TIME_OF_DAY_ORDER,
  computeAtmosphereState,
  computeSunDirection,
} from './atmosphere';

describe('Bengaluru atmosphere & outdoor lighting presets', () => {
  test('all 5 times of day produce normalized sun directions and valid positive fog/exposure', () => {
    for (const tod of TIME_OF_DAY_ORDER) {
      const state = computeAtmosphereState(tod, 'sunny');
      const len = Math.hypot(state.sunDir.x, state.sunDir.y, state.sunDir.z);
      expect(len).toBeCloseTo(1, 5);
      expect(state.fogDensity).toBeGreaterThan(0);
      expect(state.exposure).toBeGreaterThan(0.8);
      expect(state.envIntensity).toBeGreaterThan(0.3);
      expect(state.sunIntensity).toBeGreaterThan(0);
    }
  });

  test('dusk and night activate streetlamps and vehicle headlights while sunny day keeps them off', () => {
    expect(computeAtmosphereState('morning', 'sunny').lampsOn).toBe(false);
    expect(computeAtmosphereState('afternoon', 'sunny').headlightsOn).toBe(false);
    expect(computeAtmosphereState('golden-hour', 'sunny').lampsOn).toBe(false);

    const dusk = computeAtmosphereState('dusk', 'sunny');
    expect(dusk.lampsOn).toBe(true);
    expect(dusk.headlightsOn).toBe(true);
    expect(dusk.isNight).toBe(false);

    const night = computeAtmosphereState('night', 'sunny');
    expect(night.lampsOn).toBe(true);
    expect(night.headlightsOn).toBe(true);
    expect(night.isNight).toBe(true);
    expect(night.usePhysicalSky).toBe(false);
  });

  test('rain weather deepens fog, hides physical sky dome scattering, and switches on lamps and headlights', () => {
    const sunnyDay = computeAtmosphereState('golden-hour', 'sunny');
    const rainyDay = computeAtmosphereState('golden-hour', 'rain');
    expect(rainyDay.usePhysicalSky).toBe(false);
    expect(rainyDay.fogDensity).toBeGreaterThan(sunnyDay.fogDensity * 3);
    expect(rainyDay.lampsOn).toBe(true);
    expect(rainyDay.headlightsOn).toBe(true);
  });

  test('sun direction matches elevation angle cleanly', () => {
    const low = computeSunDirection(15, 128);
    const high = computeSunDirection(60, 128);
    expect(low.y).toBeCloseTo(Math.sin((15 * Math.PI) / 180), 4);
    expect(high.y).toBeGreaterThan(low.y);
  });
});
