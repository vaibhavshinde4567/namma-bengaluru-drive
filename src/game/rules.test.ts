import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  BENGALURU_FM_STATIONS,
  CITY_ERRANDS,
  DEFAULT_SAVE_DATA,
  MISSIONS,
  STEERING_PROFILES,
  VEHICLES,
  canPurchaseVehicle,
  checkBoxOverlap,
  computeAutoCruiseInput,
  computeGpsRoute,
  computeMissionOutcome,
  computeRouteEtaAndDelay,
  createInitialPhysicsState,
  createInitialSuspensionState,
  createTrafficSimState,
  estimateBengaluruRouteDelay,
  evaluateParkingAlignment,
  getFlyoverElevationAt,
  getNextRadioStation,
  getRoadSurfaceIntensityAt,
  getZoneNameAt,
  isOnDrivableRoad,
  loadSaveData,
  purchaseOrSelectVehicle,
  scoreLaneChange,
  stepOnFootMovement,
  stepSuspensionSpringDamper,
  stepTrafficSim,
  stepVehiclePhysics,
  summarizeTrafficSim,
} from './rules';
import {
  BENGALURU_DISTRICTS,
  findNearestBengaluruDistrict,
  formatRouteDistance,
  formatRouteDuration,
} from './bengaluruLocations';
import {
  CITY_BUILDINGS,
  STREET_LABELS,
  isSpecialParkZone,
} from './cityLayout';
import {
  buildBengaluruPedestrianGraph,
  findPedestrianPath,
  lerpYawAngle,
  pickNextPedestrianGoal,
} from './pedestrianPathfinding';

test('vehicle accelerates in Drive, handbrake stops/drifts, and reverses in Reverse gear', () => {
  const mission = MISSIONS['silk-board'];
  const auto = VEHICLES['namma-auto'];
  let state = createInitialPhysicsState(mission, auto);

  for (let i = 0; i < 40; i++) {
    state = stepVehiclePhysics(
      state,
      { gas: true, brake: false, handbrake: false, steerTarget: 0, gear: 'D', indicator: 'none' },
      auto,
      0.05,
    );
  }
  assert.ok(state.speed > 6, 'Should accelerate forward');
  assert.ok(state.pitch > 0, 'Should exhibit acceleration pitch');
  assert.ok(state.distanceTraveled > 2, 'Odometer should increase');

  for (let i = 0; i < 45; i++) {
    state = stepVehiclePhysics(
      state,
      { gas: false, brake: false, handbrake: true, steerTarget: 0, gear: 'D', indicator: 'none' },
      auto,
      0.05,
    );
  }
  assert.equal(state.speed, 0, 'Handbrake should bring car to a full stop');

  const zAtStop = state.z;
  for (let i = 0; i < 20; i++) {
    state = stepVehiclePhysics(
      state,
      { gas: true, brake: false, handbrake: false, steerTarget: 0, gear: 'R', indicator: 'none' },
      auto,
      0.05,
    );
  }
  assert.ok(state.speed < -1, 'Should reverse in R gear');
  assert.ok(state.z > zAtStop, 'Z should increase when reversing Northbound car');
});

test('Ackermann steering profiles and understeer damping keep controls smooth and predictable', () => {
  const mission = MISSIONS['silk-board'];
  const cab = VEHICLES['yellow-cab'];
  const startX = mission.startX;

  let leftState = createInitialPhysicsState(mission, cab);
  let rightState = createInitialPhysicsState(mission, cab);

  for (let i = 0; i < 25; i++) {
    leftState = stepVehiclePhysics(
      leftState,
      { gas: true, brake: false, handbrake: false, steerTarget: -1, gear: 'D', indicator: 'left' },
      cab,
      0.04,
      { sensitivity: 'realistic' },
    );
    rightState = stepVehiclePhysics(
      rightState,
      { gas: true, brake: false, handbrake: false, steerTarget: 1, gear: 'D', indicator: 'right' },
      cab,
      0.04,
      { sensitivity: 'realistic' },
    );
  }
  assert.ok(leftState.x < startX, 'Left steering moves toward -X');
  assert.ok(rightState.x > startX, 'Right steering moves toward +X');
  assert.ok(leftState.roll > 0, 'Left turn induces right suspension roll');
  assert.ok(rightState.roll < 0, 'Right turn induces left suspension roll');

  // Verify chill < realistic < sport yaw responsiveness under gentle steer tap
  const runTap = (sensitivity: 'chill' | 'realistic' | 'sport') => {
    let s = createInitialPhysicsState(mission, cab);
    s = { ...s, speed: 12 };
    for (let i = 0; i < 12; i++) {
      s = stepVehiclePhysics(
        s,
        { gas: false, brake: false, handbrake: false, steerTarget: 0.4, gear: 'D', indicator: 'none' },
        cab,
        0.03,
        { sensitivity },
      );
    }
    return Math.abs(s.yaw - mission.startYaw);
  };
  const chillYaw = runTap('chill');
  const realisticYaw = runTap('realistic');
  const sportYaw = runTap('sport');
  assert.ok(chillYaw < realisticYaw, 'Chill steering should turn more gently than Realistic');
  assert.ok(realisticYaw < sportYaw, 'Realistic steering should be calmer than Sport');
  assert.ok(STEERING_PROFILES.chill.maxSteerRad < STEERING_PROFILES.sport.maxSteerRad);
});

