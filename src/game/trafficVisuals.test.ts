import { describe, expect, test } from 'vitest';
import {
  computeVehicleLightVisualState,
  getTrafficLiverySpec,
  pickPedestrianStyle,
} from './trafficVisuals';
import type { TrafficKind } from './types';

describe('Bengaluru Phase 4 traffic visuals and crowd styling', () => {
  test('computeVehicleLightVisualState scales headlamps, cones, and brake lights by time and weather', () => {
    const clearMorning = computeVehicleLightVisualState({
      timeOfDay: 'morning',
      weather: 'sunny',
      headlightsOn: false,
    });
    expect(clearMorning.headlightsOn).toBe(false);
    expect(clearMorning.coneOpacity).toBe(0);
    expect(clearMorning.headlampEmissiveIntensity).toBeLessThan(0.3);

    const dusk = computeVehicleLightVisualState({
      timeOfDay: 'dusk',
      weather: 'sunny',
      headlightsOn: true,
    });
    expect(dusk.headlightsOn).toBe(true);
    expect(dusk.coneOpacity).toBeGreaterThan(0.08);
    expect(dusk.brakeIdleEmissiveIntensity).toBeGreaterThan(clearMorning.brakeIdleEmissiveIntensity);
    expect(dusk.brakeOnEmissiveIntensity).toBeGreaterThan(dusk.brakeIdleEmissiveIntensity);

    const night = computeVehicleLightVisualState({
      timeOfDay: 'night',
      weather: 'sunny',
      headlightsOn: true,
    });
    expect(night.headlampEmissiveIntensity).toBeGreaterThan(dusk.headlampEmissiveIntensity);
    expect(night.routeBoardEmissiveIntensity).toBeGreaterThan(clearMorning.routeBoardEmissiveIntensity);

    const rainAfternoon = computeVehicleLightVisualState({
      timeOfDay: 'afternoon',
      weather: 'rain',
      headlightsOn: true,
    });
    expect(rainAfternoon.headlightsOn).toBe(true);
    expect(rainAfternoon.coneOpacity).toBeGreaterThan(0.05);
  });

  test('getTrafficLiverySpec adheres to LOOK_BIBLE clearcoat PBR car paint targets', () => {
    const carKinds: TrafficKind[] = ['hatchback', 'sedan-cab', 'suv'];
    for (const kind of carKinds) {
      const spec = getTrafficLiverySpec(kind);
      expect(spec.clearcoat).toBeGreaterThanOrEqual(0.85);
      expect(spec.clearcoatRoughness).toBeLessThanOrEqual(0.1);
      expect(spec.metalness).toBeGreaterThanOrEqual(0.4);
    }
    const hatch = getTrafficLiverySpec('hatchback');
    expect(hatch.primaryColors).toContain(0x3898b8);
  });

  test('pickPedestrianStyle produces cultural attire variety and police override', () => {
    const police = pickPedestrianStyle(2, true, 'rain');
    expect(police.attire).toBe('police');
    expect(police.carriesUmbrellaInRain).toBe(false);

    const seen = new Set<string>();
    for (let s = 1; s <= 20; s++) {
      const st = pickPedestrianStyle(s, false, 'rain');
      seen.add(st.attire);
      expect(st.hasBackpack && st.hasShoulderBag).toBe(false);
    }
    expect(seen.has('saree')).toBe(true);
    expect(seen.has('kurta')).toBe(true);
    expect(seen.has('casual')).toBe(true);
  });
});
