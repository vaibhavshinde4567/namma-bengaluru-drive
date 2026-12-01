import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import {
  createAsphaltTextures,
  createBengaluruCurbTexture,
  createBlossomScatterTexture,
  createBuildingFacadeTexture,
  createConcreteDrainSlabTexture,
  createContactShadowTexture,
  createFoliageCanopyTexture,
  createGrassTurfTextures,
  createHazardStripeTexture,
  createIntersectionApronTextures,
  createMedianCurbTexture,
  createParkingBayTexture,
  createSecondaryRoadTexture,
  createSignboardTexture,
  createTreeBarkTexture,
  createWaterTextures,
  createZebraTexture,
} from './textures';
import {
  computeLandmarkIllumination,
  getPetalCarpetColorHex,
  perturbOrganicCanopyGeometry,
} from './foliage';
import { computeBuildingEmissiveParams, getAsphaltPbrParams } from './materials';
import {
  CITY_BUILDINGS,
  PRIMARY_AVENUES,
  SECONDARY_STREETS,
  STREET_LABELS,
  isSecondarySegmentAllowed,
  isSpecialParkZone,
} from './cityLayout';
import { AVENUE_COORDS, getFlyoverElevationAt, isOnDrivableRoad } from './rules';
import {
  buildChinnaswamyStadium,
  buildChurchStreetPromenade,
  buildCubbonParkLandmarks,
  buildIskconTempleComplex,
  buildKempegowdaBusStation,
  buildKrMarketPlaza,
  buildLalbaghGlassHouse,
  buildMgRoadSkylineMarkers,
  buildVidhanaSoudhaMonument,
} from './landmarks';
import { createTrafficVehicle } from './vehicles';
import type {
  DynamicTrafficSummary,
  MinimapSignalDot,
  MissionConfig,
  WeatherMode,
} from './types';
import {
  computeAtmosphereState,
  createSkyDomeMaterial,
  syncSkyDomeMaterial,
  type AtmosphereState,
} from './atmosphere';

export interface CityHazard {
  type: 'speedbreaker' | 'pothole';
  x: number;
  z: number;
  width: number;
  length: number;
  cooldown: number;
}

export interface IntersectionSignal {
  ax: number;
  az: number;
  phaseOffset: number;
  nsGreen: boolean;
  nsAmber: boolean;
  ewGreen: boolean;
  ewAmber: boolean;
  nsLamps: { red: THREE.Mesh; amber: THREE.Mesh; green: THREE.Mesh }[];
  ewLamps: { red: THREE.Mesh; amber: THREE.Mesh; green: THREE.Mesh }[];
}

export interface BengaluruCityWorld {
  root: THREE.Group;
  sky: Sky;
  skyDome: THREE.Mesh;
  hazards: CityHazard[];
  signals: IntersectionSignal[];
  asphaltMaterials: THREE.MeshPhysicalMaterial[];
  rainStreaks: THREE.LineSegments;
  rainPositions: Float32Array;
  destBeaconGroup: THREE.Group;
  destRingMat: THREE.MeshBasicMaterial;
  parkingZoneGroup: THREE.Group;
  parkingZoneMat: THREE.MeshBasicMaterial;
  errandBeaconGroup: THREE.Group;
  detailGroup: THREE.Group;
  configureForMission: (mission: MissionConfig, shadowTex: THREE.Texture, anisotropy: number) => void;
  configureErrand: (errand: { x: number; z: number } | null) => void;
  setPerformanceMode: (enabled: boolean) => void;
  setWeather: (weather: WeatherMode) => void;
  setAtmosphere: (atmo: AtmosphereState) => void;
  update: (
    playerX: number,
    playerZ: number,
    elapsedTime: number,
    dt: number,
    weather: WeatherMode,
    trafficSummary?: DynamicTrafficSummary,
  ) => void;
  isSignalGreenFor: (ax: number, az: number, axis: 'NS' | 'EW') => boolean;
  getSignalDots: () => MinimapSignalDot[];
  dispose: () => void;
}

function buildMultiBranchTree(
  kind: 'rain-tree' | 'pink-tabebuia' | 'yellow-tabebuia',
  castShadow: boolean,
  foliageTex: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture },
  barkTex: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture },
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xb8a696,
    map: barkTex.map,
    normalMap: barkTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.92,
    metalness: 0.02,
  });

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 3.9, 8);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 1.95;
  trunk.castShadow = castShadow;
  g.add(trunk);

  const branchGeo = new THREE.CylinderGeometry(0.09, 0.18, 2.5, 6);
  for (let b = 0; b < 4; b++) {
    const ang = (b / 4) * Math.PI * 2 + 0.35;
    const branch = new THREE.Mesh(branchGeo, trunkMat);
    branch.position.set(Math.cos(ang) * 0.78, 3.85, Math.sin(ang) * 0.78);
    branch.rotation.z = -Math.cos(ang) * 0.56;
    branch.rotation.x = Math.sin(ang) * 0.56;
    g.add(branch);
  }

  const c1 =
    kind === 'pink-tabebuia' ? 0xdb2777 : kind === 'yellow-tabebuia' ? 0xeab308 : 0x1b4d22;
  const c2 =
    kind === 'pink-tabebuia' ? 0xf472b6 : kind === 'yellow-tabebuia' ? 0xfacc15 : 0x2f7332;

  const mat1 = new THREE.MeshStandardMaterial({
    color: c1,
    map: foliageTex.map,
    normalMap: foliageTex.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.86,
  });
  const mat2 = new THREE.MeshStandardMaterial({
    color: c2,
    map: foliageTex.map,
    normalMap: foliageTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.84,
  });

  const mainCrownGeo = perturbOrganicCanopyGeometry(
    new THREE.SphereGeometry(2.45, 14, 10),
    2.4,
    0.2,
    0.7,
  );
  const subCrownGeo = perturbOrganicCanopyGeometry(
    new THREE.SphereGeometry(1.55, 12, 8),
    7.2,
    0.22,
    0.74,
  );
  const leafCardGeo = new THREE.PlaneGeometry(3.8, 3.1);
  disposables.push(trunkGeo, branchGeo, trunkMat, mat1, mat2, mainCrownGeo, subCrownGeo, leafCardGeo);

  const mainCrown = new THREE.Mesh(mainCrownGeo, mat1);
  mainCrown.scale.set(1.36, 1.0, 1.36);
  mainCrown.position.y = 5.1;
  mainCrown.castShadow = castShadow;
  g.add(mainCrown);

  const offsets: Array<[number, number, number, number]> = [
    [-1.55, 4.75, 0.85, 1.08],
    [1.48, 4.85, -0.82, 1.04],
    [0.24, 5.45, 1.25, 0.96],
    [-0.42, 5.65, -1.05, 0.9],
  ];
  for (const [ox, oy, oz, sc] of offsets) {
    const sub = new THREE.Mesh(subCrownGeo, mat2);
    sub.scale.set(1.22 * sc, sc, 1.22 * sc);
    sub.position.set(ox, oy, oz);
    sub.castShadow = castShadow;
    g.add(sub);
  }

  // Crossed outer feathery foliage cards for organic dappled silhouettes
  for (let c = 0; c < 3; c++) {
    const card = new THREE.Mesh(leafCardGeo, mat2);
    card.position.set(0, 5.15, 0);
    card.rotation.set(0.28, (c / 3) * Math.PI, 0.14);
    card.castShadow = castShadow;
    g.add(card);
  }

  return g;
}

function buildMetroTrain(line: 'purple' | 'green'): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.52,
    clearcoat: 0.88,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: line === 'purple' ? 0x7e22ce : 0x16a34a,
    roughness: 0.35,
  });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.45,
  });
  const headlampMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 1.5,
  });

  // 3 articulated coaches aligned along X axis (MG Road Metro runs E-W)
  for (let c = -1; c <= 1; c++) {
    const coach = new THREE.Mesh(new THREE.BoxGeometry(12.5, 2.75, 2.7), bodyMat);
    coach.position.set(c * 13.2, 1.55, 0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(12.54, 0.44, 2.74), stripeMat);
    stripe.position.set(c * 13.2, 0.85, 0);
    const windows = new THREE.Mesh(new THREE.BoxGeometry(11.3, 0.88, 2.74), winMat);
    windows.position.set(c * 13.2, 1.85, 0);
    const roofAc = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.35, 1.7),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 }),
    );
    roofAc.position.set(c * 13.2, 3.05, 0);
    g.add(coach, stripe, windows, roofAc);
  }
  const frontLight = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.4, 1.8), headlampMat);
  frontLight.position.set(19.5, 1.1, 0);
  const rearLight = frontLight.clone();
  rearLight.position.set(-19.5, 1.1, 0);
  g.add(frontLight, rearLight);

  return g;
}

function buildMetroStation(
  stationNameEn: string,
  stationNameKn: string,
  anisotropy: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.68,
  });
  const roofMat = new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    roughness: 0.24,
    metalness: 0.45,
    clearcoat: 0.65,
    side: THREE.DoubleSide,
  });
  const purpleAccent = new THREE.MeshStandardMaterial({
    color: 0x7e22ce,
    emissive: 0x581c87,
    emissiveIntensity: 0.28,
    roughness: 0.36,
  });
  const glassWallMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.14,
    metalness: 0.3,
    transparent: true,
    opacity: 0.45,
  });
  const tactileMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.7 });
  disposables.push(frameMat, roofMat, purpleAccent, glassWallMat, tactileMat);

  // Concourse deck, tactile safety edges & vaulted corrugated steel barrel roof
  const platform = new THREE.Mesh(new THREE.BoxGeometry(46, 0.75, 9.6), frameMat);
  platform.position.set(0, 8.2, 0);
  const tactileEdgeF = new THREE.Mesh(new THREE.BoxGeometry(46, 0.08, 0.35), tactileMat);
  tactileEdgeF.position.set(0, 8.6, 4.4);
  const tactileEdgeB = tactileEdgeF.clone();
  tactileEdgeB.position.z = -4.4;

  const vaultedCanopy = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 6.8, 48, 12, 1, true, -Math.PI * 0.32, Math.PI * 0.64),
    roofMat,
  );
  vaultedCanopy.rotation.z = Math.PI / 2;
  vaultedCanopy.position.set(0, 10.6, 0);

  const fasciaF = new THREE.Mesh(new THREE.BoxGeometry(48.2, 0.75, 0.35), purpleAccent);
  fasciaF.position.set(0, 13.5, 5.4);
  const fasciaB = fasciaF.clone();
  fasciaB.position.z = -5.4;

  // Glazed concourse stairwell entry towers on ends
  for (const sx of [-20, 0, 20]) {
    for (const sz of [-4.6, 4.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 5.6, 8), frameMat);
      col.position.set(sx, 11.0, sz);
      g.add(col);
    }
  }
  const stairwellGlass = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.2, 3.6), glassWallMat);
  stairwellGlass.position.set(-18, 5.4, 7.2);
  g.add(stairwellGlass);

  const signTex = createSignboardTexture(
    stationNameKn,
    stationNameEn,
    '#581c87',
    '#ffffff',
    anisotropy,
    'NAMMA METRO · PURPLE LINE',
  );
  disposables.push(signTex);
  const signF = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 2.2),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  signF.position.set(0, 12.1, 5.55);
  const signB = signF.clone();
  signB.position.set(0, 12.1, -5.55);
  signB.rotation.y = Math.PI;

  g.add(platform, tactileEdgeF, tactileEdgeB, vaultedCanopy, fasciaF, fasciaB, signF, signB);
  return g;
}

function buildBmtcBusShelter(
  anisotropy: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.75,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 });

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.5, 0.16), steelMat);
  backWall.position.set(0, 1.35, -0.9);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.2, 2.4), roofMat);
  roof.position.set(0, 2.7, 0);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 0.6), benchMat);
  bench.position.set(0, 0.55, -0.4);

  const tex = createSignboardTexture('ಬಿ.ಎಂ.ಟಿ.ಸಿ ಬಸ್ ನಿಲ್ದಾಣ', 'BMTC BUS STOP', '#0369a1', '#ffffff', anisotropy);
  disposables.push(tex);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 0.85),
    new THREE.MeshBasicMaterial({ map: tex }),
  );
  board.position.set(0, 2.85, 1.22);
  g.add(backWall, roof, bench, board);
  return g;
}