test('5x5 Bengaluru grid, 3 flyovers, Vidhana Soudha clearance, and all zones work accurately', () => {
  // Roundabout islands vs rings
  assert.equal(isOnDrivableRoad(0, 0), false); // Trinity Circle center island
  assert.equal(isOnDrivableRoad(18, 0), true); // Trinity Circle ring
  assert.equal(isOnDrivableRoad(440, -440), false); // Hebbal NE loop center island
  assert.equal(isOnDrivableRoad(458, -440), true); // Hebbal NE loop ring

  // Arterial roads, secondary cross-streets, and non-road building blocks
  assert.equal(isOnDrivableRoad(-3.2, 440), true); // Silk Board junction
  assert.equal(isOnDrivableRoad(-440, -440), true); // Majestic North
  assert.equal(isOnDrivableRoad(-110, 110), true); // Brigade Rd / Church St secondary street junction
  assert.equal(isOnDrivableRoad(330, -55), true); // 12th Main Indiranagar
  assert.equal(isOnDrivableRoad(-110, -110), false); // Inside Cubbon Park (protected from secondary cross-streets)
  assert.equal(isOnDrivableRoad(110, -110), false); // Inside Ulsoor Lake (protected from secondary cross-streets)
  assert.equal(isOnDrivableRoad(165, 165), false); // Inside Koramangala sub-block interior
  assert.equal(isOnDrivableRoad(-278, -72), false); // Inside Vidhana Soudha palace grounds

  // All 3 elevated flyovers
  assert.ok(getFlyoverElevationAt(0, 440) > 5.0, 'Silk Board Flyover peaks above 5m');
  assert.ok(getFlyoverElevationAt(0, -440) > 5.0, 'Hebbal Flyover peaks above 5m');
  assert.ok(getFlyoverElevationAt(440, 220) > 5.0, 'ORR EcoSpace Flyover peaks above 5m');
  assert.equal(getFlyoverElevationAt(-278, -72), 0, 'Vidhana Soudha sits at ground level');

  // Zone naming across the 5x5 Bengaluru map
  assert.equal(getZoneNameAt(0, 440), 'Electronic City & Silk Board');
  assert.equal(getZoneNameAt(0, -440), 'Hebbal Flyover & Airport Rd');
  assert.equal(getZoneNameAt(-220, 0), 'Vidhana Soudha & Cubbon Park');
  assert.equal(getZoneNameAt(110, -110), 'Ulsoor Lake Promenade');
  assert.equal(getZoneNameAt(220, 0), 'Indiranagar 100ft Road');
  assert.equal(getZoneNameAt(440, 120), 'Outer Ring Road & Bellandur IT');
  assert.equal(getZoneNameAt(-400, -120), 'Majestic & Kempegowda Hub');
  assert.equal(getZoneNameAt(-400, 120), 'Lalbagh & KR Market');

  const route = computeGpsRoute(-440, 220, 440, -440);
  assert.ok(route.length >= 4, 'GPS route should traverse 9x9 primary + secondary intersection graph');
  assert.equal(route[0].x, -440);
  assert.equal(route[route.length - 1].z, -440);

  // Secondary street GPS routing (Brigade Rd to 12th Main Indiranagar)
  const subRoute = computeGpsRoute(-110, 165, 330, -55);
  assert.ok(subRoute.length >= 3, 'GPS routes cleanly between secondary neighborhood streets');
});

