import { test } from 'vitest';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { computeAtmosphereState } from './atmosphere';
import {
  computeLandmarkIllumination,
  getPetalCarpetColorHex,
  perturbOrganicCanopyGeometry,
} from './foliage';

test('perturbOrganicCanopyGeometry preserves bounded radius and computes unit normals', () => {
  const geo = new THREE.IcosahedronGeometry(2.0, 2);
  const amp = 0.2;
  perturbOrganicCanopyGeometry(geo, 3.5, amp, 0.72);

  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  assert.ok(pos.count > 40);

  let minR = Infinity;
  let maxR = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) / 0.72;
    const z = pos.getZ(i);
    const r = Math.hypot(x, y, z);
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);

    const nLen = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
    assert.ok(Math.abs(nLen - 1) < 0.01, `Normal at ${i} should be unit length`);
  }
  assert.ok(minR >= 2.0 * (1 - amp) - 1e-4, `minR ${minR} within lower bound`);
  assert.ok(maxR <= 2.0 * (1 + amp) + 1e-4, `maxR ${maxR} within upper bound`);
  assert.ok(maxR - minR > 0.15, 'Perturbation creates genuine organic crown silhouette');
  geo.dispose();
});

test('computeLandmarkIllumination drives Lalbagh Glass House amber glow & ISKCON floods by time of day', () => {
  const afternoon = computeLandmarkIllumination(computeAtmosphereState('afternoon', 'sunny'));
  const golden = computeLandmarkIllumination(computeAtmosphereState('golden-hour', 'sunny'));
  const dusk = computeLandmarkIllumination(computeAtmosphereState('dusk', 'sunny'));
  const night = computeLandmarkIllumination(computeAtmosphereState('night', 'sunny'));

  assert.ok(golden.lalbaghGlassEmissive > afternoon.lalbaghGlassEmissive);
  assert.ok(dusk.lalbaghGlassEmissive > golden.lalbaghGlassEmissive);
  assert.ok(night.templeCyanFlood > golden.templeCyanFlood);
  assert.ok(night.fairyCurtainIntensity > 1.5);
  assert.ok(dusk.vidhanaWingAmber > 0.5 && afternoon.vidhanaWingAmber === 0);
});

test('getPetalCarpetColorHex maps Bengaluru Tabebuia & Rain Tree foliage cleanly', () => {
  assert.equal(getPetalCarpetColorHex(0xdb2777), 0xf472b6);
  assert.equal(getPetalCarpetColorHex(0xeab308), 0xfacc15);
  assert.equal(getPetalCarpetColorHex(0x1b4d22), 0x4d7c0f);
});