// Hero composite buildings are batched via InstancedMesh below for 60 FPS across 300+ structures.

const sharedFlyoverDeckMat = new THREE.MeshStandardMaterial({
  color: 0x334155,
  roughness: 0.88,
  metalness: 0.04,
});
const sharedFlyoverStripeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
const sharedFlyoverUnitBox = new THREE.BoxGeometry(1, 1, 1);

function buildFlyoverRibbon(
  spanAxis: 'Z' | 'X',
  centerCoord: number,
  startAlong: number,
  endAlong: number,
  width: number,
  _asphaltMat: THREE.Material,
  concreteMat: THREE.Material,
  hazardMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const steps = 18;
  const len = endAlong - startAlong;
  const stepLen = len / steps;

  const deckInst = new THREE.InstancedMesh(sharedFlyoverUnitBox, sharedFlyoverDeckMat, steps);
  const stripeInst = new THREE.InstancedMesh(sharedFlyoverUnitBox, sharedFlyoverStripeMat, steps);
  const railInst = new THREE.InstancedMesh(sharedFlyoverUnitBox, concreteMat, steps * 2);
  const capInst = new THREE.InstancedMesh(sharedFlyoverUnitBox, hazardMat, steps * 2);

  const dummy = new THREE.Object3D();
  const setTransform = (
    inst: THREE.InstancedMesh,
    idx: number,
    px: number,
    py: number,
    pz: number,
    sx: number,
    sy: number,
    sz: number,
    slope: number,
  ) => {
    if (spanAxis === 'Z') {
      dummy.rotation.order = 'XYZ';
      dummy.rotation.set(-slope, 0, 0);
      dummy.position.set(px, py, pz);
    } else {
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(-slope, Math.PI / 2, 0);
      dummy.position.set(pz, py, px);
    }
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  };

  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const y0 = Math.sin(t0 * Math.PI) * 5.8;
    const y1 = Math.sin(t1 * Math.PI) * 5.8;
    const yMid = (y0 + y1) * 0.5;
    const dy = y1 - y0;
    const slope = Math.atan2(dy, stepLen);
    const segHyp = Math.hypot(stepLen, dy) + 0.14;
    const alongMid = startAlong + (i + 0.5) * stepLen;

    setTransform(deckInst, i, centerCoord, yMid - 0.2, alongMid, width, 0.45, segHyp, slope);
    setTransform(
      stripeInst,
      i,
      centerCoord,
      yMid + 0.035,
      alongMid,
      0.24,
      0.04,
      segHyp * 0.62,
      slope,
    );
    setTransform(
      railInst,
      i * 2,
      centerCoord - width * 0.5 + 0.18,
      yMid + 0.36,
      alongMid,
      0.36,
      0.76,
      segHyp,
      slope,
    );
    setTransform(
      railInst,
      i * 2 + 1,
      centerCoord + width * 0.5 - 0.18,
      yMid + 0.36,
      alongMid,
      0.36,
      0.76,
      segHyp,
      slope,
    );
    setTransform(
      capInst,
      i * 2,
      centerCoord - width * 0.5 + 0.18,
      yMid + 0.8,
      alongMid,
      0.38,
      0.12,
      segHyp,
      slope,
    );
    setTransform(
      capInst,
      i * 2 + 1,
      centerCoord + width * 0.5 - 0.18,
      yMid + 0.8,
      alongMid,
      0.38,
      0.12,
      segHyp,
      slope,
    );

    // Concrete piers ONLY outside lower cross-street intersections!
    const nearCrossStreet = AVENUE_COORDS.some((c) => Math.abs(alongMid - c) < 16);
    if (yMid > 1.8 && i % 3 === 1 && !nearCrossStreet) {
      const pier = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.85, yMid - 0.3, 10),
        concreteMat,
      );
      if (spanAxis === 'Z') {
        pier.position.set(centerCoord, (yMid - 0.3) * 0.5, alongMid);
      } else {
        pier.position.set(alongMid, (yMid - 0.3) * 0.5, centerCoord);
      }
      g.add(pier);
    }
  }

  deckInst.computeBoundingSphere();
  stripeInst.computeBoundingSphere();
  railInst.computeBoundingSphere();
  capInst.computeBoundingSphere();
  g.add(deckInst, stripeInst, railInst, capInst);
  return g;
}

function buildJerseyBarrierGeometry(length: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.32, 0);
  shape.lineTo(0.32, 0);
  shape.lineTo(0.24, 0.22);
  shape.lineTo(0.11, 0.78);
  shape.lineTo(-0.11, 0.78);
  shape.lineTo(-0.24, 0.22);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -length * 0.5);
  return geo;
}