test('Complete Bengaluru skyline has 200+ tiered buildings with zero road, Metro, or park overlaps', () => {
  assert.ok(CITY_BUILDINGS.length >= 200, `Expected >= 200 buildings, got ${CITY_BUILDINGS.length}`);
  assert.ok(STREET_LABELS.length >= 14, 'All major avenues & secondary streets have labels');

  const tiers = new Set(CITY_BUILDINGS.map((b) => b.tier));
  for (const t of ['kiosk', 'low', 'mid', 'high', 'skyscraper'] as const) {
    assert.ok(tiers.has(t), `City skyline must include tier "${t}"`);
  }

  for (const b of CITY_BUILDINGS) {
    assert.equal(
      isOnDrivableRoad(b.x, b.z),
      false,
      `Building #${b.id} at (${b.x}, ${b.z}) must not sit on a drivable road`,
    );
    assert.equal(
      isSpecialParkZone(b.x, b.z),
      false,
      `Building #${b.id} at (${b.x}, ${b.z}) must not sit inside a park, lake, or Vidhana Soudha`,
    );
  }
});

test('all 5 missions and 7 Bengaluru Atlas districts spawn on valid drivable roads', () => {
  for (const mission of Object.values(MISSIONS)) {
    assert.equal(
      isOnDrivableRoad(mission.startX, mission.startZ),
      true,
      `Mission ${mission.id} start (${mission.startX}, ${mission.startZ}) must be on a drivable road`,
    );
  }
  for (const district of BENGALURU_DISTRICTS) {
    assert.equal(
      isOnDrivableRoad(district.spawnX, district.spawnZ),
      true,
      `District ${district.id} spawn (${district.spawnX}, ${district.spawnZ}) must be on a drivable road`,
    );
  }

  const nearSilkBoard = findNearestBengaluruDistrict(12.918, 77.622);
  assert.equal(nearSilkBoard.id, 'silk-board');

  const nearHebbal = findNearestBengaluruDistrict(13.04, 77.595);
  assert.equal(nearHebbal.id, 'hebbal-orr');

  assert.equal(formatRouteDistance(850), '850 m');
  assert.equal(formatRouteDistance(14250), '14.3 km');
  assert.equal(formatRouteDuration(42 * 60000), '42 min');
  assert.equal(formatRouteDuration(75 * 60000), '1 hr 15 min');
});

test('Dynamic Traffic Density system causes delays and GPS rerouting around peak jams', () => {
  let offPeak = createTrafficSimState('off-peak');
  let peakJam = createTrafficSimState('peak-jam');
  offPeak = stepTrafficSim(offPeak, 2, 10, 10);
  peakJam = stepTrafficSim(peakJam, 2, 10, 28);

  const offSummary = summarizeTrafficSim(offPeak, 10);
  const peakSummary = summarizeTrafficSim(peakJam, 28);
  assert.ok(peakSummary.overallDensity > offSummary.overallDensity);
  assert.ok(peakSummary.estimatedDelayMinutes > offSummary.estimatedDelayMinutes);
  assert.ok(peakSummary.jammedCorridorLabel !== null, 'Peak jam reports active corridor incident');

  // Force a heavy jam on NS x=0 (Silk Board) while x=220 (Indiranagar) is clear
  const jammedSim = {
    ...peakJam,
    corridors: peakJam.corridors.map((c) => {
      if (c.axis === 'NS' && c.coord === 0) return { ...c, congestion: 0.98 };
      if (c.axis === 'NS' && c.coord === 220) return { ...c, congestion: 0.12 };
      return { ...c, congestion: 0.35 };
    }),
  };
  const routeFromSouthToNorth = computeGpsRoute(0, 440, 220, -220, jammedSim);
  const etaInfo = computeRouteEtaAndDelay(routeFromSouthToNorth, jammedSim);
  assert.ok(etaInfo.etaSeconds > 0 && etaInfo.delaySeconds > 0, 'Route computes ETA and congestion delay');

  // Verify route prefers going East to x=220 early rather than climbing jammed x=0 spine
  const takesEastEarly = routeFromSouthToNorth.some((pt) => Math.abs(pt.x - 220) < 5 && pt.z >= 220);
  assert.equal(takesEastEarly, true, 'GPS should detour onto clear x=220 corridor to bypass x=0 jam');

  // Atlas Google Maps peak delay estimator
  const clearEstimate = estimateBengaluruRouteDelay({
    originId: 'indiranagar',
    destId: 'hebbal-orr',
    baseDurationMillis: 25 * 60000,
    trafficMode: 'off-peak',
    jitterBucket: 4,
  });
  const peakEstimate = estimateBengaluruRouteDelay({
    originId: 'silk-board',
    destId: 'koramangala-tech',
    baseDurationMillis: 25 * 60000,
    trafficMode: 'peak-jam',
    jitterBucket: 4,
  });
  assert.ok(peakEstimate.delayMillis > clearEstimate.delayMillis);
  assert.equal(peakEstimate.congestionLabel, 'Heavy Peak Jam');
});

