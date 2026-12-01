import { describe, expect, test } from 'vitest';
import {
  BENGALURU_INTERACTIVE_PLACES,
  computeDynamicChaseFov,
  computeTireVfxRate,
  findNearestBoardableTraffic,
  findNearestInteractivePlace,
  mapTrafficKindToPlayerVehicle,
} from './openWorld';

describe('Phase 5 open-world exploration, traffic boarding, and driving VFX', () => {
  test('BENGALURU_INTERACTIVE_PLACES covers 8 key landmarks and proximity matching works', () => {
    expect(BENGALURU_INTERACTIVE_PLACES.length).toBeGreaterThanOrEqual(8);
    const visited = new Set<string>();
    const match = findNearestInteractivePlace(-246, -72, visited);
    expect(match).not.toBeNull();
    expect(match?.place.id).toBe('place-vidhana');
    expect(match?.alreadyVisited).toBe(false);

    visited.add('place-vidhana');
    const revisited = findNearestInteractivePlace(-246, -72, visited);
    expect(revisited?.alreadyVisited).toBe(true);

    const empty = findNearestInteractivePlace(1000, 1000, visited);
    expect(empty).toBeNull();
  });

  test('GTA-style traffic vehicle boarding selects closest vehicle within range and maps rig', () => {
    expect(mapTrafficKindToPlayerVehicle('ai-auto')).toBe('namma-auto');
    expect(mapTrafficKindToPlayerVehicle('sedan-cab')).toBe('yellow-cab');
    expect(mapTrafficKindToPlayerVehicle('hatchback')).toBe('city-hatchback');
    expect(mapTrafficKindToPlayerVehicle('bmtc-bus')).toBe('bengaluru-suv');

    const pool = [
      { activeInPool: true, kind: 'ai-auto' as const, x: 10, y: 0, z: 10 },
      { activeInPool: true, kind: 'sedan-cab' as const, x: 2.5, y: 0, z: 1.0 },
      { activeInPool: false, kind: 'suv' as const, x: 0.5, y: 0, z: 0.5 },
    ];
    const found = findNearestBoardableTraffic(0, 0, 0, pool, 4.8);
    expect(found).not.toBeNull();
    expect(found?.index).toBe(1);
    expect(found?.mappedVehicleId).toBe('yellow-cab');
  });

  test('Dynamic chase FOV and wet/drift tire VFX scale realistically with speed and weather', () => {
    const idleFov = computeDynamicChaseFov(0, false);
    const fastFov = computeDynamicChaseFov(22, true);
    expect(fastFov).toBeGreaterThan(idleFov);
    expect(fastFov).toBeLessThanOrEqual(72);

    const dryCruise = computeTireVfxRate({
      speedKmh: 45,
      weather: 'sunny',
      handbrake: false,
      brake: false,
      steerNorm: 0.1,
    });
    expect(dryCruise.sprayProb).toBe(0);
    expect(dryCruise.smokeProb).toBe(0);

    const rainDrift = computeTireVfxRate({
      speedKmh: 50,
      weather: 'rain',
      handbrake: true,
      brake: false,
      steerNorm: 0.8,
    });
    expect(rainDrift.sprayProb).toBeGreaterThan(0.4);
    expect(rainDrift.smokeProb).toBeGreaterThan(0.5);
  });
});