export function createBengaluruWorld(
  anisotropy: number,
  isSoftwareGl: boolean,
  shadowTex?: THREE.Texture,
): BengaluruCityWorld {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const effectiveShadowTex = shadowTex ?? createContactShadowTexture();
  if (!shadowTex) disposables.push(effectiveShadowTex);

  // Atmospheric Procedural Sky Dome (Sky.js + clouds) & Night/Rain Shader Dome
  const sky = new Sky();
  sky.scale.setScalar(4500);
  sky.frustumCulled = false;
  // Calibrate Preetham HDR radiance scale (0.04 -> 0.015) so daytime skies stay rich cobalt/azure
  // below the HDR bloom threshold instead of clipping into whiteout bloom.
  const skyMat = sky.material as THREE.ShaderMaterial;
  skyMat.fragmentShader = skyMat.fragmentShader.replaceAll('* 0.04', '* 0.0115');
  skyMat.needsUpdate = true;
  const skyUniforms = skyMat.uniforms;
  skyUniforms['turbidity'].value = 6.8;
  skyUniforms['rayleigh'].value = 2.45;
  skyUniforms['mieCoefficient'].value = 0.011;
  skyUniforms['mieDirectionalG'].value = 0.88;
  skyUniforms['cloudScale'].value = 0.0002;
  skyUniforms['cloudSpeed'].value = 0.000018;
  skyUniforms['cloudCoverage'].value = 0.44;
  skyUniforms['cloudDensity'].value = 0.42;
  skyUniforms['cloudElevation'].value = 0.48;
  const sunVec = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 15.5);
  const theta = THREE.MathUtils.degToRad(128);
  sunVec.setFromSphericalCoords(1, phi, theta);
  skyUniforms['sunPosition'].value.copy(sunVec);
  root.add(sky);

  const skyDomeGeo = new THREE.SphereGeometry(4000, 32, 20);
  const skyDomeMat = createSkyDomeMaterial();
  const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDome.frustumCulled = false;
  skyDome.visible = false;
  root.add(skyDome);
  disposables.push(sky.geometry, sky.material, skyDomeGeo, skyDomeMat);

  const asphaltNS = createAsphaltTextures(anisotropy);
  asphaltNS.map.repeat.set(1, 52);
  asphaltNS.normalMap.repeat.set(1, 52);
  asphaltNS.dryRoughnessMap.repeat.set(1, 52);
  asphaltNS.wetRoughnessMap.repeat.set(1, 52);
  disposables.push(
    asphaltNS.map,
    asphaltNS.normalMap,
    asphaltNS.dryRoughnessMap,
    asphaltNS.wetRoughnessMap,
  );

  const apronTex = createIntersectionApronTextures(anisotropy);
  disposables.push(
    apronTex.map,
    apronTex.normalMap,
    apronTex.dryRoughnessMap,
    apronTex.wetRoughnessMap,
  );

  const drainSlab = createConcreteDrainSlabTexture(anisotropy);
  drainSlab.map.repeat.set(1, 220);
  drainSlab.normalMap.repeat.set(1, 220);
  drainSlab.roughnessMap.repeat.set(1, 220);
  disposables.push(drainSlab.map, drainSlab.normalMap, drainSlab.roughnessMap);

  const secRoadTex = createSecondaryRoadTexture(anisotropy);
  const hazardTex = createHazardStripeTexture(anisotropy);
  const curbTex = createBengaluruCurbTexture(anisotropy);
  curbTex.map.repeat.set(42, 1);
  curbTex.normalMap.repeat.set(42, 1);
  const medianCurbTex = createMedianCurbTexture(anisotropy);
  medianCurbTex.map.repeat.set(36, 1);
  medianCurbTex.normalMap.repeat.set(36, 1);
  const grassTex = createGrassTurfTextures(anisotropy);
  const zebraTex = createZebraTexture(anisotropy);
  const techTex = createBuildingFacadeTexture('techpark', anisotropy);
  const darshiniTex = createBuildingFacadeTexture('darshini', anisotropy);
  const aptTex = createBuildingFacadeTexture('apartment', anisotropy);
  const graniteTex = createBuildingFacadeTexture('granite', anisotropy);
  const heritageTex = createBuildingFacadeTexture('heritage', anisotropy);
  const commercialTex = createBuildingFacadeTexture('commercial', anisotropy);
  const waterTex = createWaterTextures(anisotropy);
  const parkingBayTex = createParkingBayTexture(anisotropy);
  const foliageTex = createFoliageCanopyTexture(anisotropy);
  const barkTex = createTreeBarkTexture(anisotropy);
  const blossomScatterTex = createBlossomScatterTexture(anisotropy);

  disposables.push(
    secRoadTex.map,
    secRoadTex.normalMap,
    secRoadTex.dryRoughnessMap,
    secRoadTex.wetRoughnessMap,
    hazardTex,
    curbTex.map,
    curbTex.normalMap,
    medianCurbTex.map,
    medianCurbTex.normalMap,
    grassTex.map,
    grassTex.normalMap,
    grassTex.roughnessMap,
    zebraTex,
    techTex.map,
    techTex.normalMap,
    techTex.emissiveMap,
    darshiniTex.map,
    darshiniTex.normalMap,
    darshiniTex.emissiveMap,
    aptTex.map,
    aptTex.normalMap,
    aptTex.emissiveMap,
    graniteTex.map,
    graniteTex.normalMap,
    graniteTex.emissiveMap,
    heritageTex.map,
    heritageTex.normalMap,
    heritageTex.emissiveMap,
    commercialTex.map,
    commercialTex.normalMap,
    commercialTex.emissiveMap,
    waterTex.map,
    waterTex.normalMap,
    parkingBayTex,
    foliageTex.map,
    foliageTex.normalMap,
    barkTex.map,
    barkTex.normalMap,
    blossomScatterTex,
  );

  const roadMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: asphaltNS.map,
    normalMap: asphaltNS.normalMap,
    normalScale: new THREE.Vector2(0.30, 0.30),
    roughnessMap: asphaltNS.dryRoughnessMap,
    roughness: 0.86,
    metalness: 0.04,
    clearcoat: 0.0,
    clearcoatRoughness: 0.14,
  });

  const secRoadMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: secRoadTex.map,
    normalMap: secRoadTex.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: secRoadTex.dryRoughnessMap,
    roughness: 0.85,
    metalness: 0.04,
    clearcoat: 0.0,
    clearcoatRoughness: 0.14,
  });

  const apronMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: apronTex.map,
    normalMap: apronTex.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: apronTex.dryRoughnessMap,
    roughness: 0.85,
    metalness: 0.05,
    clearcoat: 0.0,
    clearcoatRoughness: 0.14,
  });
  const asphaltMaterials = [roadMat, secRoadMat, apronMat];

  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: drainSlab.map,
    normalMap: drainSlab.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: drainSlab.roughnessMap,
    roughness: 0.88,
    metalness: 0.03,
  });

  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: hazardTex,
    roughness: 0.72,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.84,
    metalness: 0.06,
  });

  const techMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: techTex.map,
    normalMap: techTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    emissive: 0xffffff,
    emissiveMap: techTex.emissiveMap,
    emissiveIntensity: 0.14,
    roughness: 0.10,
    metalness: 0.85,
    clearcoat: 0.90,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });
  const darshiniMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: darshiniTex.map,
    normalMap: darshiniTex.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    emissive: 0xffffff,
    emissiveMap: darshiniTex.emissiveMap,
    emissiveIntensity: 0.22,
    roughness: 0.75,
  });
  const aptMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: aptTex.map,
    normalMap: aptTex.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    emissive: 0xffffff,
    emissiveMap: aptTex.emissiveMap,
    emissiveIntensity: 0.1,
    roughness: 0.82,
  });
  const commercialMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: commercialTex.map,
    normalMap: commercialTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    emissive: 0xffffff,
    emissiveMap: commercialTex.emissiveMap,
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.44,
    clearcoat: 0.55,
    envMapIntensity: 1.25,
  });
  const heritageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: heritageTex.map,
    normalMap: heritageTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    emissive: 0xf59e0b,
    emissiveMap: heritageTex.emissiveMap,
    emissiveIntensity: 0.12,
    roughness: 0.78,
  });

  // 1. Expanded Base Terrain + Cubbon Park + Lalbagh Botanical Greens (Textured Turf)
  const grassFieldTex = grassTex.map.clone();
  grassFieldTex.repeat.set(56, 56);
  grassFieldTex.needsUpdate = true;
  const grassFieldNormal = grassTex.normalMap.clone();
  grassFieldNormal.repeat.set(56, 56);
  grassFieldNormal.needsUpdate = true;
  const grassFieldRough = grassTex.roughnessMap.clone();
  grassFieldRough.repeat.set(56, 56);
  grassFieldRough.needsUpdate = true;
  disposables.push(grassFieldTex, grassFieldNormal, grassFieldRough);

  const terrainFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(1440, 1440),
    new THREE.MeshStandardMaterial({
      color: 0x9eb884,
      map: grassFieldTex,
      normalMap: grassFieldNormal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: grassFieldRough,
      roughness: 0.94,
    }),
  );
  terrainFloor.rotation.x = -Math.PI / 2;
  terrainFloor.position.y = -0.06;
  terrainFloor.receiveShadow = !isSoftwareGl;
  root.add(terrainFloor);

  const parkTurfMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: grassTex.map,
    normalMap: grassTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: grassTex.roughnessMap,
    roughness: 0.94,
  });

  const cubbonTurf = new THREE.Mesh(new THREE.PlaneGeometry(188, 188), parkTurfMat);
  cubbonTurf.rotation.x = -Math.PI / 2;
  cubbonTurf.position.set(-110, -0.02, -110);
  cubbonTurf.receiveShadow = !isSoftwareGl;
  root.add(cubbonTurf);

  const lalbaghTurf = new THREE.Mesh(new THREE.PlaneGeometry(188, 188), parkTurfMat);
  lalbaghTurf.rotation.x = -Math.PI / 2;
  lalbaghTurf.position.set(-330, -0.02, 110);
  lalbaghTurf.receiveShadow = !isSoftwareGl;
  root.add(lalbaghTurf);

  // Ulsoor Lake (Northeast of Trinity Circle: x=110, z=-110)
  const lakeBund = new THREE.Mesh(
    new THREE.BoxGeometry(156, 0.65, 156),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.88 }),
  );
  lakeBund.position.set(110, 0.08, -110);
  root.add(lakeBund);

  const lakeWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: waterTex.map,
    normalMap: waterTex.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.12,
    metalness: 0.22,
    clearcoat: 0.95,
    envMapIntensity: 1.35,
  });
  const lakeWater = new THREE.Mesh(new THREE.PlaneGeometry(144, 144), lakeWaterMat);
  lakeWater.rotation.x = -Math.PI / 2;
  lakeWater.position.set(110, 0.44, -110);
  root.add(lakeWater);

  const lakeIsland = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 19, 1.4, 20),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 }),
  );
  lakeIsland.position.set(110, 0.55, -110);
  root.add(lakeIsland);

  // 2. Interconnected 5x5 Bengaluru Arterial Grid (each 21m wide, 1140m long)
  const ROAD_LEN = 1140;
  const nsGeo = new THREE.PlaneGeometry(21, ROAD_LEN);
  nsGeo.rotateX(-Math.PI / 2);
  // Iconic Bengaluru Green-and-White & Black-and-Yellow Curbs along Ambedkar Veedhi & Major Avenues
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: curbTex.map,
    normalMap: curbTex.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.78,
  });
  const medianCurbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: medianCurbTex.map,
    normalMap: medianCurbTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.76,
  });
  for (const ax of AVENUE_COORDS) {
    const road = new THREE.Mesh(nsGeo, roadMat);
    road.position.set(ax, 0.0, 0);
    road.receiveShadow = !isSoftwareGl;
    root.add(road);

    for (const side of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, ROAD_LEN), sidewalkMat);
      walk.position.set(ax + side * 12.2, 0.1, 0);
      walk.receiveShadow = !isSoftwareGl;
      root.add(walk);
    }
  }
  // Crisp Green-and-White painted curbs lining Ambedkar Veedhi past Vidhana Soudha & Cubbon Park
  for (const curbSide of [-230.65, -209.35]) {
    const curbBlock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 186), curbMat);
    curbBlock.rotation.y = Math.PI;
    curbBlock.position.set(curbSide, 0.12, -110);
    root.add(curbBlock);
  }
  for (const mgCurbZ of [-10.65, 10.65]) {
    const mgCurb = new THREE.Mesh(new THREE.BoxGeometry(186, 0.24, 0.32), curbMat);
    mgCurb.position.set(-110, 0.12, mgCurbZ);
    root.add(mgCurb);
  }
  // Bengaluru Black-and-Yellow striped arterial median kerbstones along MG Road & Indiranagar (REF-18)
  for (const [mxStart, mxEnd] of [
    [-190, -34],
    [34, 190],
    [248, 412],
  ]) {
    const medKerbs = new THREE.Mesh(new THREE.BoxGeometry(mxEnd - mxStart, 0.2, 0.42), medianCurbMat);
    medKerbs.position.set((mxStart + mxEnd) * 0.5, 0.1, 0);
    medKerbs.receiveShadow = !isSoftwareGl;
    root.add(medKerbs);
  }

  const ewGeo = new THREE.PlaneGeometry(21, ROAD_LEN);
  ewGeo.rotateX(-Math.PI / 2);
  for (const az of AVENUE_COORDS) {
    const road = new THREE.Mesh(ewGeo, roadMat);
    road.rotation.y = Math.PI / 2;
    road.position.set(0, 0.004, az);
    road.receiveShadow = !isSoftwareGl;
    root.add(road);

    for (const side of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(ROAD_LEN, 0.2, 3.4), sidewalkMat);
      walk.position.set(0, 0.104, az + side * 12.2);
      walk.receiveShadow = !isSoftwareGl;
      root.add(walk);
    }
  }

  // 2B. Complete Bengaluru Secondary Neighborhood Streets (12m wide: Brigade Rd, Church St, 12th Main, 80ft Rd, Sampige Rd, HSR 27th Main)
  // Cleanly clipped outside Cubbon Park, Ulsoor Lake, Lalbagh, Vidhana Soudha & Flyover footprints!
  const secIntervals: Array<[number, number]> = [
    [-540, -454],
    [-426, -234],
    [-206, -14],
    [14, 206],
    [234, 426],
    [454, 540],
  ];
  const makeScaledPlane = (w: number, len: number): THREE.PlaneGeometry => {
    const g = new THREE.PlaneGeometry(w, len);
    g.rotateX(-Math.PI / 2);
    const uv = g.getAttribute('uv');
    const vScale = Math.max(1, len / 18);
    for (let i = 0; i < uv.count; i++) {
      uv.setY(i, uv.getY(i) * vScale);
    }
    return g;
  };
  const secApronGeo = new THREE.PlaneGeometry(13.2, 13.2);
  secApronGeo.rotateX(-Math.PI / 2);

  for (const sCoord of SECONDARY_STREETS) {
    for (const [aStart, aEnd] of secIntervals) {
      const mid = (aStart + aEnd) * 0.5;
      const len = aEnd - aStart;
      // NS Secondary Street
      if (isSecondarySegmentAllowed('NS', sCoord, mid)) {
        const geo = makeScaledPlane(12, len);
        const road = new THREE.Mesh(geo, secRoadMat);
        road.position.set(sCoord, 0.002, mid);
        road.receiveShadow = !isSoftwareGl;
        root.add(road);

        for (const side of [-1, 1]) {
          const walk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.18, len), sidewalkMat);
          walk.position.set(sCoord + side * 6.9, 0.09, mid);
          walk.receiveShadow = !isSoftwareGl;
          root.add(walk);
        }
      }
      // EW Secondary Street
      if (isSecondarySegmentAllowed('EW', sCoord, mid)) {
        const geo = makeScaledPlane(12, len);
        const road = new THREE.Mesh(geo, secRoadMat);
        road.rotation.y = Math.PI / 2;
        road.position.set(mid, 0.003, sCoord);
        road.receiveShadow = !isSoftwareGl;
        root.add(road);

        for (const side of [-1, 1]) {
          const walk = new THREE.Mesh(new THREE.BoxGeometry(len, 0.18, 1.8), sidewalkMat);
          walk.position.set(mid, 0.092, sCoord + side * 6.9);
          walk.receiveShadow = !isSoftwareGl;
          root.add(walk);
        }
      }
    }
  }

  // Secondary-to-secondary junction aprons (so cross markings don't clash)
  for (const sx of SECONDARY_STREETS) {
    for (const sz of SECONDARY_STREETS) {
      if (isSpecialParkZone(sx, sz)) continue;
      if (!isSecondarySegmentAllowed('NS', sx, sz)) continue;
      const apron = new THREE.Mesh(secApronGeo, apronMat);
      apron.position.set(sx, 0.011, sz);
      apron.receiveShadow = !isSoftwareGl;
      root.add(apron);
    }
  }

  // 3. 25 Signalized 4-Way Intersections + Zebra Crossings
  const apronGeo = new THREE.PlaneGeometry(23, 23);
  apronGeo.rotateX(-Math.PI / 2);
  const zebraGeo = new THREE.PlaneGeometry(18.5, 3.1);
  zebraGeo.rotateX(-Math.PI / 2);
  const zebraMat = new THREE.MeshStandardMaterial({
    map: zebraTex,
    transparent: true,
    roughness: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const signals: IntersectionSignal[] = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.65 });

  const sigPoleGeo = new THREE.CylinderGeometry(0.14, 0.18, 5.4, 8);
  const sigBoxGeo = new THREE.BoxGeometry(0.58, 1.55, 0.45);
  const sigLampGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const sigRedOnMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.2, roughness: 0.2 });
  const sigRedOffMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.1, roughness: 0.2 });
  const sigAmberOnMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 2.2, roughness: 0.2 });
  const sigAmberOffMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.1, roughness: 0.2 });
  const sigGreenOnMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.2, roughness: 0.2 });
  const sigGreenOffMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.1, roughness: 0.2 });
  disposables.push(
    sigPoleGeo,
    sigBoxGeo,
    sigLampGeo,
    sigRedOnMat,
    sigRedOffMat,
    sigAmberOnMat,
    sigAmberOffMat,
    sigGreenOnMat,
    sigGreenOffMat,
  );

  const totalSignalPosts = AVENUE_COORDS.length * AVENUE_COORDS.length * 4;
  const sigPoleInst = new THREE.InstancedMesh(sigPoleGeo, poleMat, totalSignalPosts);
  const sigBoxInst = new THREE.InstancedMesh(sigBoxGeo, housingMat, totalSignalPosts);
  const sigDummy = new THREE.Object3D();
  let sigPostIdx = 0;

  let sigIdx = 0;
  for (const ax of AVENUE_COORDS) {
    for (const az of AVENUE_COORDS) {
      const apron = new THREE.Mesh(apronGeo, apronMat);
      apron.position.set(ax, 0.012, az);
      apron.receiveShadow = !isSoftwareGl;
      root.add(apron);

      const zbN = new THREE.Mesh(zebraGeo, zebraMat);
      zbN.position.set(ax, 0.02, az - 13.5);
      const zbS = new THREE.Mesh(zebraGeo, zebraMat);
      zbS.position.set(ax, 0.02, az + 13.5);
      const zbW = new THREE.Mesh(zebraGeo, zebraMat);
      zbW.rotation.y = Math.PI / 2;
      zbW.position.set(ax - 13.5, 0.02, az);
      const zbE = new THREE.Mesh(zebraGeo, zebraMat);
      zbE.rotation.y = Math.PI / 2;
      zbE.position.set(ax + 13.5, 0.02, az);
      root.add(zbN, zbS, zbW, zbE);

      const nsLamps: IntersectionSignal['nsLamps'] = [];
      const ewLamps: IntersectionSignal['ewLamps'] = [];

      const corners: Array<{ x: number; z: number; axis: 'NS' | 'EW' }> = [
        { x: ax - 11.4, z: az - 11.4, axis: 'NS' },
        { x: ax + 11.4, z: az + 11.4, axis: 'NS' },
        { x: ax + 11.4, z: az - 11.4, axis: 'EW' },
        { x: ax - 11.4, z: az + 11.4, axis: 'EW' },
      ];
      for (const c of corners) {
        sigDummy.position.set(c.x, 2.7, c.z);
        sigDummy.rotation.set(0, 0, 0);
        sigDummy.updateMatrix();
        sigPoleInst.setMatrixAt(sigPostIdx, sigDummy.matrix);

        sigDummy.position.set(c.x, 4.9, c.z);
        sigDummy.rotation.set(0, c.axis === 'EW' ? Math.PI / 2 : 0, 0);
        sigDummy.updateMatrix();
        sigBoxInst.setMatrixAt(sigPostIdx, sigDummy.matrix);
        sigPostIdx += 1;

        const mkLamp = (offMat: THREE.MeshStandardMaterial, dy: number) => {
          const lamp = new THREE.Mesh(sigLampGeo, offMat);
          lamp.position.set(c.x, 4.9 + dy, c.z);
          root.add(lamp);
          return lamp;
        };
        const triplet = {
          red: mkLamp(sigRedOffMat, 0.42),
          amber: mkLamp(sigAmberOffMat, 0.0),
          green: mkLamp(sigGreenOffMat, -0.42),
        };
        if (c.axis === 'NS') nsLamps.push(triplet);
        else ewLamps.push(triplet);
      }

      signals.push({
        ax,
        az,
        phaseOffset: (sigIdx * 3.8) % 16,
        nsGreen: true,
        nsAmber: false,
        ewGreen: false,
        ewAmber: false,
        nsLamps,
        ewLamps,
      });
      sigIdx += 1;
    }
  }
  sigPoleInst.computeBoundingSphere();
  sigBoxInst.computeBoundingSphere();
  root.add(sigPoleInst, sigBoxInst);

  // 4. Trinity Circle (0, 0) & Hebbal NE Merging Loop (440, -440) Roundabouts
  for (const rb of [
    { x: 0, z: 0, accent: 0xfacc15 },
    { x: 440, z: -440, accent: 0x38bdf8 },
  ]) {
    const ringGeo = new THREE.RingGeometry(9.4, 28, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, apronMat);
    ring.position.set(rb.x, 0.015, rb.z);
    ring.receiveShadow = !isSoftwareGl;

    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(9.2, 9.6, 0.42, 28),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.88 }),
    );
    island.position.set(rb.x, 0.21, rb.z);

    const islandCurb = new THREE.Mesh(new THREE.TorusGeometry(9.3, 0.28, 8, 32), hazardMat);
    islandCurb.rotation.x = Math.PI / 2;
    islandCurb.position.set(rb.x, 0.24, rb.z);

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 1.3, 7.5, 8),
      new THREE.MeshStandardMaterial({ color: rb.accent, roughness: 0.35, metalness: 0.65 }),
    );
    spire.position.set(rb.x, 4.0, rb.z);
    root.add(ring, island, islandCurb, spire);
  }

  // 5. Three Elevated Flyovers matching getFlyoverElevationAt()
  root.add(
    buildFlyoverRibbon('Z', 0, 350, 530, 11.6, apronMat, concreteMat, hazardMat), // Silk Board
    buildFlyoverRibbon('X', -440, -90, 90, 11.6, apronMat, concreteMat, hazardMat), // Hebbal
    buildFlyoverRibbon('Z', 440, 130, 310, 11.6, apronMat, concreteMat, hazardMat), // ORR EcoSpace
  );

  // 6. Jersey Barriers (InstancedMesh), Streetlights (InstancedMesh) & Cat's-Eye Studs
  const jerseyGeo = buildJerseyBarrierGeometry(5.6);
  const jerseyPositions: Array<{ x: number; z: number; rotY: number }> = [];
  for (const ax of AVENUE_COORDS) {
    for (let z = -530; z <= 530; z += 18) {
      if (AVENUE_COORDS.some((c) => Math.abs(z - c) < 32)) continue;
      if (ax === 0 && z >= 340) continue; // clear for Silk Board flyover
      if (ax === 440 && z >= 120 && z <= 320) continue; // clear for EcoSpace flyover
      jerseyPositions.push({ x: ax, z, rotY: 0 });
    }
  }
  const jerseyMesh = new THREE.InstancedMesh(jerseyGeo, hazardMat, jerseyPositions.length);
  const jDummy = new THREE.Object3D();
  jerseyPositions.forEach((p, idx) => {
    jDummy.position.set(p.x, 0.01, p.z);
    jDummy.rotation.set(0, p.rotY, 0);
    jDummy.updateMatrix();
    jerseyMesh.setMatrixAt(idx, jDummy.matrix);
  });
  jerseyMesh.computeBoundingSphere();
  root.add(jerseyMesh);

  // Dual-arm Bengaluru Streetlight poles along main avenues + secondary streets (InstancedMesh)
  const lampPoleGeo = new THREE.CylinderGeometry(0.11, 0.16, 6.4, 6);
  const lampHeadGeo = new THREE.BoxGeometry(1.4, 0.18, 0.36);
  const lampCoords: Array<{ x: number; z: number; rotY: number }> = [];
  for (const ax of AVENUE_COORDS) {
    for (let z = -510; z <= 510; z += 44) {
      if (AVENUE_COORDS.some((c) => Math.abs(z - c) < 22)) continue;
      lampCoords.push({ x: ax + 11.8, z, rotY: 0 });
      lampCoords.push({ x: ax - 11.8, z, rotY: Math.PI });
    }
  }
  for (const sx of SECONDARY_STREETS) {
    for (let z = -490; z <= 490; z += 56) {
      if (AVENUE_COORDS.some((c) => Math.abs(z - c) < 24)) continue;
      if (SECONDARY_STREETS.some((c) => Math.abs(z - c) < 16)) continue;
      if (!isSecondarySegmentAllowed('NS', sx, z)) continue;
      lampCoords.push({ x: sx + 7.1, z, rotY: 0 });
    }
  }
  const poleInst = new THREE.InstancedMesh(lampPoleGeo, poleMat, lampCoords.length);
  const headInstMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.4,
  });
  disposables.push(headInstMat);
  const headInst = new THREE.InstancedMesh(lampHeadGeo, headInstMat, lampCoords.length);
  lampCoords.forEach((lc, idx) => {
    jDummy.position.set(lc.x, 3.2, lc.z);
    jDummy.rotation.set(0, lc.rotY, 0);
    jDummy.updateMatrix();
    poleInst.setMatrixAt(idx, jDummy.matrix);

    jDummy.position.set(lc.x + (lc.rotY === 0 ? -0.55 : 0.55), 6.35, lc.z);
    jDummy.updateMatrix();
    headInst.setMatrixAt(idx, jDummy.matrix);
  });
  poleInst.computeBoundingSphere();
  headInst.computeBoundingSphere();
  root.add(poleInst, headInst);

  // Reflective Cat's-Eye studs
  const catGeo = new THREE.BoxGeometry(0.18, 0.05, 0.24);
  const catMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const catPositions: Array<{ x: number; z: number }> = [];
  for (const ax of AVENUE_COORDS) {
    for (let z = -530; z <= 530; z += 20) {
      if (AVENUE_COORDS.some((c) => Math.abs(z - c) < 22)) continue;
      if (getFlyoverElevationAt(ax, z) > 0.2) continue;
      catPositions.push({ x: ax - 5.2, z });
      catPositions.push({ x: ax + 5.2, z });
    }
  }
  const catMesh = new THREE.InstancedMesh(catGeo, catMat, catPositions.length);
  catPositions.forEach((p, idx) => {
    jDummy.position.set(p.x, 0.025, p.z);
    jDummy.rotation.set(0, 0, 0);
    jDummy.updateMatrix();
    catMesh.setMatrixAt(idx, jDummy.matrix);
  });
  catMesh.computeBoundingSphere();
  root.add(catMesh);

  // 7. REAL-WORLD NAMMA METRO PURPLE LINE:
  // Underground beneath Vidhana Soudha (x=-278) & Cubbon Park!
  // Emerges from Concrete Underground Tunnel Portal at x = -155..-125 (z = -15.8),
  // then elevated viaduct east from x = -125 to x = +535 (zero intersection clipping).
  const metroPillarMat = concreteMat;
  for (let x = -112; x <= 525; x += 28) {
    // Never drop a pier inside an avenue intersection or Trinity Circle roundabout!
    const nearAv = AVENUE_COORDS.some((ax) => Math.abs(x - ax) < 16);
    const inTrinity = Math.hypot(x, -15.8) < 31;
    if (nearAv || inTrinity) continue;

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.98, 7.6, 10), metroPillarMat);
    pillar.position.set(x, 3.8, -15.8);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 5.4), metroPillarMat);
    cap.position.set(x, 7.6, -15.8);
    root.add(pillar, cap);
  }
  // Elevated Viaduct Deck strictly east of tunnel portal (-125 .. +535 = 660m, center = 205)
  const viaductDeck = new THREE.Mesh(new THREE.BoxGeometry(660, 1.05, 5.2), metroPillarMat);
  viaductDeck.position.set(205, 8.35, -15.8);
  root.add(viaductDeck);

  // Tunnel Transition Ramp & Underground Portal at x = -155..-125, z = -15.8
  const portalSlopeSteps = 10;
  for (let s = 0; s < portalSlopeSteps; s++) {
    const t0 = s / portalSlopeSteps;
    const t1 = (s + 1) / portalSlopeSteps;
    const xMid = -155 + (t0 + 0.5) * 30;
    const y0 = t0 * 8.35;
    const y1 = t1 * 8.35;
    const yMid = (y0 + y1) * 0.5;
    const slope = Math.atan2(y1 - y0, 3);
    const rampSeg = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 5.2), metroPillarMat);
    rampSeg.position.set(xMid, yMid, -15.8);
    rampSeg.rotation.z = slope;
    root.add(rampSeg);
  }
  // Concrete tunnel mouth arch at x = -156, z = -15.8 (inside Cubbon edge, clear of roads)
  const portalArchMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 });
  const portalBox = new THREE.Mesh(new THREE.BoxGeometry(6, 5.5, 6.8), portalArchMat);
  portalBox.position.set(-157, 2.75, -15.8);
  const tunnelVoid = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 4.0, 5.2),
    new THREE.MeshBasicMaterial({ color: 0x05070a }),
  );
  tunnelVoid.position.set(-154.2, 2.0, -15.8);
  const portalSignTex = createSignboardTexture(
    'ನಮ್ಮ ಮೆಟ್ರೋ ಸುರಂಗ',
    'UNDERGROUND TO VIDHANA SOUDHA',
    '#581c87',
    '#facc15',
    anisotropy,
  );
  disposables.push(portalSignTex);
  const portalSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 1.4),
    new THREE.MeshBasicMaterial({ map: portalSignTex }),
  );
  portalSign.position.set(-153.9, 4.7, -15.8);
  portalSign.rotation.y = Math.PI / 2;
  root.add(portalBox, tunnelVoid, portalSign);

  // Elevated Metro Stations: MG Road & Indiranagar
  const mgStation = buildMetroStation('MG ROAD METRO', 'ಎಂ.ಜಿ. ರೋಡ್ ಮೆಟ್ರೋ', anisotropy, disposables);
  mgStation.position.set(-62, 0, -15.8);
  const indiraStation = buildMetroStation(
    'INDIRANAGAR METRO',
    'ಇಂದಿರಾನಗರ ಮೆಟ್ರೋ',
    anisotropy,
    disposables,
  );
  indiraStation.position.set(282, 0, -15.8);
  root.add(mgStation, indiraStation);

  const purpleTrain = buildMetroTrain('purple');
  purpleTrain.position.set(45, 8.9, -15.8);
  const greenTrain = buildMetroTrain('green');
  greenTrain.position.set(340, 8.9, -15.8);
  root.add(purpleTrain, greenTrain);
  const metroTrains = [
    { group: purpleTrain, dir: 1 as 1 | -1, speed: 24 },
    { group: greenTrain, dir: -1 as 1 | -1, speed: 26 },
  ];

  // 8. Authentic Refined Procedural Bengaluru Landmarks
  const vidhanaMonument = buildVidhanaSoudhaMonument(
    graniteTex,
    grassTex,
    waterTex,
    anisotropy,
    disposables,
  );
  root.add(vidhanaMonument.group);

  const cubbonLandmarks = buildCubbonParkLandmarks(heritageTex, anisotropy, disposables);
  root.add(cubbonLandmarks);

  const mgSkyline = buildMgRoadSkylineMarkers(
    techMat,
    commercialMat,
    concreteMat,
    anisotropy,
    disposables,
  );
  root.add(mgSkyline.group);

  // Lalbagh Botanical Glass House (x=-330, z=110) (REF-14)
  const lalbaghGlass = buildLalbaghGlassHouse(graniteTex, anisotropy, disposables, isSoftwareGl);
  root.add(lalbaghGlass.group);

  // ISKCON Sri Radha Krishna Temple Hill (x=-385, z=-275) (REF-05)
  const iskconTemple = buildIskconTempleComplex(graniteTex, anisotropy, disposables, isSoftwareGl);
  root.add(iskconTemple.group);

  // Church Street & Udupi Aaradhya Fairy-Light Corners (REF-08, REF-17)
  const churchStreet = buildChurchStreetPromenade(anisotropy, disposables);
  root.add(churchStreet.group);

  // Kempegowda Bus Station (KBS / Majestic), M. Chinnaswamy Stadium & KR Market Heritage Plaza
  const kbsTerminal = buildKempegowdaBusStation(
    effectiveShadowTex,
    anisotropy,
    disposables,
    isSoftwareGl,
    apronTex,
    drainSlab,
  );
  root.add(kbsTerminal.group);
  root.add(buildChinnaswamyStadium(anisotropy, disposables));
  root.add(buildKrMarketPlaza(anisotropy, disposables, heritageTex, drainSlab));

  // Cubbon Park wrought-iron & stone fence (placed at z = -14.2 east of -202, clear of road!)
  const fenceStoneMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });
  const fenceIronMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.7 });
  const fenceXs: number[] = [];
  for (let x = -196; x <= -28; x += 14) fenceXs.push(x);
  const fencePostInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.6, 1.5, 0.6),
    fenceStoneMat,
    fenceXs.length,
  );
  const fenceRailInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(14, 0.85, 0.14),
    fenceIronMat,
    fenceXs.length,
  );
  const fenceDummy = new THREE.Object3D();
  fenceXs.forEach((fx, idx) => {
    fenceDummy.position.set(fx, 0.75, -14.2);
    fenceDummy.updateMatrix();
    fencePostInst.setMatrixAt(idx, fenceDummy.matrix);
    fenceDummy.position.set(fx + 7, 0.85, -14.2);
    fenceDummy.updateMatrix();
    fenceRailInst.setMatrixAt(idx, fenceDummy.matrix);
  });
  fencePostInst.computeBoundingSphere();
  fenceRailInst.computeBoundingSphere();
  root.add(fencePostInst, fenceRailInst);

  // BMTC Bus Shelters along major Bengaluru avenues
  const busShelters: Array<{ x: number; z: number; rotY: number }> = [
    { x: -206.5, z: -60, rotY: -Math.PI / 2 },
    { x: -65, z: 14.8, rotY: Math.PI },
    { x: 257, z: 14.8, rotY: Math.PI },
    { x: -426.5, z: -85, rotY: -Math.PI / 2 },
    { x: 426.5, z: -90, rotY: Math.PI / 2 },
  ];
  for (const bs of busShelters) {
    const sh = buildBmtcBusShelter(anisotropy, disposables);
    sh.position.set(bs.x, 0.2, bs.z);
    sh.rotation.y = bs.rotY;
    root.add(sh);
  }

  // 9. Complete Bengaluru Skyline (~300 Buildings: Kiosks, Darshinis, Apartments, Commercial & 68m Skyscrapers)
  // Batched via InstancedMesh by architectural style for razor-sharp shadows & 60 FPS performance!
  const darshiniSignTex = createSignboardTexture(
    'ನಮ್ಮ ದರ್ಶಿನಿ',
    'NAMMA DARSHINI TIFFIN',
    '#b45309',
    '#fef3c7',
    anisotropy,
    'IDLI · VADA · FILTER COFFEE',
  );
  disposables.push(darshiniSignTex);

  const bDummy = new THREE.Object3D();
  const bColor = new THREE.Color();
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

  const styleGroups: Array<{
    key: 'techpark' | 'commercial' | 'apartment' | 'darshini' | 'heritage';
    mat: THREE.Material;
  }> = [
    { key: 'techpark', mat: techMat },
    { key: 'commercial', mat: commercialMat },
    { key: 'apartment', mat: aptMat },
    { key: 'darshini', mat: darshiniMat },
    { key: 'heritage', mat: heritageMat },
  ];

  const cityInstBuildings = CITY_BUILDINGS.filter((b) => !b.isHeroModel);

  for (const sg of styleGroups) {
    const items = cityInstBuildings.filter((b) => b.style === sg.key);
    if (items.length === 0) continue;
    const inst = new THREE.InstancedMesh(unitBoxGeo, sg.mat, items.length);
    inst.castShadow = !isSoftwareGl;
    inst.receiveShadow = !isSoftwareGl;
    items.forEach((b, idx) => {
      const mainH = b.tier === 'skyscraper' || b.tier === 'high' ? b.h * 0.78 : b.h;
      bDummy.position.set(b.x, mainH * 0.5, b.z);
      bDummy.rotation.set(0, 0, 0);
      bDummy.scale.set(b.w, mainH, b.d);
      bDummy.updateMatrix();
      inst.setMatrixAt(idx, bDummy.matrix);
      bColor.setHex(b.colorHex);
      inst.setColorAt(idx, bColor);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  // Stepped Skyscraper & High-Rise Upper Crown Tiers (distinctive GTA-V skyline silhouettes)
  const tallBuildings = cityInstBuildings.filter(
    (b) => b.tier === 'skyscraper' || b.tier === 'high',
  );
  if (tallBuildings.length > 0) {
    const crownInst = new THREE.InstancedMesh(unitBoxGeo, techMat, tallBuildings.length);
    crownInst.castShadow = !isSoftwareGl;
    crownInst.receiveShadow = !isSoftwareGl;
    tallBuildings.forEach((b, idx) => {
      const lowerH = b.h * 0.78;
      const upperH = b.h * 0.22;
      bDummy.position.set(b.x, lowerH + upperH * 0.5, b.z);
      bDummy.rotation.set(0, 0, 0);
      bDummy.scale.set(b.w * 0.72, upperH, b.d * 0.72);
      bDummy.updateMatrix();
      crownInst.setMatrixAt(idx, bDummy.matrix);
      bColor.setHex(b.colorHex);
      crownInst.setColorAt(idx, bColor);
    });
    crownInst.instanceMatrix.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    crownInst.computeBoundingSphere();
    root.add(crownInst);
  }

  // Ground-floor Podiums on Techparks & Commercial Towers
  const podiumBuildings = cityInstBuildings.filter(
    (b) => b.style === 'techpark' || b.style === 'commercial',
  );
  if (podiumBuildings.length > 0) {
    const podInst = new THREE.InstancedMesh(unitBoxGeo, concreteMat, podiumBuildings.length);
    podInst.receiveShadow = !isSoftwareGl;
    podiumBuildings.forEach((b, idx) => {
      const podH = b.tier === 'kiosk' ? 0.6 : 3.2;
      bDummy.position.set(b.x, podH * 0.5, b.z);
      bDummy.rotation.set(0, 0, 0);
      bDummy.scale.set(b.w + 2.0, podH, b.d + 2.0);
      bDummy.updateMatrix();
      podInst.setMatrixAt(idx, bDummy.matrix);
    });
    podInst.computeBoundingSphere();
    root.add(podInst);
  }

  // Rooftop Parapet Cornices across all non-hero instanced buildings
  const parapetInst = new THREE.InstancedMesh(unitBoxGeo, concreteMat, cityInstBuildings.length);
  cityInstBuildings.forEach((b, idx) => {
    const scaleFactor = b.tier === 'skyscraper' || b.tier === 'high' ? 0.72 : 1.0;
    bDummy.position.set(b.x, b.h + 0.35, b.z);
    bDummy.rotation.set(0, 0, 0);
    bDummy.scale.set(b.w * scaleFactor + 0.5, 0.7, b.d * scaleFactor + 0.5);
    bDummy.updateMatrix();
    parapetInst.setMatrixAt(idx, bDummy.matrix);
  });
  parapetInst.computeBoundingSphere();
  root.add(parapetInst);

  // Iconic Bengaluru Blue Sintex Rooftop Water Tanks
  const sintexBuildings = cityInstBuildings.filter((b) => b.hasSintex);
  if (sintexBuildings.length > 0) {
    const sintexInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.95, 0.95, 1.8, 10),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42 }),
      sintexBuildings.length,
    );
    sintexBuildings.forEach((b, idx) => {
      bDummy.position.set(b.x + b.w * 0.22, b.h + 1.25, b.z + b.d * 0.18);
      bDummy.rotation.set(0, 0, 0);
      bDummy.scale.set(1, 1, 1);
      bDummy.updateMatrix();
      sintexInst.setMatrixAt(idx, bDummy.matrix);
    });
    sintexInst.computeBoundingSphere();
    root.add(sintexInst);
  }

  // Rooftop HVAC Chillers on High-Rises & Techparks
  const hvacBuildings = cityInstBuildings.filter((b) => b.hasHvac);
  if (hvacBuildings.length > 0) {
    const hvacInst = new THREE.InstancedMesh(unitBoxGeo, concreteMat, hvacBuildings.length);
    hvacBuildings.forEach((b, idx) => {
      const f = b.tier === 'skyscraper' || b.tier === 'high' ? 0.72 : 1.0;
      bDummy.position.set(b.x - b.w * 0.14 * f, b.h + 1.4, b.z - b.d * 0.14 * f);
      bDummy.rotation.set(0, 0, 0);
      bDummy.scale.set(b.w * 0.3 * f, 2.0, b.d * 0.3 * f);
      bDummy.updateMatrix();
      hvacInst.setMatrixAt(idx, bDummy.matrix);
    });
    hvacInst.computeBoundingSphere();
    root.add(hvacInst);
  }

  // Ground-Floor Colorful Shopfront Awnings on Darshinis & Commercial Shops
  const awningBuildings = cityInstBuildings.filter((b) => b.hasAwning);
  if (awningBuildings.length > 0) {
    const awningMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 });
    const awningInst = new THREE.InstancedMesh(unitBoxGeo, awningMat, awningBuildings.length);
    awningBuildings.forEach((b, idx) => {
      bDummy.position.set(b.x, Math.min(3.5, b.h * 0.62), b.z - b.d * 0.5 - 1.0);
      bDummy.rotation.set(0.22, 0, 0);
      bDummy.scale.set(b.w * 0.88, 0.22, 2.1);
      bDummy.updateMatrix();
      awningInst.setMatrixAt(idx, bDummy.matrix);
      bColor.setHex(
        b.style === 'darshini'
          ? idx % 2 === 0
            ? 0xdc2626
            : 0xd97706
          : idx % 2 === 0
            ? 0x0f766e
            : 0x1d4ed8,
      );
      awningInst.setColorAt(idx, bColor);
    });
    awningInst.instanceMatrix.needsUpdate = true;
    if (awningInst.instanceColor) awningInst.instanceColor.needsUpdate = true;
    awningInst.computeBoundingSphere();
    root.add(awningInst);
  }

  // Skyscraper Antenna Spires + Red Aviation Warning Beacons
  const spireBuildings = cityInstBuildings.filter((b) => b.hasSpire);
  if (spireBuildings.length > 0) {
    const spireInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.12, 0.24, 6.5, 6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.25 }),
      spireBuildings.length,
    );
    const beaconInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.45, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      spireBuildings.length,
    );
    spireBuildings.forEach((b, idx) => {
      bDummy.position.set(b.x, b.h + 3.4, b.z);
      bDummy.rotation.set(0, 0, 0);
      bDummy.scale.set(1, 1, 1);
      bDummy.updateMatrix();
      spireInst.setMatrixAt(idx, bDummy.matrix);

      bDummy.position.set(b.x, b.h + 6.8, b.z);
      bDummy.updateMatrix();
      beaconInst.setMatrixAt(idx, bDummy.matrix);
    });
    spireInst.computeBoundingSphere();
    beaconInst.computeBoundingSphere();
    root.add(spireInst, beaconInst);
  }

  // Roadside Darshini Kannada/English Signboards on select corner Darshinis
  const signDarshinis = CITY_BUILDINGS.filter((b) => b.style === 'darshini').slice(0, 12);
  const darshiniSignMat = new THREE.MeshBasicMaterial({ map: darshiniSignTex });
  for (const b of signDarshinis) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(7.8, b.w * 0.82), 2.3), darshiniSignMat);
    sign.position.set(b.x, Math.min(4.8, b.h * 0.8), b.z - b.d * 0.5 - 0.16);
    sign.rotation.y = Math.PI;
    root.add(sign);
  }

  // Neighborhood Street-Name Signposts (Brigade Rd, Church St, 12th Main, 80ft Koramangala, Sampige Rd, HSR)
  for (const sl of STREET_LABELS.filter((s) => s.tier === 'secondary')) {
    const signTex = createSignboardTexture(
      'ಬೆಂಗಳೂರು ರಸ್ತೆ',
      sl.name.toUpperCase(),
      '#1e3a8a',
      '#ffffff',
      anisotropy,
    );
    disposables.push(signTex);
    const poleX = sl.orientation === 'NS' ? sl.x + 7.2 : sl.x;
    const poleZ = sl.orientation === 'NS' ? sl.z : sl.z + 7.2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.6, 6), poleMat);
    post.position.set(poleX, 1.8, poleZ);
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.9, 0.12),
      new THREE.MeshBasicMaterial({ map: signTex }),
    );
    plate.position.set(poleX, 3.3, poleZ);
    if (sl.orientation === 'NS') plate.rotation.y = Math.PI / 2;
    root.add(post, plate);
  }

  // 10. Rich Hero Trees + Instanced Garden City Canopy (180+ Rain Trees & Pink/Yellow Tabebuias)
  const heroTreeCoords: Array<{
    x: number;
    z: number;
    kind: 'rain-tree' | 'pink-tabebuia' | 'yellow-tabebuia';
  }> = [
    { x: -302, z: -124, kind: 'pink-tabebuia' },
    { x: -304, z: -24, kind: 'yellow-tabebuia' },
    { x: -240, z: -128, kind: 'rain-tree' },
    { x: -240, z: -20, kind: 'pink-tabebuia' },
    { x: -322, z: -72, kind: 'rain-tree' },
    { x: -42, z: -48, kind: 'rain-tree' },
    { x: -72, z: -38, kind: 'pink-tabebuia' },
    { x: -102, z: -55, kind: 'yellow-tabebuia' },
    { x: -162, z: -45, kind: 'rain-tree' },
    { x: 58, z: 16, kind: 'pink-tabebuia' },
    { x: 96, z: 16, kind: 'rain-tree' },
    { x: 145, z: 16, kind: 'yellow-tabebuia' },
    { x: 186, z: 16, kind: 'pink-tabebuia' },
    { x: 17, z: 482, kind: 'rain-tree' },
    { x: -17, z: 482, kind: 'pink-tabebuia' },
  ];
  for (const tc of heroTreeCoords) {
    const t = buildMultiBranchTree(tc.kind, !isSoftwareGl, foliageTex, barkTex, disposables);
    t.position.set(tc.x, 0, tc.z);
    root.add(t);
  }

  // Instanced Organic Urban Canopy across Cubbon Park, Lalbagh, Ulsoor Promenade & every Bengaluru boulevard
  const canopyPoints: Array<{ x: number; z: number; scale: number; hex: number }> = [];
  const canopyPalette = [0x265c29, 0x2f6d31, 0x3a7d34, 0xdb2777, 0xeab308, 0x235526];
  const tryAddTree = (tx: number, tz: number, seed: number) => {
    if (Math.abs(tx) > 535 || Math.abs(tz) > 535) return;
    if (PRIMARY_AVENUES.some((a) => Math.abs(tx - a) < 15.6 || Math.abs(tz - a) < 15.6)) return;
    if (SECONDARY_STREETS.some((s) => (Math.abs(tx - s) < 9.2 && isSecondarySegmentAllowed('NS', s, tz)) || (Math.abs(tz - s) < 9.2 && isSecondarySegmentAllowed('EW', s, tx)))) {
      return;
    }
    // Skip Ulsoor Lake water body, Vidhana Soudha, Attara Kacheri, KBS, Chinnaswamy, KR Market & ISKCON precincts
    if (tx > 30 && tx < 190 && tz > -190 && tz < -30 && Math.hypot(tx - 110, tz + 110) > 17) return;
    if (tx > -314 && tx < -232 && tz > -125 && tz < -20) return;
    if (tx > -208 && tx < -176 && tz > -108 && tz < -32) return;
    if (tx > -422 && tx < -322 && tz > -198 && tz < -22) return;
    if (tx > -88 && tx < -22 && tz > -308 && tz < -242) return;
    if (tx > -420 && tx < -340 && tz > 240 && tz < 314) return;
    if (tx > -420 && tx < -350 && tz > -310 && tz < -240) return;
    // Clear Lalbagh Glass House footprint
    if (Math.abs(tx + 330) < 28 && Math.abs(tz - 110) < 22) return;
    // Skip buildings
    if (CITY_BUILDINGS.some((b) => Math.abs(b.x - tx) < b.w * 0.5 + 3.2 && Math.abs(b.z - tz) < b.d * 0.5 + 3.2)) {
      return;
    }
    canopyPoints.push({
      x: tx,
      z: tz,
      scale: 0.85 + (seed % 5) * 0.14,
      hex: canopyPalette[seed % canopyPalette.length],
    });
  };

  let tSeed = 1;
  // Dense Cubbon Park & Lalbagh groves (clearing Attara Kacheri, Library, Bandstand & laterite trails)
  for (let gx = -192; gx <= -28; gx += 34) {
    for (let gz = -192; gz <= -28; gz += 34) {
      if (Math.abs(gx + 168) < 16 && Math.abs(gz + 76) < 28) continue; // Attara Kacheri High Court
      if (Math.abs(gx + 125) < 24 && Math.abs(gz + 112) < 18) continue; // State Central Library
      if (Math.hypot(gx + 62, gz + 152) < 14) continue; // Victorian Bandstand
      if (Math.abs(gz + 76) < 5.5 || Math.abs(gx + 125) < 5.5) continue; // Laterite trails
      tryAddTree(gx + ((tSeed * 7) % 11) - 5, gz + ((tSeed * 13) % 11) - 5, tSeed++);
    }
  }
  for (let gx = -410; gx <= -245; gx += 36) {
    for (let gz = 34; gz <= 194; gz += 36) {
      if (Math.abs(gx + 330) < 28 && Math.abs(gz - 110) < 22) continue; // clear for Glass House
      tryAddTree(gx + ((tSeed * 9) % 10) - 5, gz + ((tSeed * 5) % 10) - 5, tSeed++);
    }
  }
  // Avenue Boulevard Trees along every primary road
  for (const av of PRIMARY_AVENUES) {
    for (let along = -510; along <= 510; along += 64) {
      tryAddTree(av + 16.5, along + 12, tSeed++);
      tryAddTree(along - 12, av - 16.5, tSeed++);
    }
  }

  if (canopyPoints.length > 0) {
    const instTrunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 4.1, 7);
    const instTrunkMat = new THREE.MeshStandardMaterial({
      color: 0xb8a696,
      map: barkTex.map,
      normalMap: barkTex.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.92,
    });
    const instCrownGeo = perturbOrganicCanopyGeometry(
      new THREE.SphereGeometry(2.4, 14, 10),
      3.7,
      0.21,
      0.7,
    );
    const instSubCrownGeo = perturbOrganicCanopyGeometry(
      new THREE.SphereGeometry(1.68, 12, 8),
      9.4,
      0.22,
      0.74,
    );
    const instFoliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: foliageTex.map,
      normalMap: foliageTex.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.87,
    });
    const instCardGeo = new THREE.PlaneGeometry(4.4, 3.2);
    const petalDecalGeo = new THREE.PlaneGeometry(4.6, 4.6);
    petalDecalGeo.rotateX(-Math.PI / 2);
    const petalDecalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: blossomScatterTex,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      roughness: 0.92,
    });
    disposables.push(
      instTrunkGeo,
      instTrunkMat,
      instCrownGeo,
      instSubCrownGeo,
      instFoliageMat,
      instCardGeo,
      petalDecalGeo,
      petalDecalMat,
    );

    const tTrunkInst = new THREE.InstancedMesh(instTrunkGeo, instTrunkMat, canopyPoints.length);
    const tCrownInst = new THREE.InstancedMesh(instCrownGeo, instFoliageMat, canopyPoints.length);
    const tSubCrownInst = new THREE.InstancedMesh(instSubCrownGeo, instFoliageMat, canopyPoints.length);
    const tLeafCardInst = new THREE.InstancedMesh(instCardGeo, instFoliageMat, canopyPoints.length * 2);
    const tPetalInst = new THREE.InstancedMesh(petalDecalGeo, petalDecalMat, canopyPoints.length);
    tCrownInst.castShadow = !isSoftwareGl;
    tLeafCardInst.castShadow = !isSoftwareGl;

    canopyPoints.forEach((tp, idx) => {
      bDummy.position.set(tp.x, 2.0 * tp.scale, tp.z);
      bDummy.rotation.set(0, idx * 0.7, 0);
      bDummy.scale.set(tp.scale, tp.scale, tp.scale);
      bDummy.updateMatrix();
      tTrunkInst.setMatrixAt(idx, bDummy.matrix);

      bDummy.position.set(tp.x, 5.0 * tp.scale, tp.z);
      bDummy.rotation.set(0, idx * 0.9, 0);
      bDummy.scale.set(tp.scale * 1.32, tp.scale, tp.scale * 1.32);
      bDummy.updateMatrix();
      tCrownInst.setMatrixAt(idx, bDummy.matrix);
      bColor.setHex(tp.hex);
      tCrownInst.setColorAt(idx, bColor);

      bDummy.position.set(
        tp.x + Math.cos(idx * 1.7) * 1.2 * tp.scale,
        5.75 * tp.scale,
        tp.z + Math.sin(idx * 1.7) * 1.2 * tp.scale,
      );
      bDummy.rotation.set(0, idx * 1.3, 0);
      bDummy.scale.set(tp.scale * 1.15, tp.scale, tp.scale * 1.15);
      bDummy.updateMatrix();
      tSubCrownInst.setMatrixAt(idx, bDummy.matrix);
      bColor.setHex(tp.hex).offsetHSL(0.01, -0.04, 0.06);
      tSubCrownInst.setColorAt(idx, bColor);

      // 2 crossed alpha-tested outer leaf cluster cards for dappled shadow silhouette
      for (let c = 0; c < 2; c++) {
        bDummy.position.set(tp.x, 5.1 * tp.scale, tp.z);
        bDummy.rotation.set(0.24, idx * 0.8 + c * (Math.PI * 0.5), 0.12);
        bDummy.scale.set(tp.scale * 1.15, tp.scale * 1.1, tp.scale * 1.15);
        bDummy.updateMatrix();
        tLeafCardInst.setMatrixAt(idx * 2 + c, bDummy.matrix);
        bColor.setHex(tp.hex).offsetHSL(0.0, 0.02, 0.04);
        tLeafCardInst.setColorAt(idx * 2 + c, bColor);
      }

      // Fallen Tabebuia blossom / leaf scatter under each tree (REF-11, REF-18)
      bDummy.position.set(tp.x, 0.02, tp.z);
      bDummy.rotation.set(0, idx * 1.1, 0);
      bDummy.scale.set(tp.scale, 1, tp.scale);
      bDummy.updateMatrix();
      tPetalInst.setMatrixAt(idx, bDummy.matrix);
      bColor.setHex(getPetalCarpetColorHex(tp.hex));
      tPetalInst.setColorAt(idx, bColor);
    });
    tCrownInst.instanceMatrix.needsUpdate = true;
    tSubCrownInst.instanceMatrix.needsUpdate = true;
    tLeafCardInst.instanceMatrix.needsUpdate = true;
    tPetalInst.instanceMatrix.needsUpdate = true;
    if (tCrownInst.instanceColor) tCrownInst.instanceColor.needsUpdate = true;
    if (tSubCrownInst.instanceColor) tSubCrownInst.instanceColor.needsUpdate = true;
    if (tLeafCardInst.instanceColor) tLeafCardInst.instanceColor.needsUpdate = true;
    if (tPetalInst.instanceColor) tPetalInst.instanceColor.needsUpdate = true;
    tTrunkInst.computeBoundingSphere();
    tCrownInst.computeBoundingSphere();
    tSubCrownInst.computeBoundingSphere();
    tLeafCardInst.computeBoundingSphere();
    tPetalInst.computeBoundingSphere();
    root.add(tTrunkInst, tCrownInst, tSubCrownInst, tLeafCardInst, tPetalInst);
  }

  // 11. Overhead Kannada / English Highway Gantry Signboards
  const gantries = [
    {
      x: 0,
      z: 495,
      rotY: 0,
      k: 'ಸಿಲ್ಕ್ ಬೋರ್ಡ್ ಜಂಕ್ಷನ್',
      e: 'SILK BOARD FLYOVER',
      sub: 'KORAMANGALA · MG ROAD ↑',
      bg: '#14532d',
    },
    {
      x: -165,
      z: 0,
      rotY: Math.PI / 2,
      k: 'ವಿಧಾನ ಸೌಧ · ಕಬ್ಬನ್ ಪಾರ್ಕ್',
      e: 'VIDHANA SOUDHA · MG RD',
      sub: 'INDIRANAGAR · METRO ↑',
      bg: '#14532d',
    },
    {
      x: 165,
      z: 0,
      rotY: Math.PI / 2,
      k: 'ಇಂದಿರಾನಗರ ೧೦೦ ಅಡಿ ರಸ್ತೆ',
      e: 'INDIRANAGAR 100FT RD',
      sub: 'DARSHINI · PARKING BAY →',
      bg: '#1e3a8a',
    },
    {
      x: -140,
      z: -440,
      rotY: Math.PI / 2,
      k: 'ಹೆಬ್ಬಾಳ ಫ್ಲೈಓವರ್ · ವಿಮಾನ ನಿಲ್ದಾಣ',
      e: 'HEBBAL FLYOVER · AIRPORT',
      sub: 'ORR EXPRESS · MAX 100 KM/H',
      bg: '#14532d',
    },
    {
      x: 440,
      z: 55,
      rotY: 0,
      k: 'ಔಟರ್ ರಿಂಗ್ ರೋಡ್ · ಬೆಳ್ಳಂದೂರು',
      e: 'ORR IT CORRIDOR · ECOSPACE',
      sub: 'BELLANDUR · SILK BOARD ↓',
      bg: '#1e3a8a',
    },
  ];
  for (const gt of gantries) {
    const tex = createSignboardTexture(gt.k, gt.e, gt.bg, '#ffffff', anisotropy, gt.sub);
    disposables.push(tex);
    const gg = new THREE.Group();
    gg.position.set(gt.x, 0, gt.z);
    gg.rotation.y = gt.rotY;
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 8.75, 8), concreteMat);
    postL.position.set(-10.8, 4.375, 0);
    const postR = postL.clone();
    postR.position.x = 10.8;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.4, 0.4), concreteMat);
    beam.position.set(0, 8.65, 0);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(9.8, 3.2, 0.22),
      new THREE.MeshBasicMaterial({ map: tex }),
    );
    board.position.set(0, 6.85, 0);
    gg.add(postL, postR, beam, board);
    root.add(gg);
  }

  // 12. City-wide Road Hazards (Potholes & Speed Breakers placed away from spawn/parking)
  const hazards: CityHazard[] = [];
  const potholeMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const potholeCoords = [
    { x: -3.2, z: 182 },
    { x: 4.1, z: -96 },
    { x: -115, z: 4.0 },
    { x: 175, z: -3.8 },
    { x: 223.5, z: -125 },
    { x: 443.5, z: -260 },
    { x: -65, z: -436.5 },
    { x: -436.5, z: 165 },
  ];
  for (const ph of potholeCoords) {
    const patch = new THREE.Mesh(new THREE.CircleGeometry(0.95, 14), potholeMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(ph.x, 0.024, ph.z);
    root.add(patch);
    hazards.push({ type: 'pothole', x: ph.x, z: ph.z, width: 1.65, length: 1.65, cooldown: 0 });
  }

  const humpGeo = new THREE.CylinderGeometry(0.19, 0.25, 19.5, 8);
  humpGeo.rotateZ(Math.PI / 2);
  const humpCoords = [
    { x: 0, z: 148, rotY: 0 },
    { x: -72, z: 0, rotY: Math.PI / 2 },
    { x: 85, z: 0, rotY: Math.PI / 2 },
    { x: 220, z: 95, rotY: 0 },
    { x: -220, z: -135, rotY: 0 },
  ];
  for (const hm of humpCoords) {
    const hump = new THREE.Mesh(humpGeo, hazardMat);
    hump.rotation.y = hm.rotY;
    hump.position.set(hm.x, 0.04, hm.z);
    root.add(hump);
    hazards.push({
      type: 'speedbreaker',
      x: hm.x,
      z: hm.z,
      width: hm.rotY === 0 ? 19.5 : 1.0,
      length: hm.rotY === 0 ? 1.0 : 19.5,
      cooldown: 0,
    });
  }

  // 13. Destination Checkpoint Beacon + Indiranagar Parking Bay
  const destBeaconGroup = new THREE.Group();
  const destRingMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.4, 28), destRingMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  const beamCol = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.4, 18, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  beamCol.position.y = 9;
  destBeaconGroup.add(ring, beamCol);
  root.add(destBeaconGroup);

  const parkingZoneGroup = new THREE.Group();
  const parkingZoneMat = new THREE.MeshBasicMaterial({
    map: parkingBayTex,
    transparent: true,
    opacity: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const parkPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.8), parkingZoneMat);
  parkPlane.rotation.x = -Math.PI / 2;
  parkPlane.position.y = 0.03;
  parkingZoneGroup.add(parkPlane);

  const beaconConeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xfacc15,
    emissiveIntensity: 0.8,
  });
  for (const bx of [-1.6, 1.6]) {
    for (const bz of [-2.85, 2.85]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 8), beaconConeMat);
      cone.position.set(bx, 0.28, bz);
      parkingZoneGroup.add(cone);
    }
  }
  root.add(parkingZoneGroup);

  // 14. Volumetric Rain Streaks
  const RAIN_COUNT = 750;
  const rainPositions = new Float32Array(RAIN_COUNT * 6);
  for (let i = 0; i < RAIN_COUNT; i++) {
    const rx = (Math.random() - 0.5) * 60;
    const ry = Math.random() * 22;
    const rz = (Math.random() - 0.5) * 60;
    rainPositions[i * 6 + 0] = rx;
    rainPositions[i * 6 + 1] = ry;
    rainPositions[i * 6 + 2] = rz;
    rainPositions[i * 6 + 3] = rx - 0.16;
    rainPositions[i * 6 + 4] = ry - 1.35;
    rainPositions[i * 6 + 5] = rz - 0.12;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.45,
  });
  const rainStreaks = new THREE.LineSegments(rainGeo, rainMat);
  rainStreaks.visible = false;
  root.add(rainStreaks);

  // 14B. Zero-Lag Instanced Bengaluru Street Clutter (planters, bollards, BESCOM boxes, parked bikes/autos)
  const detailGroup = new THREE.Group();
  const planterGeo = new THREE.BoxGeometry(2.6, 0.52, 0.9);
  const planterMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.88 });
  const bollardGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.85, 6);
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const parkedGeo = new THREE.BoxGeometry(1.15, 1.25, 2.2);
  const parkedMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
  disposables.push(planterGeo, planterMat, bollardGeo, bollardMat, parkedGeo, parkedMat);

  const planterPts: Array<{ x: number; z: number; rotY: number }> = [];
  const bollardPts: Array<{ x: number; z: number }> = [];
  const parkedPts: Array<{ x: number; z: number; rotY: number; hex: number }> = [];
  const parkedPalette = [0x15803d, 0xfacc15, 0xdc2626, 0x0284c7, 0x475569];

  for (const ax of AVENUE_COORDS) {
    for (let along = -490; along <= 490; along += 58) {
      if (AVENUE_COORDS.some((c) => Math.abs(along - c) < 26)) continue;
      if (SECONDARY_STREETS.some((s) => Math.abs(along - s) < 15)) continue;
      if (isSpecialParkZone(ax + 12.8, along) || isOnDrivableRoad(ax + 12.8, along)) continue;
      planterPts.push({ x: ax + 13.0, z: along, rotY: Math.PI / 2 });
      bollardPts.push({ x: ax - 11.4, z: along + 6 });
      if ((Math.abs(ax + along) % 116) < 40) {
        parkedPts.push({
          x: ax + 11.9,
          z: along - 9,
          rotY: 0,
          hex: parkedPalette[Math.abs(ax + along) % parkedPalette.length],
        });
      }
    }
  }

  const dObj = new THREE.Object3D();
  const dCol = new THREE.Color();
  if (planterPts.length > 0) {
    const planterInst = new THREE.InstancedMesh(planterGeo, planterMat, planterPts.length);
    planterPts.forEach((pt, idx) => {
      dObj.position.set(pt.x, 0.44, pt.z);
      dObj.rotation.set(0, pt.rotY, 0);
      dObj.scale.set(1, 1, 1);
      dObj.updateMatrix();
      planterInst.setMatrixAt(idx, dObj.matrix);
    });
    planterInst.computeBoundingSphere();
    detailGroup.add(planterInst);
  }
  if (bollardPts.length > 0) {
    const bollardInst = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardPts.length);
    bollardPts.forEach((pt, idx) => {
      dObj.position.set(pt.x, 0.62, pt.z);
      dObj.rotation.set(0, 0, 0);
      dObj.scale.set(1, 1, 1);
      dObj.updateMatrix();
      bollardInst.setMatrixAt(idx, dObj.matrix);
    });
    bollardInst.computeBoundingSphere();
    detailGroup.add(bollardInst);
  }
  if (parkedPts.length > 0) {
    const parkedInst = new THREE.InstancedMesh(parkedGeo, parkedMat, parkedPts.length);
    parkedPts.forEach((pt, idx) => {
      dObj.position.set(pt.x, 0.82, pt.z);
      dObj.rotation.set(0, pt.rotY, 0);
      dObj.scale.set(1, 1, 1);
      dObj.updateMatrix();
      parkedInst.setMatrixAt(idx, dObj.matrix);
      dCol.setHex(pt.hex);
      parkedInst.setColorAt(idx, dCol);
    });
    parkedInst.computeBoundingSphere();
    if (parkedInst.instanceColor) parkedInst.instanceColor.needsUpdate = true;
    detailGroup.add(parkedInst);
  }
  root.add(detailGroup);

  // 14C. GTA-Style On-Foot Errand Beacon (Amber/Cyan Ring + Vertical Marker)
  const errandBeaconGroup = new THREE.Group();
  const errandRing = new THREE.Mesh(
    new THREE.RingGeometry(1.7, 2.35, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    }),
  );
  errandRing.rotation.x = -Math.PI / 2;
  errandRing.position.y = 0.24;
  const errandPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.35, 7.5, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  errandPillar.position.y = 3.9;
  errandBeaconGroup.add(errandRing, errandPillar);
  errandBeaconGroup.visible = false;
  root.add(errandBeaconGroup);

  let parkedCarFront: THREE.Group | null = null;
  let parkedCarRear: THREE.Group | null = null;
  let perfMode = false;
  const signalPrevCode = new Int8Array(signals.length).fill(-1);

  function configureForMission(
    mission: MissionConfig,
    mShadowTex: THREE.Texture,
    aniso: number,
  ): void {
    const destY = getFlyoverElevationAt(mission.destX, mission.destZ);
    if (mission.isParkingMission && mission.parkingSlot) {
      destBeaconGroup.visible = false;
      parkingZoneGroup.visible = true;
      parkingZoneGroup.position.set(mission.parkingSlot.x, 0, mission.parkingSlot.z);
      parkingZoneGroup.rotation.y = mission.parkingSlot.yaw;

      if (!parkedCarFront) {
        parkedCarFront = createTrafficVehicle('hatchback', mShadowTex, aniso).root;
        parkedCarRear = createTrafficVehicle('ai-auto', mShadowTex, aniso).root;
        root.add(parkedCarFront, parkedCarRear);
      }
      parkedCarFront.visible = true;
      parkedCarRear!.visible = true;
      parkedCarFront.position.set(mission.parkingSlot.x + 6.6, 0, mission.parkingSlot.z);
      parkedCarFront.rotation.y = mission.parkingSlot.yaw;
      parkedCarRear!.position.set(mission.parkingSlot.x - 6.3, 0, mission.parkingSlot.z);
      parkedCarRear!.rotation.y = mission.parkingSlot.yaw;
    } else {
      parkingZoneGroup.visible = false;
      if (parkedCarFront) parkedCarFront.visible = false;
      if (parkedCarRear) parkedCarRear.visible = false;
      destBeaconGroup.visible = !mission.isFreeRoam;
      destBeaconGroup.position.set(mission.destX, destY, mission.destZ);
    }
  }

  function configureErrand(errand: { x: number; z: number } | null): void {
    if (!errand) {
      errandBeaconGroup.visible = false;
      return;
    }
    errandBeaconGroup.visible = true;
    errandBeaconGroup.position.set(errand.x, getFlyoverElevationAt(errand.x, errand.z), errand.z);
  }

  function setPerformanceMode(enabled: boolean): void {
    perfMode = enabled;
    detailGroup.visible = !enabled;
  }

  let lastElapsedTime = 0;
  let currentHeadlightsOn = false;

  function setAtmosphere(atmo: AtmosphereState): void {
    currentHeadlightsOn = atmo.headlightsOn;
    const isRain = atmo.weather === 'rain';
    rainStreaks.visible = isRain;
    sky.visible = atmo.usePhysicalSky;
    skyDome.visible = !atmo.usePhysicalSky;

    if (atmo.usePhysicalSky) {
      skyUniforms['turbidity'].value = atmo.skyTurbidity;
      skyUniforms['rayleigh'].value = atmo.skyRayleigh;
      skyUniforms['mieCoefficient'].value = atmo.skyMie;
      skyUniforms['mieDirectionalG'].value = atmo.skyMieG;
      skyUniforms['cloudCoverage'].value = atmo.cloudOpacity;
      skyUniforms['cloudDensity'].value = 0.42;
      (skyUniforms['sunPosition'].value as THREE.Vector3).set(
        atmo.sunDir.x,
        atmo.sunDir.y,
        atmo.sunDir.z,
      );
    }
    syncSkyDomeMaterial(skyDomeMat, atmo, lastElapsedTime);

    headInstMat.emissiveIntensity = atmo.lampEmissiveIntensity;
    catMat.emissiveIntensity = atmo.lampsOn ? 1.55 : 0.75;

    const asphaltParams = getAsphaltPbrParams(atmo.weather);
    roadMat.color.setHex(asphaltParams.roadTintHex);
    roadMat.roughnessMap = isRain ? asphaltNS.wetRoughnessMap : asphaltNS.dryRoughnessMap;
    apronMat.color.setHex(asphaltParams.apronTintHex);
    apronMat.roughnessMap = isRain ? apronTex.wetRoughnessMap : apronTex.dryRoughnessMap;
    secRoadMat.color.setHex(asphaltParams.secRoadTintHex);
    secRoadMat.roughnessMap = isRain ? secRoadTex.wetRoughnessMap : secRoadTex.dryRoughnessMap;
    const nScale = isRain ? 0.09 : 0.30;
    for (const mat of asphaltMaterials) {
      mat.roughness = asphaltParams.roughness;
      mat.metalness = asphaltParams.metalness;
      mat.clearcoat = asphaltParams.clearcoat;
      mat.clearcoatRoughness = asphaltParams.clearcoatRoughness;
      mat.normalScale.set(nScale, nScale);
      mat.needsUpdate = true;
    }

    // Dynamic dusk/night illuminated skyscrapers, Darshini shopfronts, Vidhana tricolor, Lalbagh & ISKCON floods
    const em = computeBuildingEmissiveParams(atmo);
    techMat.emissiveIntensity = em.techIntensity;
    commercialMat.emissiveIntensity = em.commercialIntensity;
    aptMat.emissiveIntensity = em.residentialIntensity;
    darshiniMat.emissiveIntensity = em.commercialIntensity * 1.05;
    heritageMat.emissiveIntensity = em.graniteWarmthIntensity * 0.65;
    vidhanaMonument.graniteMat.emissiveIntensity = em.graniteWarmthIntensity * 0.55;
    vidhanaMonument.verandaGlowMat.emissiveIntensity = atmo.lampsOn ? 0.92 : 0.24;
    vidhanaMonument.globeMat.emissiveIntensity = atmo.lampsOn ? 2.1 : 0.65;

    const li = computeLandmarkIllumination(atmo);
    vidhanaMonument.wingAmberMat.emissiveIntensity = li.vidhanaWingAmber;
    vidhanaMonument.centerCyanMat.emissiveIntensity = li.vidhanaCenterCyan;
    vidhanaMonument.wingEmeraldMat.emissiveIntensity = li.vidhanaWingEmerald;
    lalbaghGlass.glassMat.emissiveIntensity = li.lalbaghGlassEmissive * 0.72;
    lalbaghGlass.innerGlowMat.emissiveIntensity = li.lalbaghInteriorLight;
    lalbaghGlass.lampMat.emissiveIntensity = atmo.lampsOn ? 1.85 : 0.45;
    iskconTemple.sanctumGoldMat.emissiveIntensity = li.templeSanctumGold;
    iskconTemple.cyanFloodMat.emissiveIntensity = li.templeCyanFlood * 0.38;
    churchStreet.fairyLightMat.emissiveIntensity = li.fairyCurtainIntensity;
  }

  function setWeather(weather: WeatherMode): void {
    setAtmosphere(computeAtmosphereState('golden-hour', weather));
  }

  function update(
    playerX: number,
    playerZ: number,
    elapsedTime: number,
    dt: number,
    weather: WeatherMode,
    trafficSummary?: DynamicTrafficSummary,
  ): void {
    lastElapsedTime = elapsedTime;
    if (sky.visible) {
      skyUniforms['time'].value = elapsedTime;
    }
    if (skyDome.visible) {
      skyDomeMat.uniforms.uTime.value = elapsedTime;
    }

    for (const h of hazards) {
      if (h.cooldown > 0) h.cooldown = Math.max(0, h.cooldown - dt);
    }

    // Ulsoor Lake + Vidhana Soudha fountains gentle shimmering ripple & skyline aviation beacons
    waterTex.map.offset.x = (elapsedTime * 0.015) % 1;
    waterTex.map.offset.y = (elapsedTime * 0.01) % 1;
    waterTex.normalMap.offset.x = (elapsedTime * -0.018) % 1;
    for (const disc of vidhanaMonument.fountainDiscs) {
      disc.rotation.z = elapsedTime * 0.35;
    }
    const beaconPulse = 0.65 + Math.max(0, Math.sin(elapsedTime * 3.1)) * 1.8;
    for (const bm of mgSkyline.beacons) {
      bm.emissiveIntensity = beaconPulse;
    }

    // Animate Kempegowda Bus Station (KBS) entering/boarding/departing buses
    kbsTerminal.update(elapsedTime, dt, playerX, playerZ, currentHeadlightsOn);

    // Cycle all 25 Bengaluru 4-way traffic signals (only mutate materials when phase flips!)
    const cycleLen =
      trafficSummary && trafficSummary.overallDensity > 0.68 ? 19.0 : 16.0;
    const nsGreenEnd = cycleLen * 0.42;
    const nsAmberEnd = cycleLen * 0.50;
    const ewGreenEnd = cycleLen * 0.92;

    for (let idx = 0; idx < signals.length; idx++) {
      const sig = signals[idx];
      const t = (elapsedTime + sig.phaseOffset) % cycleLen;
      sig.nsGreen = t < nsGreenEnd;
      sig.nsAmber = t >= nsGreenEnd && t < nsAmberEnd;
      sig.ewGreen = t >= nsAmberEnd && t < ewGreenEnd;
      sig.ewAmber = t >= ewGreenEnd;

      const code =
        (sig.nsGreen ? 1 : 0) |
        (sig.nsAmber ? 2 : 0) |
        (sig.ewGreen ? 4 : 0) |
        (sig.ewAmber ? 8 : 0);
      if (signalPrevCode[idx] === code) continue;
      signalPrevCode[idx] = code;

      const nsR = !sig.nsGreen && !sig.nsAmber;
      const ewR = !sig.ewGreen && !sig.ewAmber;

      for (const l of sig.nsLamps) {
        l.red.material = nsR ? sigRedOnMat : sigRedOffMat;
        l.amber.material = sig.nsAmber ? sigAmberOnMat : sigAmberOffMat;
        l.green.material = sig.nsGreen ? sigGreenOnMat : sigGreenOffMat;
      }
      for (const l of sig.ewLamps) {
        l.red.material = ewR ? sigRedOnMat : sigRedOffMat;
        l.amber.material = sig.ewAmber ? sigAmberOnMat : sigAmberOffMat;
        l.green.material = sig.ewGreen ? sigGreenOnMat : sigGreenOffMat;
      }
    }

    // Animate Namma Metro trains strictly between underground portal (-140) and Whitefield east end (+515)
    for (const train of metroTrains) {
      train.group.position.x += train.dir * train.speed * dt;
      if (train.group.position.x >= 515) {
        train.group.position.x = 515;
        train.dir = -1;
      } else if (train.group.position.x <= -140) {
        train.group.position.x = -140;
        train.dir = 1;
      }
      const tx = train.group.position.x;
      if (tx < -125) {
        const portalT = Math.max(0, Math.min(1, (-125 - tx) / 30));
        train.group.position.y = 8.9 - portalT * 7.8;
        train.group.rotation.z = -0.25;
      } else {
        train.group.position.y = 8.9;
        train.group.rotation.z = 0;
      }
    }

    if (destBeaconGroup.visible) {
      const s = 1 + Math.sin(elapsedTime * 4) * 0.08;
      destBeaconGroup.scale.set(s, 1, s);
    }
    if (errandBeaconGroup.visible) {
      const s = 1 + Math.sin(elapsedTime * 5) * 0.1;
      errandBeaconGroup.scale.set(s, 1, s);
    }

    if (weather === 'rain') {
      rainStreaks.position.set(playerX, 0, playerZ);
      const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const fall = 32 * dt;
      const activeCount = perfMode ? Math.floor(RAIN_COUNT * 0.5) : RAIN_COUNT;
      rainGeo.setDrawRange(0, activeCount * 2);
      for (let i = 0; i < activeCount; i++) {
        let y0 = rainPositions[i * 6 + 1] - fall;
        if (y0 < 0.8) y0 += 21;
        rainPositions[i * 6 + 1] = y0;
        rainPositions[i * 6 + 4] = y0 - 1.35;
      }
      posAttr.needsUpdate = true;
    }
  }

  function isSignalGreenFor(ax: number, az: number, axis: 'NS' | 'EW'): boolean {
    for (const sig of signals) {
      if (sig.ax === ax && sig.az === az) {
        return axis === 'NS' ? sig.nsGreen : sig.ewGreen;
      }
    }
    return true;
  }

  function getSignalDots(): MinimapSignalDot[] {
    return signals.map((s) => ({ x: s.ax, z: s.az, nsGreen: s.nsGreen }));
  }

  function dispose(): void {
    for (const d of disposables) d.dispose();
  }

  return {
    root,
    sky,
    skyDome,
    hazards,
    signals,
    asphaltMaterials,
    rainStreaks,
    rainPositions,
    destBeaconGroup,
    destRingMat,
    parkingZoneGroup,
    parkingZoneMat,
    errandBeaconGroup,
    detailGroup,
    configureForMission,
    configureErrand,
    setPerformanceMode,
    setWeather,
    setAtmosphere,
    update,
    isSignalGreenFor,
    getSignalDots,
    dispose,
  };
}