test('Bengaluru FM Radio stations and tuner cycling work cleanly', () => {
  assert.equal(BENGALURU_FM_STATIONS.length, 6);
  let station = getNextRadioStation('off', 1);
  assert.equal(station, 'radio-city');
  for (let i = 0; i < BENGALURU_FM_STATIONS.length; i++) {
    station = getNextRadioStation(station, 1);
  }
  assert.equal(station, 'off', 'Full cycle returns to off');
  assert.equal(getNextRadioStation('off', -1), 'fever-fm', 'Reverse cycle wraps cleanly');
});

test('Indiranagar parallel parking alignment evaluates Eastbound slot cleanly', () => {
  const slot = MISSIONS['indiranagar-parking'].parkingSlot!;
  const perfect = evaluateParkingAlignment(slot.x, slot.z, -Math.PI / 2, 0.1, slot);
  assert.equal(perfect.inZone, true);
  assert.equal(perfect.aligned, true);
  assert.equal(perfect.stopped, true);

  const reverseParked = evaluateParkingAlignment(slot.x, slot.z, Math.PI / 2, 0.0, slot);
  assert.equal(reverseParked.inZone, true);
  assert.equal(reverseParked.aligned, true);

  const misaligned = evaluateParkingAlignment(slot.x, slot.z, 0.0, 0.0, slot);
  assert.equal(misaligned.aligned, false);
});

test('indicator lane change, box collision, and garage unlocks work accurately', () => {
  assert.equal(scoreLaneChange(1, 2, 'right', 10).matched, true);
  assert.equal(scoreLaneChange(1, 2, 'none', 10).matched, false);
  assert.equal(checkBoxOverlap(0, 0, 2, 4, 1, 1, 2, 4), true);
  assert.equal(checkBoxOverlap(0, 0, 2, 4, 5, 0, 2, 4), false);

  let save = { ...DEFAULT_SAVE_DATA, coins: 300 };
  assert.equal(canPurchaseVehicle(save, 'city-hatchback'), true);
  save = purchaseOrSelectVehicle(save, 'city-hatchback');
  assert.equal(save.coins, 50);
  assert.equal(save.selectedVehicle, 'city-hatchback');

  const outcome = computeMissionOutcome(MISSIONS['free-roam'], {
    victory: true,
    failReason: '',
    vehicleId: 'namma-auto',
    timeRemaining: 100,
    elapsedTime: 40,
    distanceTraveled: 420,
    fuelRemaining: 80,
    healthRemaining: 4,
    maxHealth: 4,
    collisions: 0,
    indicatorBonuses: 2,
    smoothCoins: 50,
    topSpeedKmh: 64,
  });
  assert.ok(outcome.totalCoinsEarned >= 200);
});

test('Pedestrian pathfinding graph connects sidewalks & zebra crosswalks cleanly across intersections', () => {
  const graph = buildBengaluruPedestrianGraph();
  assert.equal(graph.nodeIds.length, 100, '25 primary intersections x 4 sidewalk corners = 100 nodes');

  // Every sidewalk corner node sits off the roadway tarmac
  for (const node of graph.nodes.values()) {
    assert.equal(
      isOnDrivableRoad(node.x, node.z),
      false,
      `Corner node ${node.id} at (${node.x}, ${node.z}) must sit on sidewalk, not roadway`,
    );
  }

  // Roundabouts route along perimeter sidewalks rather than cutting across central islands
  const trinityEdges = graph.edges.get('0:0:WN') ?? [];
  assert.equal(
    trinityEdges.some((e) => e.kind === 'crosswalk'),
    false,
    'Trinity Circle roundabout corners must not cross central island',
  );

  // Standard intersection corners connect via signalized crosswalks
  const vidhanaCornerEdges = graph.edges.get('-220:0:WN') ?? [];
  const crosswalks = vidhanaCornerEdges.filter((e) => e.kind === 'crosswalk');
  assert.equal(crosswalks.length, 2, 'Standard corner has 2 signalized zebra crosswalks (NS & EW)');

  // Multi-block A* path from Vidhana Soudha to Indiranagar traverses sidewalks and crosswalks
  const path = findPedestrianPath(graph, '-220:0:WN', '220:0:ES');
  assert.ok(path.length >= 6, 'Path spans multiple sidewalk and crosswalk segments');
  assert.equal(path[0], '-220:0:WN');
  assert.equal(path[path.length - 1], '220:0:ES');

  const nextGoal = pickNextPedestrianGoal(graph, '-220:0:WN', 7);
  assert.notEqual(nextGoal, '-220:0:WN');

  // Smooth shortest-arc yaw wraparound check
  const wrapped = lerpYawAngle(Math.PI * 0.95, -Math.PI * 0.95, 0.5);
  assert.ok(Math.abs(wrapped) > Math.PI * 0.9, 'Yaw interpolation takes shortest arc across ±PI');

  // Hero MG Road / UB City models remain in CITY_BUILDINGS with isHeroModel marker
  const heroCount = CITY_BUILDINGS.filter((b) => b.isHeroModel).length;
  assert.equal(heroCount, 3, 'UB City twin towers + MG Road Utility Tower marked as hero 3D groups');
});

test('Spring-mass-damper suspension responds to road surface intensity, speed, braking, and cornering', () => {
  const smooth = getRoadSurfaceIntensityAt(0, 120);
  const patched = getRoadSurfaceIntensityAt(-110, 110);
  const cobble = getRoadSurfaceIntensityAt(-372, -110);
  assert.equal(smooth.surfaceType, 'asphalt-smooth');
  assert.equal(patched.surfaceType, 'asphalt-patched');
  assert.equal(cobble.surfaceType, 'cobble-plaza');
  assert.ok(patched.intensity > smooth.intensity);

  let susp = createInitialSuspensionState();
  // Hard braking & bump impulse should induce dive & vertical heave, then settle cleanly
  susp = stepSuspensionSpringDamper(
    susp,
    {
      speedMs: 6,
      prevSpeedMs: 18,
      steerNorm: 0.75,
      surfaceIntensity: patched.intensity,
      bumpSignal: 0.9,
      bumpImpulse: 2.2,
    },
    0.04,
  );
  assert.ok(Math.abs(susp.heave) > 0.001, 'Suspension heave reacts to road bump');
  assert.ok(susp.pitch < 0, 'Deceleration dives nose down');
  assert.ok(susp.roll < 0, 'Right steer rolls body outward');

  // Settles back toward equilibrium when stationary on flat surface
  for (let i = 0; i < 60; i++) {
    susp = stepSuspensionSpringDamper(
      susp,
      {
        speedMs: 0,
        prevSpeedMs: 0,
        steerNorm: 0,
        surfaceIntensity: 0,
        bumpSignal: 0,
        bumpImpulse: 0,
      },
      0.03,
    );
  }
  assert.ok(Math.abs(susp.heave) < 0.008, 'Damper settles suspension heave');
  assert.ok(Math.abs(susp.pitch) < 0.008, 'Damper settles suspension pitch');
});

test('GTA on-foot movement, city errands, optional auto-drive, and performanceMode save defaults work', () => {
  assert.equal(DEFAULT_SAVE_DATA.performanceMode, false);
  assert.equal(loadSaveData().performanceMode, false);
  assert.ok(CITY_ERRANDS.length >= 5);
  assert.ok(CITY_ERRANDS.some((e) => e.id === 'kbs-chai'));

  // On-foot walking & sprinting
  const walk = stepOnFootMovement({ x: -360, y: 0, z: -120, yaw: 0 }, { forward: 1, strafe: 0, sprint: false }, 0.05);
  const sprint = stepOnFootMovement({ x: -360, y: 0, z: -120, yaw: 0 }, { forward: 1, strafe: 0, sprint: true }, 0.05);
  assert.ok(sprint.z < walk.z, 'Sprinting covers more distance forward than walking');
  assert.ok(sprint.speedMs > walk.speedMs);

  // Auto-drive brakes on red lights and steers toward GPS target
  const stopInput = computeAutoCruiseInput(
    { x: 0, z: 200, yaw: 0, speed: 12 },
    [{ x: 0, z: 200 }, { x: 0, z: 100 }],
    { redLightAhead: true, vehicleGapAhead: 50, maxCruiseSpeedMs: 16 },
  );
  assert.equal(stopInput.brake, true);
  assert.equal(stopInput.gas, false);

  const cruiseInput = computeAutoCruiseInput(
    { x: 0, z: 200, yaw: 0, speed: 4 },
    [{ x: 0, z: 200 }, { x: 40, z: 150 }],
    { redLightAhead: false, vehicleGapAhead: 50, maxCruiseSpeedMs: 16 },
  );
  assert.equal(cruiseInput.gas, true);
  assert.ok(cruiseInput.steerTarget > 0, 'Turns right toward +X target');
});
