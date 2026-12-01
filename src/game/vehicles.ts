import * as THREE from 'three';
import { createBusRouteBoardTexture, createLicensePlateTexture } from './textures';
import { VEHICLES } from './rules';
import { computeVehicleLightVisualState, getTrafficLiverySpec } from './trafficVisuals';
import type { AtmosphereState } from './atmosphere';
import type { TrafficKind, VehicleId } from './types';

export type { TrafficKind };

export interface BuiltVehicle {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontPivots: THREE.Object3D[];
  leftIndicators: THREE.Mesh[];
  rightIndicators: THREE.Mesh[];
  brakeLights: THREE.Mesh[];
  headlightBeams: THREE.SpotLight[];
  headlightCones: THREE.Mesh[];
  exteriorGlass: THREE.Mesh[];
  cockpitGroup: THREE.Group;
  cockpitWheel: THREE.Object3D;
  wiperLeft: THREE.Object3D;
  wiperRight: THREE.Object3D;
  cockpitEyeOffset: THREE.Vector3;
  contactShadow: THREE.Mesh;
}

export interface BuiltTrafficVehicle {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  brakeLights: THREE.Mesh[];
  leftIndicators: THREE.Mesh[];
  rightIndicators: THREE.Mesh[];
  headlightCones: THREE.Mesh[];
  width: number;
  length: number;
}

export interface BuiltPlayerPedestrian {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
}

/**
 * Detailed alloy wheel with sculpted tire sidewall, 5-spoke metallic rim, and stationary brake caliper!
 */
function makeAlloyWheel(radius: number, width: number, caliperColor = 0xdc2626): {
  spinPivot: THREE.Group;
  wheelAssembly: THREE.Group;
} {
  const wheelAssembly = new THREE.Group();
  const spinPivot = new THREE.Group();
  wheelAssembly.add(spinPivot);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.9,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.75,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: caliperColor,
    roughness: 0.35,
    metalness: 0.5,
  });

  // Outer rubber tire
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  spinPivot.add(tire);

  // Outer alloy barrel lip
  const lipGeo = new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.015, 16);
  lipGeo.rotateZ(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, hubMat);
  spinPivot.add(lip);

  // 5-spoke metallic star
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.025, radius * 0.54, radius * 0.14),
      rimMat,
    );
    spoke.position.y = Math.cos(ang) * radius * 0.28;
    spoke.position.z = Math.sin(ang) * radius * 0.28;
    spoke.rotation.x = ang;
    spinPivot.add(spoke);
  }

  // Center lug cap
  const capGeo = new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width + 0.035, 10);
  capGeo.rotateZ(Math.PI / 2);
  spinPivot.add(new THREE.Mesh(capGeo, rimMat));

  // Stationary brake caliper mounted inside wheel hub
  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.55, radius * 0.42, radius * 0.34),
    caliperMat,
  );
  caliper.position.set(0, radius * 0.12, -radius * 0.32);
  wheelAssembly.add(caliper);

  return { spinPivot, wheelAssembly };
}

function addContactShadow(
  parent: THREE.Group,
  width: number,
  length: number,
  shadowTex: THREE.Texture,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const geo = new THREE.PlaneGeometry(width * 1.38, length * 1.24);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.02;
  parent.add(m);
  return m;
}

function makeLightMat(color: number, intensity = 0.4): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.2,
    metalness: 0.1,
  });
}

let cachedHeadlightBeamTex: THREE.CanvasTexture | null = null;
function getHeadlightBeamTexture(): THREE.CanvasTexture {
  if (cachedHeadlightBeamTex) return cachedHeadlightBeamTex;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  // ConeGeometry UV V=1 is apex (near headlamp), V=0 is open far base.
  // Fade smoothly to black at V=0 and very softly near apex so there is never a hard circular edge.
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#ffffff');
  grad.addColorStop(0.18, '#dcd6ba');
  grad.addColorStop(0.55, '#585446');
  grad.addColorStop(0.88, '#12110e');
  grad.addColorStop(1.0, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 128);
  cachedHeadlightBeamTex = new THREE.CanvasTexture(c);
  cachedHeadlightBeamTex.colorSpace = THREE.SRGBColorSpace;
  return cachedHeadlightBeamTex;
}

function getTrafficConeGeometry(): THREE.ConeGeometry {
  const geo = new THREE.ConeGeometry(0.76, 8.6, 12, 1, true);
  geo.rotateX(Math.PI / 2 - 0.06);
  geo.translate(0, -0.24, -4.3);
  return geo;
}

function makeHeadlightCone(sharedGeo?: THREE.ConeGeometry, sharedMat?: THREE.MeshBasicMaterial): THREE.Mesh {
  const geo = sharedGeo ?? (() => {
    const g = new THREE.ConeGeometry(0.82, 9.2, 16, 1, true);
    g.rotateX(Math.PI / 2 - 0.06);
    g.translate(0, -0.26, -4.6);
    return g;
  })();
  const mat = sharedMat ?? new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    map: getHeadlightBeamTexture(),
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(geo, mat);
  cone.visible = false;
  return cone;
}

/**
 * Extrudes a sculpted 2D side-profile (Z, Y) along X and centers it cleanly.
 */
function makeSculptedBodyGeometry(
  profilePoints: Array<[number, number]>,
  width: number,
  bevel = 0.06,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(profilePoints[0][0], profilePoints[0][1]);
  for (let i = 1; i < profilePoints.length; i++) {
    shape.lineTo(profilePoints[i][0], profilePoints[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    steps: 1,
  });
  // Shape was drawn in (x = -z_forward, y = up). Rotate so extrusion depth runs along X!
  geo.translate(0, 0, -(width - bevel * 2) * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildCockpitInterior(
  accentColor: number,
  isAuto: boolean,
): {
  cockpitGroup: THREE.Group;
  cockpitWheel: THREE.Object3D;
  wiperLeft: THREE.Object3D;
  wiperRight: THREE.Object3D;
} {
  const cockpitGroup = new THREE.Group();

  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x181c23,
    roughness: 0.8,
    metalness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.3,
    metalness: 0.45,
  });
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.65,
    metalness: 0.12,
  });

  const dash = new THREE.Mesh(new THREE.BoxGeometry(isAuto ? 1.12 : 1.48, 0.24, 0.38), dashMat);
  dash.position.set(0, 0.84, -0.72);
  cockpitGroup.add(dash);

  const driverX = isAuto ? 0 : 0.28;
  const cluster = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.11, 0.05),
    new THREE.MeshStandardMaterial({
      color: 0x090d16,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    }),
  );
  cluster.position.set(driverX, 0.99, -0.68);
  cockpitGroup.add(cluster);

  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.68, 0.07), pillarMat);
  leftPillar.position.set(isAuto ? -0.52 : -0.68, 1.24, -0.58);
  leftPillar.rotation.x = 0.38;
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.68, 0.07), pillarMat);
  rightPillar.position.set(isAuto ? 0.52 : 0.68, 1.24, -0.58);
  rightPillar.rotation.x = 0.38;
  const header = new THREE.Mesh(new THREE.BoxGeometry(isAuto ? 1.12 : 1.44, 0.07, 0.12), pillarMat);
  header.position.set(0, 1.54, -0.44);
  cockpitGroup.add(leftPillar, rightPillar, header);

  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(driverX, 0.95, -0.46);
  wheelPivot.rotation.x = -0.36;

  if (isAuto) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 10), trimMat);
    bar.rotation.z = Math.PI / 2;
    const gripL = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 10), pillarMat);
    gripL.rotation.z = Math.PI / 2;
    gripL.position.x = -0.24;
    const gripR = gripL.clone();
    gripR.position.x = 0.24;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.2, 10), pillarMat);
    stem.position.y = -0.1;
    wheelPivot.add(bar, gripL, gripR, stem);
  } else {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 10, 24), pillarMat);
    const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.032, 0.02), trimMat);
    const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.15, 0.02), trimMat);
    spokeV.position.y = -0.07;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.036, 12), dashMat);
    hub.rotation.x = Math.PI / 2;
    wheelPivot.add(rim, spokeH, spokeV, hub);
  }
  cockpitGroup.add(wheelPivot);

  const wiperMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.6 });
  const makeWiper = (xPos: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xPos, 0.87, -0.82);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.26, 0.015), wiperMat);
    arm.position.y = 0.13;
    pivot.add(arm);
    return pivot;
  };
  const wiperLeft = makeWiper(isAuto ? -0.22 : -0.26);
  const wiperRight = makeWiper(isAuto ? 0.16 : 0.22);
  cockpitGroup.add(wiperLeft, wiperRight);

  return { cockpitGroup, cockpitWheel: wheelPivot, wiperLeft, wiperRight };
}

function addPlatesAndMirrors(
  bodyGroup: THREE.Group,
  plateText: string,
  isCommercial: boolean,
  anisotropy: number,
  width: number,
  frontZ: number,
  rearZ: number,
  plateY: number,
  mirrorY: number,
  mirrorZ: number,
  paintMat: THREE.Material,
): void {
  const plateTex = createLicensePlateTexture(plateText, isCommercial, anisotropy);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35, metalness: 0.1 });
  const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.03), plateMat);
  fPlate.position.set(0, plateY, frontZ);
  const rPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.03), plateMat);
  rPlate.position.set(0, plateY + 0.04, rearZ);
  bodyGroup.add(fPlate, rPlate);

  // Articulated Side Mirrors
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.05), paintMat);
    arm.position.set(side * (width * 0.5 + 0.02), mirrorY, mirrorZ);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.08), paintMat);
    housing.position.set(side * (width * 0.5 + 0.09), mirrorY + 0.01, mirrorZ);
    bodyGroup.add(arm, housing);
  }
}

export function createPlayerVehicle(
  id: VehicleId,
  shadowTex: THREE.Texture,
  isSoftwareGl: boolean,
  anisotropy = 4,
): BuiltVehicle {
  const spec = VEHICLES[id];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const wheels: THREE.Object3D[] = [];
  const frontPivots: THREE.Object3D[] = [];
  const leftIndicators: THREE.Mesh[] = [];
  const rightIndicators: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];
  const headlightBeams: THREE.SpotLight[] = [];
  const headlightCones: THREE.Mesh[] = [];
  const exteriorGlass: THREE.Mesh[] = [];

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: isSoftwareGl ? 0.52 : 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.92,
  });

  const blackTrimMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.85,
    metalness: 0.08,
  });

  let cockpitEyeOffset = new THREE.Vector3(0.28, 1.22, -0.02);
  let accentHex = 0xfacc15;
  let vehicleWidth = spec.width;
  let vehicleLength = spec.length;

  if (id === 'namma-auto') {
    cockpitEyeOffset = new THREE.Vector3(0, 1.24, -0.22);
    accentHex = 0xfacc15;

    const greenBody = new THREE.MeshPhysicalMaterial({
      color: 0x15803d,
      roughness: 0.24,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    });
    const yellowCanopy = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.62,
      metalness: 0.04,
    });

    // Sculpted Namma Auto body profile
    const autoGeo = makeSculptedBodyGeometry(
      [
        [-1.12, 0.28],
        [-1.18, 0.62],
        [-0.88, 0.86],
        [-0.45, 0.88],
        [-0.35, 0.52],
        [0.42, 0.52],
        [0.46, 0.96],
        [1.14, 0.94],
        [1.22, 0.42],
        [1.06, 0.28],
      ],
      1.32,
      0.05,
    );
    const body = new THREE.Mesh(autoGeo, greenBody);
    body.castShadow = true;
    bodyGroup.add(body);

    const yellowStripe = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, 0.86), yellowCanopy);
    yellowStripe.position.set(0, 0.86, 0.78);
    bodyGroup.add(yellowStripe);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.48, 0.05), glassMat);
    windshield.position.set(0, 1.15, -0.68);
    windshield.rotation.x = 0.26;
    bodyGroup.add(windshield);
    exteriorGlass.push(windshield);

    const canopyGeo = makeSculptedBodyGeometry(
      [
        [-0.78, 1.5],
        [-0.64, 1.68],
        [1.08, 1.66],
        [1.18, 1.48],
      ],
      1.34,
      0.04,
    );
    const canopy = new THREE.Mesh(canopyGeo, yellowCanopy);
    canopy.castShadow = true;
    bodyGroup.add(canopy);

    for (const sx of [-0.62, 0.62]) {
      const rearPost = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.72, 8), blackTrimMat);
      rearPost.position.set(sx, 1.24, 1.06);
      const midPost = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.72, 8), blackTrimMat);
      midPost.position.set(sx, 1.24, -0.2);
      bodyGroup.add(rearPost, midPost);
    }

    const frontPivot = new THREE.Group();
    frontPivot.position.set(0, 0.28, -1.04);
    const frontW = makeAlloyWheel(0.28, 0.18);
    frontPivot.add(frontW.wheelAssembly);
    wheels.push(frontW.spinPivot);
    frontPivots.push(frontPivot);
    root.add(frontPivot);

    for (const sx of [-0.66, 0.66]) {
      const rw = makeAlloyWheel(0.28, 0.18);
      rw.wheelAssembly.position.set(sx, 0.28, 0.78);
      wheels.push(rw.spinPivot);
      root.add(rw.wheelAssembly);
    }

    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.06, 14),
      makeLightMat(0xfef9c3, 1.5),
    );
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0.62, -1.19);
    const chromeRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.016, 8, 16), chromeMat);
    chromeRing.position.set(0, 0.62, -1.2);
    bodyGroup.add(head, chromeRing);

    const cone = makeHeadlightCone();
    cone.position.set(0, 0.62, -1.22);
    bodyGroup.add(cone);
    headlightCones.push(cone);

    const spare = makeAlloyWheel(0.24, 0.14);
    spare.wheelAssembly.rotation.y = Math.PI / 2;
    spare.wheelAssembly.position.set(0, 0.56, 1.24);
    bodyGroup.add(spare.wheelAssembly);

    addPlatesAndMirrors(
      bodyGroup,
      spec.plateNumber,
      spec.isCommercial,
      anisotropy,
      1.28,
      -1.2,
      1.26,
      0.38,
      1.18,
      -0.65,
      blackTrimMat,
    );

    for (const side of [-1, 1]) {
      const indFront = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.06), makeLightMat(0xf59e0b, 0.15));
      indFront.position.set(side * 0.42, 0.72, -1.16);
      const indRear = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.06), makeLightMat(0xf59e0b, 0.15));
      indRear.position.set(side * 0.56, 0.52, 1.23);
      const brake = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.06), makeLightMat(0xef4444, 0.4));
      brake.position.set(side * 0.4, 0.52, 1.23);
      bodyGroup.add(indFront, indRear, brake);
      brakeLights.push(brake);
      if (side < 0) leftIndicators.push(indFront, indRear);
      else rightIndicators.push(indFront, indRear);
    }
  } else {
    const isHatch = id === 'city-hatchback';
    const isCab = id === 'yellow-cab';
    const isSuv = id === 'bengaluru-suv';

    vehicleWidth = spec.width;
    vehicleLength = spec.length;
    cockpitEyeOffset = new THREE.Vector3(0.28, isSuv ? 1.38 : 1.22, -0.02);
    accentHex = isCab ? 0xeab308 : isSuv ? 0xd97706 : 0x38bdf8;

    const paintColor = isHatch ? 0xf8fafc : isCab ? 0xe2e8f0 : 0x334155;
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: paintColor,
      roughness: 0.16,
      metalness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });

    // Sculpted side-profile chassis (hood + sloped A-pillar + roof + fastback/trunk)
    const halfL = vehicleLength * 0.5;
    const hoodY = isSuv ? 0.96 : 0.78;
    const roofY = isSuv ? 1.66 : 1.42;
    const sillY = isSuv ? 0.34 : 0.24;

    const bodyProfile: Array<[number, number]> = isHatch
      ? [
          [-halfL, sillY],
          [-halfL - 0.04, hoodY - 0.14],
          [-halfL + 0.15, hoodY],
          [-0.9, hoodY + 0.05],
          [-0.28, roofY],
          [1.25, roofY - 0.02],
          [halfL - 0.18, hoodY + 0.12],
          [halfL, hoodY - 0.12],
          [halfL - 0.06, sillY],
        ]
      : isCab
        ? [
            [-halfL, sillY],
            [-halfL - 0.05, hoodY - 0.12],
            [-halfL + 0.2, hoodY],
            [-0.92, hoodY + 0.04],
            [-0.25, roofY],
            [0.92, roofY],
            [1.45, hoodY + 0.04],
            [halfL, hoodY - 0.02],
            [halfL - 0.05, sillY],
          ]
        : [
            [-halfL, sillY],
            [-halfL - 0.04, hoodY - 0.16],
            [-halfL + 0.18, hoodY + 0.04],
            [-0.95, hoodY + 0.08],
            [-0.22, roofY],
            [1.72, roofY - 0.02],
            [halfL, hoodY + 0.1],
            [halfL, sillY],
          ];

    const sculptedBody = new THREE.Mesh(
      makeSculptedBodyGeometry(bodyProfile, vehicleWidth - 0.06, 0.07),
      paintMat,
    );
    sculptedBody.castShadow = true;
    sculptedBody.receiveShadow = true;
    bodyGroup.add(sculptedBody);

    // Tinted side windows + sloped front windshield
    const cabinLen = isHatch ? 1.85 : isCab ? 1.75 : 2.35;
    const cabinZ = isHatch ? 0.42 : isCab ? 0.26 : 0.48;
    const winWrap = new THREE.Mesh(
      new THREE.BoxGeometry(vehicleWidth - 0.12, roofY - hoodY - 0.14, cabinLen),
      glassMat,
    );
    winWrap.position.set(0, (roofY + hoodY) * 0.5, cabinZ);
    bodyGroup.add(winWrap);

    const fWind = new THREE.Mesh(
      new THREE.BoxGeometry(vehicleWidth - 0.28, 0.58, 0.05),
      glassMat,
    );
    fWind.position.set(0, (roofY + hoodY) * 0.5 - 0.02, -0.62);
    fWind.rotation.x = 0.68;
    bodyGroup.add(fWind);
    exteriorGlass.push(winWrap, fWind);

    // Front & rear textured bumpers + chrome grille
    const fBumper = new THREE.Mesh(
      new THREE.BoxGeometry(vehicleWidth, 0.2, 0.2),
      blackTrimMat,
    );
    fBumper.position.set(0, sillY + 0.06, -halfL - 0.02);
    const rBumper = fBumper.clone();
    rBumper.position.z = halfL + 0.02;
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(vehicleWidth * 0.48, 0.17, 0.06),
      chromeMat,
    );
    grille.position.set(0, hoodY - 0.16, -halfL - 0.04);
    bodyGroup.add(fBumper, rBumper, grille);

    addPlatesAndMirrors(
      bodyGroup,
      spec.plateNumber,
      spec.isCommercial,
      anisotropy,
      vehicleWidth,
      -halfL - 0.12,
      halfL + 0.12,
      sillY + 0.06,
      hoodY + 0.1,
      -0.65,
      paintMat,
    );

    if (isCab) {
      const taxiTop = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.16, 0.26),
        makeLightMat(0xfde047, 0.75),
      );
      taxiTop.position.set(0, roofY + 0.08, 0.15);
      bodyGroup.add(taxiTop);
    }

    if (isSuv) {
      for (const sx of [-0.62, 0.62]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 2.2), chromeMat);
        rail.position.set(sx, roofY + 0.04, 0.45);
        bodyGroup.add(rail);
      }
    }

    const wheelR = isSuv ? 0.39 : 0.33;
    const wheelW = isSuv ? 0.26 : 0.21;
    const frontZ = -halfL * 0.64;
    const rearZ = halfL * 0.64;
    const trackX = vehicleWidth * 0.5 - 0.06;

    for (const sx of [-1, 1]) {
      const fp = new THREE.Group();
      fp.position.set(sx * trackX, wheelR, frontZ);
      const fw = makeAlloyWheel(wheelR, wheelW);
      fp.add(fw.wheelAssembly);
      wheels.push(fw.spinPivot);
      frontPivots.push(fp);
      root.add(fp);

      const rw = makeAlloyWheel(wheelR, wheelW);
      rw.wheelAssembly.position.set(sx * trackX, wheelR, rearZ);
      wheels.push(rw.spinPivot);
      root.add(rw.wheelAssembly);
    }

    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.11, 0.06),
        makeLightMat(0xfef9c3, 1.4),
      );
      hl.position.set(side * (vehicleWidth * 0.35), hoodY - 0.12, -halfL - 0.03);

      const indF = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.09, 0.06),
        makeLightMat(0xf59e0b, 0.15),
      );
      indF.position.set(side * (vehicleWidth * 0.45), hoodY - 0.12, -halfL - 0.03);

      const indR = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.12, 0.06),
        makeLightMat(0xf59e0b, 0.15),
      );
      indR.position.set(side * (vehicleWidth * 0.44), hoodY - 0.08, halfL + 0.03);

      const brk = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.12, 0.06),
        makeLightMat(0xef4444, 0.4),
      );
      brk.position.set(side * (vehicleWidth * 0.29), hoodY - 0.08, halfL + 0.03);

      const cone = makeHeadlightCone();
      cone.position.set(side * (vehicleWidth * 0.34), hoodY - 0.12, -halfL - 0.06);
      bodyGroup.add(hl, indF, indR, brk, cone);
      headlightCones.push(cone);
      brakeLights.push(brk);
      if (side < 0) leftIndicators.push(indF, indR);
      else rightIndicators.push(indF, indR);
    }
  }

  for (const side of [-0.5, 0.5]) {
    const spot = new THREE.SpotLight(0xfffbeb, 0, 44, Math.PI / 4.5, 0.48, 1.3);
    spot.position.set(side, 0.72, -vehicleLength * 0.5);
    spot.target.position.set(side * 1.4, 0.1, -vehicleLength * 0.5 - 18);
    bodyGroup.add(spot);
    bodyGroup.add(spot.target);
    headlightBeams.push(spot);
  }

  const cockpit = buildCockpitInterior(accentHex, id === 'namma-auto');
  cockpit.cockpitGroup.visible = false;
  bodyGroup.add(cockpit.cockpitGroup);

  const contactShadow = addContactShadow(root, vehicleWidth, vehicleLength, shadowTex);

  return {
    root,
    bodyGroup,
    wheels,
    frontPivots,
    leftIndicators,
    rightIndicators,
    brakeLights,
    headlightBeams,
    headlightCones,
    exteriorGlass,
    cockpitGroup: cockpit.cockpitGroup,
    cockpitWheel: cockpit.cockpitWheel,
    wiperLeft: cockpit.wiperLeft,
    wiperRight: cockpit.wiperRight,
    cockpitEyeOffset,
    contactShadow,
  };
}

export const TRAFFIC_LIGHT_MATS = {
  brakeOn: makeLightMat(0xef4444, 2.4),
  brakeOff: makeLightMat(0xef4444, 0.28),
  brakeNightIdle: makeLightMat(0xef4444, 0.92),
  indOn: makeLightMat(0xf59e0b, 2.4),
  indOff: makeLightMat(0xf59e0b, 0.12),
  headlamp: makeLightMat(0xfef9c3, 0.14),
  cone: new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    map: getHeadlightBeamTexture(),
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  }),
};

interface TrafficAssetCache {
  glassMat: THREE.MeshPhysicalMaterial;
  tireMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  darkTrimMat: THREE.MeshStandardMaterial;
  busBlueMat: THREE.MeshPhysicalMaterial;
  busWhiteMat: THREE.MeshStandardMaterial;
  busBellowsMat: THREE.MeshStandardMaterial;
  ksrtcRedMat: THREE.MeshPhysicalMaterial;
  ksrtcCreamMat: THREE.MeshStandardMaterial;
  vajraSkyMat: THREE.MeshPhysicalMaterial;
  routeBoardMats: {
    bmtc: THREE.MeshStandardMaterial;
    ksrtc: THREE.MeshStandardMaterial;
    vajra: THREE.MeshStandardMaterial;
  };
  autoGreenMat: THREE.MeshPhysicalMaterial;
  autoBlackMat: THREE.MeshPhysicalMaterial;
  autoYellowMat: THREE.MeshStandardMaterial;
  scootMats: THREE.MeshPhysicalMaterial[];
  deliveryBagMats: THREE.MeshStandardMaterial[];
  riderMat: THREE.MeshStandardMaterial;
  helmetMat: THREE.MeshStandardMaterial;
  hatchMats: THREE.MeshPhysicalMaterial[];
  cabSilverMat: THREE.MeshPhysicalMaterial;
  suvMats: THREE.MeshPhysicalMaterial[];
  policeWhiteMat: THREE.MeshPhysicalMaterial;
  policeBlueMat: THREE.MeshStandardMaterial;
  policeRedLightMat: THREE.MeshStandardMaterial;
  policeBlueLightMat: THREE.MeshStandardMaterial;
  tempoCabMat: THREE.MeshStandardMaterial;
  tempoBoxMat: THREE.MeshStandardMaterial;
  tankerBlueMat: THREE.MeshStandardMaterial;
  plateMatSuv: THREE.MeshStandardMaterial | null;
  plateMatHatch: THREE.MeshStandardMaterial | null;
  hatchBodyGeo: THREE.ExtrudeGeometry | null;
  suvBodyGeo: THREE.ExtrudeGeometry | null;
  tankerGeo: THREE.CylinderGeometry;
  coneGeo: THREE.ConeGeometry;
  tireGeos: Map<string, THREE.CylinderGeometry>;
  rimGeos: Map<string, THREE.CylinderGeometry>;
  boxGeos: Map<string, THREE.BoxGeometry>;
  helmetGeo: THREE.SphereGeometry;
}

let trafficCache: TrafficAssetCache | null = null;

export function syncTrafficVisualMaterials(
  atmo: Pick<AtmosphereState, 'headlightsOn' | 'timeOfDay' | 'weather'>,
): void {
  const lightState = computeVehicleLightVisualState(atmo);
  TRAFFIC_LIGHT_MATS.headlamp.emissiveIntensity = lightState.headlampEmissiveIntensity;
  TRAFFIC_LIGHT_MATS.brakeOn.emissiveIntensity = lightState.brakeOnEmissiveIntensity;
  TRAFFIC_LIGHT_MATS.brakeNightIdle.emissiveIntensity = lightState.brakeIdleEmissiveIntensity;
  TRAFFIC_LIGHT_MATS.brakeOff.emissiveIntensity = lightState.headlightsOn
    ? lightState.brakeIdleEmissiveIntensity
    : 0.28;
  TRAFFIC_LIGHT_MATS.cone.opacity = lightState.coneOpacity;

  if (trafficCache) {
    trafficCache.routeBoardMats.bmtc.emissiveIntensity = lightState.routeBoardEmissiveIntensity;
    trafficCache.routeBoardMats.ksrtc.emissiveIntensity = lightState.routeBoardEmissiveIntensity * 0.9;
    trafficCache.routeBoardMats.vajra.emissiveIntensity = lightState.routeBoardEmissiveIntensity * 1.05;
  }
}

function getTrafficCache(anisotropy = 4): TrafficAssetCache {
  if (trafficCache) return trafficCache;
  const tankerGeo = new THREE.CylinderGeometry(0.95, 0.95, 3.6, 14);
  tankerGeo.rotateX(Math.PI / 2);

  const bmtcSpec = getTrafficLiverySpec('bmtc-bus');
  const ksrtcSpec = getTrafficLiverySpec('ksrtc-bus');
  const vajraSpec = getTrafficLiverySpec('ac-vajra-bus');
  const autoSpec = getTrafficLiverySpec('ai-auto');
  const scootSpec = getTrafficLiverySpec('scooter');
  const hatchSpec = getTrafficLiverySpec('hatchback');
  const cabSpec = getTrafficLiverySpec('sedan-cab');
  const suvSpec = getTrafficLiverySpec('suv');
  const policeSpec = getTrafficLiverySpec('police-suv');

  const bmtcBoardTex = createBusRouteBoardTexture(
    '335E',
    'ಮೆಜೆಸ್ಟಿಕ್ - ವೈಟ್‌ಫೀಲ್ಡ್',
    'MAJESTIC - ITPL',
    '#0f172a',
    '#fbbf24',
    anisotropy,
  );
  const ksrtcBoardTex = createBusRouteBoardTexture(
    'KA-01',
    'ಬೆಂಗಳೂರು - ಮೈಸೂರು',
    'KEMPEGOWDA - MYSURU',
    '#1c1917',
    '#fde047',
    anisotropy,
  );
  const vajraBoardTex = createBusRouteBoardTexture(
    'KIA-9',
    'ಮೆಜೆಸ್ಟಿಕ್ - ವಿಮಾನ ನಿಲ್ದಾಣ',
    'VAYU VAJRA AIRPORT',
    '#082f49',
    '#38bdf8',
    anisotropy,
  );

  trafficCache = {
    glassMat: new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    }),
    tireMat: new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.88,
      metalness: 0.05,
    }),
    rimMat: new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      roughness: 0.22,
      metalness: 0.86,
    }),
    chromeMat: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.9,
    }),
    darkTrimMat: new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.82,
      metalness: 0.1,
    }),
    busBlueMat: new THREE.MeshPhysicalMaterial({
      color: bmtcSpec.primaryColors[0],
      roughness: bmtcSpec.roughness,
      metalness: bmtcSpec.metalness,
      clearcoat: bmtcSpec.clearcoat,
      clearcoatRoughness: bmtcSpec.clearcoatRoughness,
    }),
    busWhiteMat: new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.34,
      metalness: 0.14,
    }),
    busBellowsMat: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.88,
      metalness: 0.05,
    }),
    ksrtcRedMat: new THREE.MeshPhysicalMaterial({
      color: ksrtcSpec.primaryColors[0],
      roughness: ksrtcSpec.roughness,
      metalness: ksrtcSpec.metalness,
      clearcoat: ksrtcSpec.clearcoat,
      clearcoatRoughness: ksrtcSpec.clearcoatRoughness,
    }),
    ksrtcCreamMat: new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.4,
      metalness: 0.1,
    }),
    vajraSkyMat: new THREE.MeshPhysicalMaterial({
      color: vajraSpec.primaryColors[1],
      roughness: vajraSpec.roughness,
      metalness: vajraSpec.metalness,
      clearcoat: vajraSpec.clearcoat,
      clearcoatRoughness: vajraSpec.clearcoatRoughness,
    }),
    routeBoardMats: {
      bmtc: new THREE.MeshStandardMaterial({
        map: bmtcBoardTex,
        emissiveMap: bmtcBoardTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.72,
        roughness: 0.25,
      }),
      ksrtc: new THREE.MeshStandardMaterial({
        map: ksrtcBoardTex,
        emissiveMap: ksrtcBoardTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.65,
        roughness: 0.25,
      }),
      vajra: new THREE.MeshStandardMaterial({
        map: vajraBoardTex,
        emissiveMap: vajraBoardTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.8,
        roughness: 0.25,
      }),
    },
    autoGreenMat: new THREE.MeshPhysicalMaterial({
      color: autoSpec.primaryColors[0],
      roughness: autoSpec.roughness,
      metalness: autoSpec.metalness,
      clearcoat: autoSpec.clearcoat,
      clearcoatRoughness: autoSpec.clearcoatRoughness,
    }),
    autoBlackMat: new THREE.MeshPhysicalMaterial({
      color: autoSpec.primaryColors[1],
      roughness: autoSpec.roughness,
      metalness: autoSpec.metalness,
      clearcoat: autoSpec.clearcoat,
      clearcoatRoughness: autoSpec.clearcoatRoughness,
    }),
    autoYellowMat: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.52 }),
    scootMats: scootSpec.primaryColors.map(
      (color) =>
        new THREE.MeshPhysicalMaterial({
          color,
          roughness: scootSpec.roughness,
          metalness: scootSpec.metalness,
          clearcoat: scootSpec.clearcoat,
          clearcoatRoughness: scootSpec.clearcoatRoughness,
        }),
    ),
    deliveryBagMats: [
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5 }),
    ],
    riderMat: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 }),
    helmetMat: new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.2,
      metalness: 0.28,
    }),
    hatchMats: hatchSpec.primaryColors.map(
      (color) =>
        new THREE.MeshPhysicalMaterial({
          color,
          roughness: hatchSpec.roughness,
          metalness: hatchSpec.metalness,
          clearcoat: hatchSpec.clearcoat,
          clearcoatRoughness: hatchSpec.clearcoatRoughness,
        }),
    ),
    cabSilverMat: new THREE.MeshPhysicalMaterial({
      color: cabSpec.primaryColors[0],
      roughness: cabSpec.roughness,
      metalness: cabSpec.metalness,
      clearcoat: cabSpec.clearcoat,
      clearcoatRoughness: cabSpec.clearcoatRoughness,
    }),
    suvMats: suvSpec.primaryColors.map(
      (color) =>
        new THREE.MeshPhysicalMaterial({
          color,
          roughness: suvSpec.roughness,
          metalness: suvSpec.metalness,
          clearcoat: suvSpec.clearcoat,
          clearcoatRoughness: suvSpec.clearcoatRoughness,
        }),
    ),
    policeWhiteMat: new THREE.MeshPhysicalMaterial({
      color: policeSpec.primaryColors[0],
      roughness: policeSpec.roughness,
      metalness: policeSpec.metalness,
      clearcoat: policeSpec.clearcoat,
      clearcoatRoughness: policeSpec.clearcoatRoughness,
    }),
    policeBlueMat: new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.3,
      metalness: 0.28,
    }),
    policeRedLightMat: makeLightMat(0xef4444, 1.9),
    policeBlueLightMat: makeLightMat(0x3b82f6, 1.9),
    tempoCabMat: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.34,
      metalness: 0.18,
    }),
    tempoBoxMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 }),
    tankerBlueMat: new THREE.MeshStandardMaterial({
      color: 0x0369a1,
      roughness: 0.42,
      metalness: 0.28,
    }),
    plateMatSuv: null,
    plateMatHatch: null,
    hatchBodyGeo: null,
    suvBodyGeo: null,
    tankerGeo,
    coneGeo: getTrafficConeGeometry(),
    tireGeos: new Map(),
    rimGeos: new Map(),
    boxGeos: new Map(),
    helmetGeo: new THREE.SphereGeometry(0.19, 10, 8),
  };
  return trafficCache;
}

function getSharedBoxGeo(cache: TrafficAssetCache, w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `${w}:${h}:${d}`;
  let geo = cache.boxGeos.get(key);
  if (!geo) {
    geo = new THREE.BoxGeometry(w, h, d);
    cache.boxGeos.set(key, geo);
  }
  return geo;
}

function makeTrafficWheel(
  cache: TrafficAssetCache,
  radius: number,
  width: number,
): THREE.Group {
  const spinPivot = new THREE.Group();
  const key = `${radius}:${width}`;
  let tireGeo = cache.tireGeos.get(key);
  let rimGeo = cache.rimGeos.get(key);
  if (!tireGeo || !rimGeo) {
    tireGeo = new THREE.CylinderGeometry(radius, radius, width, 12);
    tireGeo.rotateZ(Math.PI / 2);
    rimGeo = new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, width + 0.02, 10);
    rimGeo.rotateZ(Math.PI / 2);
    cache.tireGeos.set(key, tireGeo);
    cache.rimGeos.set(key, rimGeo);
  }
  const tire = new THREE.Mesh(tireGeo, cache.tireMat);
  const rim = new THREE.Mesh(rimGeo, cache.rimMat);
  spinPivot.add(tire, rim);
  return spinPivot;
}

export function createTrafficVehicle(
  kind: TrafficKind,
  shadowTex: THREE.Texture,
  anisotropy = 4,
): BuiltTrafficVehicle {
  const cache = getTrafficCache(anisotropy);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const wheels: THREE.Object3D[] = [];
  const brakeLights: THREE.Mesh[] = [];
  const leftIndicators: THREE.Mesh[] = [];
  const rightIndicators: THREE.Mesh[] = [];
  const headlightCones: THREE.Mesh[] = [];

  let width = 1.8;
  let length = 3.8;

  if (kind === 'bmtc-bus') {
    // Articulated BMTC Volvo Bus (front coach + bellows + rear coach + bilingual LED board + headlamps)
    width = 2.48;
    length = 10.6;

    const frontLower = new THREE.Mesh(getSharedBoxGeo(cache, 2.42, 1.35, 5.2), cache.busBlueMat);
    frontLower.position.set(0, 1.05, -2.55);
    frontLower.castShadow = true;
    const frontUpper = new THREE.Mesh(getSharedBoxGeo(cache, 2.4, 1.32, 5.1), cache.busWhiteMat);
    frontUpper.position.set(0, 2.35, -2.55);
    const frontWin = new THREE.Mesh(getSharedBoxGeo(cache, 2.43, 0.92, 4.7), cache.glassMat);
    frontWin.position.set(0, 2.28, -2.55);

    const bellows = new THREE.Mesh(getSharedBoxGeo(cache, 2.2, 2.55, 1.1), cache.busBellowsMat);
    bellows.position.set(0, 1.72, 0.55);

    const rearLower = new THREE.Mesh(getSharedBoxGeo(cache, 2.42, 1.35, 4.1), cache.busBlueMat);
    rearLower.position.set(0, 1.05, 3.1);
    rearLower.castShadow = true;
    const rearUpper = new THREE.Mesh(getSharedBoxGeo(cache, 2.4, 1.32, 4.0), cache.busWhiteMat);
    rearUpper.position.set(0, 2.35, 3.1);
    const rearWin = new THREE.Mesh(getSharedBoxGeo(cache, 2.43, 0.92, 3.7), cache.glassMat);
    rearWin.position.set(0, 2.28, 3.1);

    // Side window pillars/mullions & front bumper trim
    const pillarGeo = getSharedBoxGeo(cache, 2.45, 0.94, 0.12);
    for (const pz of [-4.2, -2.9, -1.6, 2.0, 3.4]) {
      const mullion = new THREE.Mesh(pillarGeo, cache.busWhiteMat);
      mullion.position.set(0, 2.28, pz);
      bodyGroup.add(mullion);
    }
    const fBumper = new THREE.Mesh(getSharedBoxGeo(cache, 2.46, 0.24, 0.14), cache.darkTrimMat);
    fBumper.position.set(0, 0.5, -5.14);

    const acPod = new THREE.Mesh(getSharedBoxGeo(cache, 1.5, 0.28, 3.4), cache.busWhiteMat);
    acPod.position.set(0, 3.14, -2.2);

    const routeBoard = new THREE.Mesh(
      getSharedBoxGeo(cache, 1.62, 0.28, 0.08),
      cache.routeBoardMats.bmtc,
    );
    routeBoard.position.set(0, 2.86, -5.12);

    bodyGroup.add(
      frontLower,
      frontUpper,
      frontWin,
      bellows,
      rearLower,
      rearUpper,
      rearWin,
      fBumper,
      acPod,
      routeBoard,
    );

    for (const sx of [-1.14, 1.14]) {
      for (const sz of [-3.9, -0.7, 3.8]) {
        const w = makeTrafficWheel(cache, 0.46, 0.26);
        w.position.set(sx, 0.46, sz);
        wheels.push(w);
        bodyGroup.add(w);
      }
    }

    const hlGeo = getSharedBoxGeo(cache, 0.3, 0.14, 0.06);
    const brkGeo = getSharedBoxGeo(cache, 0.28, 0.18, 0.08);
    const indGeo = getSharedBoxGeo(cache, 0.16, 0.16, 0.08);
    for (const sx of [-0.92, 0.92]) {
      const hl = new THREE.Mesh(hlGeo, TRAFFIC_LIGHT_MATS.headlamp);
      hl.position.set(sx, 0.72, -5.16);
      const cone = makeHeadlightCone(cache.coneGeo, TRAFFIC_LIGHT_MATS.cone);
      cone.position.set(sx, 0.72, -5.18);
      headlightCones.push(cone);

      const brk = new THREE.Mesh(brkGeo, TRAFFIC_LIGHT_MATS.brakeOff);
      brk.position.set(sx, 0.95, 5.16);
      const indR = new THREE.Mesh(indGeo, TRAFFIC_LIGHT_MATS.indOff);
      indR.position.set(sx * 1.15, 0.95, 5.16);
      brakeLights.push(brk);
      bodyGroup.add(hl, cone, brk, indR);
      if (sx < 0) leftIndicators.push(indR);
      else rightIndicators.push(indR);
    }
  } else if (kind === 'ksrtc-bus' || kind === 'ac-vajra-bus') {
    // Classic KSRTC Karnataka Red/Cream Coach or BMTC Vayu Vajra Airport AC Bus
    const isKsrtc = kind === 'ksrtc-bus';
    width = 2.46;
    length = 9.8;
    const lowerMat = isKsrtc ? cache.ksrtcRedMat : cache.vajraSkyMat;
    const upperMat = isKsrtc ? cache.ksrtcCreamMat : cache.busWhiteMat;

    const lower = new THREE.Mesh(getSharedBoxGeo(cache, 2.4, 1.35, 9.5), lowerMat);
    lower.position.set(0, 1.04, 0);
    lower.castShadow = true;
    const upper = new THREE.Mesh(getSharedBoxGeo(cache, 2.38, 1.34, 9.35), upperMat);
    upper.position.set(0, 2.36, 0);
    const winBand = new THREE.Mesh(getSharedBoxGeo(cache, 2.42, 0.9, 8.6), cache.glassMat);
    winBand.position.set(0, 2.3, -0.05);

    const pillarGeo = getSharedBoxGeo(cache, 2.44, 0.92, 0.14);
    for (const pz of [-3.4, -1.7, 0.0, 1.7, 3.4]) {
      const mullion = new THREE.Mesh(pillarGeo, upperMat);
      mullion.position.set(0, 2.3, pz);
      bodyGroup.add(mullion);
    }
    const fBumper = new THREE.Mesh(getSharedBoxGeo(cache, 2.44, 0.24, 0.14), cache.darkTrimMat);
    fBumper.position.set(0, 0.48, -4.76);

    const roofPod = new THREE.Mesh(getSharedBoxGeo(cache, 1.55, 0.26, 4.4), cache.busWhiteMat);
    roofPod.position.set(0, 3.12, -0.8);
    const routeBoard = new THREE.Mesh(
      getSharedBoxGeo(cache, 1.62, 0.28, 0.08),
      isKsrtc ? cache.routeBoardMats.ksrtc : cache.routeBoardMats.vajra,
    );
    routeBoard.position.set(0, 2.86, -4.72);
    bodyGroup.add(lower, upper, winBand, fBumper, roofPod, routeBoard);

    for (const sx of [-1.12, 1.12]) {
      for (const sz of [-3.3, 3.1]) {
        const w = makeTrafficWheel(cache, 0.45, 0.25);
        w.position.set(sx, 0.45, sz);
        wheels.push(w);
        bodyGroup.add(w);
      }
    }

    const hlGeo = getSharedBoxGeo(cache, 0.3, 0.14, 0.06);
    const brkGeo = getSharedBoxGeo(cache, 0.28, 0.16, 0.08);
    const indGeo = getSharedBoxGeo(cache, 0.16, 0.15, 0.08);
    for (const sx of [-0.9, 0.9]) {
      const hl = new THREE.Mesh(hlGeo, TRAFFIC_LIGHT_MATS.headlamp);
      hl.position.set(sx, 0.72, -4.78);
      const cone = makeHeadlightCone(cache.coneGeo, TRAFFIC_LIGHT_MATS.cone);
      cone.position.set(sx, 0.72, -4.8);
      headlightCones.push(cone);

      const brk = new THREE.Mesh(brkGeo, TRAFFIC_LIGHT_MATS.brakeOff);
      brk.position.set(sx, 0.94, 4.78);
      const indR = new THREE.Mesh(indGeo, TRAFFIC_LIGHT_MATS.indOff);
      indR.position.set(sx * 1.14, 0.94, 4.78);
      brakeLights.push(brk);
      bodyGroup.add(hl, cone, brk, indR);
      if (sx < 0) leftIndicators.push(indR);
      else rightIndicators.push(indR);
    }
  } else if (kind === 'ai-auto') {
    width = 1.44;
    length = 2.75;
    const isBlackYellow = Math.random() < 0.35;
    const baseMat = isBlackYellow ? cache.autoBlackMat : cache.autoGreenMat;

    const tub = new THREE.Mesh(getSharedBoxGeo(cache, 1.32, 0.58, 1.45), baseMat);
    tub.position.set(0, 0.56, 0.42);
    tub.castShadow = true;
    const nose = new THREE.Mesh(getSharedBoxGeo(cache, 0.94, 0.62, 0.86), baseMat);
    nose.position.set(0, 0.56, -0.66);
    const mudguard = new THREE.Mesh(getSharedBoxGeo(cache, 0.32, 0.14, 0.44), cache.darkTrimMat);
    mudguard.position.set(0, 0.48, -1.04);
    const roof = new THREE.Mesh(getSharedBoxGeo(cache, 1.34, 0.18, 1.92), cache.autoYellowMat);
    roof.position.set(0, 1.58, 0.16);
    const wind = new THREE.Mesh(getSharedBoxGeo(cache, 0.92, 0.45, 0.06), cache.glassMat);
    wind.position.set(0, 1.14, -0.64);
    wind.rotation.x = 0.25;

    const postGeo = getSharedBoxGeo(cache, 0.05, 0.72, 0.05);
    for (const sx of [-0.6, 0.6]) {
      const rPost = new THREE.Mesh(postGeo, cache.darkTrimMat);
      rPost.position.set(sx, 1.2, 1.04);
      const mPost = new THREE.Mesh(postGeo, cache.darkTrimMat);
      mPost.position.set(sx, 1.2, -0.18);
      bodyGroup.add(rPost, mPost);
    }

    const head = new THREE.Mesh(
      getSharedBoxGeo(cache, 0.22, 0.16, 0.06),
      TRAFFIC_LIGHT_MATS.headlamp,
    );
    head.position.set(0, 0.6, -1.1);
    const cone = makeHeadlightCone(cache.coneGeo, TRAFFIC_LIGHT_MATS.cone);
    cone.position.set(0, 0.6, -1.12);
    headlightCones.push(cone);

    bodyGroup.add(tub, nose, mudguard, roof, wind, head, cone);

    const fw = makeTrafficWheel(cache, 0.26, 0.16);
    fw.position.set(0, 0.26, -1.0);
    const rwl = makeTrafficWheel(cache, 0.26, 0.16);
    rwl.position.set(-0.62, 0.26, 0.72);
    const rwr = makeTrafficWheel(cache, 0.26, 0.16);
    rwr.position.set(0.62, 0.26, 0.72);
    wheels.push(fw, rwl, rwr);
    bodyGroup.add(fw, rwl, rwr);

    const brkGeo = getSharedBoxGeo(cache, 0.14, 0.09, 0.06);
    const indGeo = getSharedBoxGeo(cache, 0.11, 0.08, 0.06);
    for (const sx of [-0.46, 0.46]) {
      const brk = new THREE.Mesh(brkGeo, TRAFFIC_LIGHT_MATS.brakeOff);
      brk.position.set(sx, 0.52, 1.14);
      const ind = new THREE.Mesh(indGeo, TRAFFIC_LIGHT_MATS.indOff);
      ind.position.set(sx * 1.25, 0.52, 1.14);
      brakeLights.push(brk);
      bodyGroup.add(brk, ind);
      if (sx < 0) leftIndicators.push(ind);
      else rightIndicators.push(ind);
    }
  } else if (kind === 'scooter' || kind === 'delivery-scooter') {
    // Honda Activa-style scooter or Swiggy/Zomato food delivery bike
    const isDelivery = kind === 'delivery-scooter';
    width = 0.84;
    length = 1.98;
    const bodyMat = cache.scootMats[Math.floor(Math.random() * cache.scootMats.length)];

    const deck = new THREE.Mesh(getSharedBoxGeo(cache, 0.42, 0.42, 1.25), bodyMat);
    deck.position.set(0, 0.48, 0.1);
    deck.castShadow = true;
    const apron = new THREE.Mesh(getSharedBoxGeo(cache, 0.46, 0.68, 0.34), bodyMat);
    apron.position.set(0, 0.68, -0.52);
    const handlebar = new THREE.Mesh(getSharedBoxGeo(cache, 0.68, 0.06, 0.08), cache.darkTrimMat);
    handlebar.position.set(0, 1.06, -0.48);
    const headlamp = new THREE.Mesh(
      getSharedBoxGeo(cache, 0.18, 0.12, 0.06),
      TRAFFIC_LIGHT_MATS.headlamp,
    );
    headlamp.position.set(0, 0.94, -0.68);
    const cone = makeHeadlightCone(cache.coneGeo, TRAFFIC_LIGHT_MATS.cone);
    cone.position.set(0, 0.94, -0.7);
    headlightCones.push(cone);

    const torso = new THREE.Mesh(getSharedBoxGeo(cache, 0.46, 0.64, 0.32), cache.riderMat);
    torso.position.set(0, 1.18, 0.05);
    torso.rotation.x = 0.18;
    const helmet = new THREE.Mesh(cache.helmetGeo, cache.helmetMat);
    helmet.position.set(0, 1.62, -0.02);

    const fw = makeTrafficWheel(cache, 0.24, 0.12);
    fw.position.set(0, 0.24, -0.66);
    const rw = makeTrafficWheel(cache, 0.24, 0.12);
    rw.position.set(0, 0.24, 0.64);
    wheels.push(fw, rw);

    const tail = new THREE.Mesh(getSharedBoxGeo(cache, 0.16, 0.1, 0.06), TRAFFIC_LIGHT_MATS.brakeOff);
    tail.position.set(0, 0.66, 0.78);
    brakeLights.push(tail);
    bodyGroup.add(deck, apron, handlebar, headlamp, cone, torso, helmet, fw, rw, tail);

    if (isDelivery) {
      const bagMat = cache.deliveryBagMats[Math.floor(Math.random() * cache.deliveryBagMats.length)];
      const crate = new THREE.Mesh(getSharedBoxGeo(cache, 0.48, 0.46, 0.46), bagMat);
      crate.position.set(0, 1.12, 0.45);
      bodyGroup.add(crate);
    }
  } else if (
    kind === 'hatchback' ||
    kind === 'sedan-cab' ||
    kind === 'suv' ||
    kind === 'police-suv'
  ) {
    const isSuv = kind === 'suv' || kind === 'police-suv';
    const isPolice = kind === 'police-suv';
    const isCab = kind === 'sedan-cab';
    width = isSuv ? 1.96 : 1.78;
    length = isSuv ? 4.65 : isCab ? 4.25 : 3.85;
    const paintMat = isPolice
      ? cache.policeWhiteMat
      : isSuv
        ? cache.suvMats[Math.floor(Math.random() * cache.suvMats.length)]
        : isCab
          ? cache.cabSilverMat
          : cache.hatchMats[Math.floor(Math.random() * cache.hatchMats.length)];
    const halfL = length * 0.5;
    const hoodY = isSuv ? 0.94 : 0.76;
    const roofY = isSuv ? 1.64 : 1.4;
    const sillY = isSuv ? 0.32 : 0.24;

    let bodyGeo = isSuv ? cache.suvBodyGeo : cache.hatchBodyGeo;
    if (!bodyGeo) {
      const prof: Array<[number, number]> = isSuv
        ? [
            [-halfL, sillY],
            [-halfL + 0.15, hoodY],
            [-0.9, hoodY + 0.06],
            [-0.2, roofY],
            [1.65, roofY],
            [halfL, hoodY + 0.08],
            [halfL, sillY],
          ]
        : [
            [-halfL, sillY],
            [-halfL + 0.15, hoodY],
            [-0.85, hoodY + 0.04],
            [-0.25, roofY],
            [1.15, roofY],
            [halfL - 0.15, hoodY + 0.1],
            [halfL, sillY],
          ];
      bodyGeo = makeSculptedBodyGeometry(prof, width - 0.06, 0.06);
      if (isSuv) cache.suvBodyGeo = bodyGeo;
      else cache.hatchBodyGeo = bodyGeo;
    }

    const body = new THREE.Mesh(bodyGeo, paintMat);
    body.castShadow = true;
    bodyGroup.add(body);

    const win = new THREE.Mesh(
      getSharedBoxGeo(cache, width - 0.1, roofY - hoodY - 0.14, length * 0.48),
      cache.glassMat,
    );
    win.position.set(0, (roofY + hoodY) * 0.5, 0.35);

    const fBumper = new THREE.Mesh(
      getSharedBoxGeo(cache, width - 0.02, 0.18, 0.14),
      cache.darkTrimMat,
    );
    fBumper.position.set(0, sillY + 0.06, -halfL - 0.02);
    const grille = new THREE.Mesh(
      getSharedBoxGeo(cache, width * 0.44, 0.14, 0.05),
      cache.chromeMat,
    );
    grille.position.set(0, hoodY - 0.15, -halfL - 0.02);

    const mirrorGeo = getSharedBoxGeo(cache, 0.14, 0.09, 0.08);
    const mirL = new THREE.Mesh(mirrorGeo, paintMat);
    mirL.position.set(-width * 0.5 - 0.06, hoodY + 0.09, -0.58);
    const mirR = new THREE.Mesh(mirrorGeo, paintMat);
    mirR.position.set(width * 0.5 + 0.06, hoodY + 0.09, -0.58);
    bodyGroup.add(win, fBumper, grille, mirL, mirR);

    if (isCab) {
      const taxiTop = new THREE.Mesh(getSharedBoxGeo(cache, 0.54, 0.15, 0.24), cache.autoYellowMat);
      taxiTop.position.set(0, roofY + 0.08, 0.15);
      bodyGroup.add(taxiTop);
    }

    if (isPolice) {
      const stripe = new THREE.Mesh(
        getSharedBoxGeo(cache, width - 0.02, 0.2, length * 0.65),
        cache.policeBlueMat,
      );
      stripe.position.set(0, 0.68, 0.2);
      const barL = new THREE.Mesh(getSharedBoxGeo(cache, 0.44, 0.14, 0.24), cache.policeRedLightMat);
      barL.position.set(-0.24, roofY + 0.08, 0.15);
      const barR = new THREE.Mesh(getSharedBoxGeo(cache, 0.44, 0.14, 0.24), cache.policeBlueLightMat);
      barR.position.set(0.24, roofY + 0.08, 0.15);
      bodyGroup.add(stripe, barL, barR);
    }

    let plateMat = isSuv ? cache.plateMatSuv : cache.plateMatHatch;
    if (!plateMat) {
      const plateTex = createLicensePlateTexture(
        isSuv ? 'KA-01-Z-9214' : 'KA-03-HB-4410',
        false,
        anisotropy,
      );
      plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 });
      if (isSuv) cache.plateMatSuv = plateMat;
      else cache.plateMatHatch = plateMat;
    }
    const rPlate = new THREE.Mesh(getSharedBoxGeo(cache, 0.44, 0.11, 0.03), plateMat);
    rPlate.position.set(0, sillY + 0.12, halfL + 0.03);
    bodyGroup.add(rPlate);

    const wheelR = isSuv ? 0.38 : 0.32;
    const hlGeo = getSharedBoxGeo(cache, 0.24, 0.1, 0.06);
    const brkGeo = getSharedBoxGeo(cache, 0.26, 0.11, 0.06);
    const indGeo = getSharedBoxGeo(cache, 0.11, 0.11, 0.06);
    for (const sx of [-1, 1]) {
      for (const sz of [-halfL * 0.62, halfL * 0.62]) {
        const w = makeTrafficWheel(cache, wheelR, 0.2);
        w.position.set(sx * (width * 0.5 - 0.06), wheelR, sz);
        wheels.push(w);
        bodyGroup.add(w);
      }
      const hl = new THREE.Mesh(hlGeo, TRAFFIC_LIGHT_MATS.headlamp);
      hl.position.set(sx * (width * 0.33), hoodY - 0.12, -halfL - 0.03);
      const cone = makeHeadlightCone(cache.coneGeo, TRAFFIC_LIGHT_MATS.cone);
      cone.position.set(sx * (width * 0.33), hoodY - 0.12, -halfL - 0.05);
      headlightCones.push(cone);

      const brk = new THREE.Mesh(brkGeo, TRAFFIC_LIGHT_MATS.brakeOff);
      brk.position.set(sx * (width * 0.28), hoodY - 0.05, halfL + 0.03);
      const ind = new THREE.Mesh(indGeo, TRAFFIC_LIGHT_MATS.indOff);
      ind.position.set(sx * (width * 0.43), hoodY - 0.05, halfL + 0.03);
      brakeLights.push(brk);
      bodyGroup.add(hl, cone, brk, ind);
      if (sx < 0) leftIndicators.push(ind);
      else rightIndicators.push(ind);
    }
  } else if (kind === 'water-tanker') {
    // Iconic Bengaluru Water Tanker truck
    width = 2.15;
    length = 5.9;
    const cab = new THREE.Mesh(getSharedBoxGeo(cache, 1.92, 1.55, 1.5), cache.tempoCabMat);
    cab.position.set(0, 1.15, -2.0);
    cab.castShadow = true;
    const wind = new THREE.Mesh(getSharedBoxGeo(cache, 1.72, 0.65, 0.06), cache.glassMat);
    wind.position.set(0, 1.44, -2.74);
    const tank = new THREE.Mesh(cache.tankerGeo, cache.tankerBlueMat);
    tank.position.set(0, 1.42, 0.82);
    tank.castShadow = true;
    const chassis = new THREE.Mesh(getSharedBoxGeo(cache, 1.9, 0.24, 5.4), cache.busBellowsMat);
    chassis.position.set(0, 0.52, 0.1);
    bodyGroup.add(cab, wind, tank, chassis);

    const hlGeo = getSharedBoxGeo(cache, 0.24, 0.12, 0.06);
    const brkGeo = getSharedBoxGeo(cache, 0.24, 0.14, 0.06);
    const indGeo = getSharedBoxGeo(cache, 0.14, 0.14, 0.06);
    for (const sx of [-0.94, 0.94]) {
      for (const sz of [-1.9, 1.85]) {
        const w = makeTrafficWheel(cache, 0.4, 0.24);
        w.position.set(sx, 0.4, sz);
        wheels.push(w);
        bodyGroup.add(w);
      }
      const hl = new THREE.Mesh(hlGeo, TRAFFIC_LIGHT_MATS.headlamp);
      hl.position.set(sx * 0.72, 0.72, -2.76);
      const cone = makeHeadlightCone(cache.coneGeo, TRAFFIC_LIGHT_MATS.cone);
      cone.position.set(sx * 0.72, 0.72, -2.78);
      headlightCones.push(cone);

      const brk = new THREE.Mesh(brkGeo, TRAFFIC_LIGHT_MATS.brakeOff);
      brk.position.set(sx * 0.72, 0.64, 2.86);
      const ind = new THREE.Mesh(indGeo, TRAFFIC_LIGHT_MATS.indOff);
      ind.position.set(sx * 0.92, 0.64, 2.86);
      brakeLights.push(brk);
      bodyGroup.add(hl, cone, brk, ind);
      if (sx < 0) leftIndicators.push(ind);
      else rightIndicators.push(ind);
    }
  } else {
    // Commercial Tempo / Mini-truck
    width = 1.76;
    length = 4.2;

    const cab = new THREE.Mesh(getSharedBoxGeo(cache, 1.66, 1.4, 1.3), cache.tempoCabMat);
    cab.position.set(0, 0.98, -1.35);
    cab.castShadow = true;
    const wind = new THREE.Mesh(getSharedBoxGeo(cache, 1.5, 0.64, 0.06), cache.glassMat);
    wind.position.set(0, 1.24, -1.98);
    const cargo = new THREE.Mesh(getSharedBoxGeo(cache, 1.72, 1.72, 2.65), cache.tempoBoxMat);
    cargo.position.set(0, 1.24, 0.68);
    cargo.castShadow = true;
    bodyGroup.add(cab, wind, cargo);

    const hlGeo = getSharedBoxGeo(cache, 0.22, 0.12, 0.06);
    const brkGeo = getSharedBoxGeo(cache, 0.22, 0.12, 0.06);
    const indGeo = getSharedBoxGeo(cache, 0.12, 0.12, 0.06);
    for (const sx of [-0.78, 0.78]) {
      for (const sz of [-1.25, 1.2]) {
        const w = makeTrafficWheel(cache, 0.32, 0.2);
        w.position.set(sx, 0.32, sz);
        wheels.push(w);
        bodyGroup.add(w);
      }
      const hl = new THREE.Mesh(hlGeo, TRAFFIC_LIGHT_MATS.headlamp);
      hl.position.set(sx * 0.75, 0.68, -2.0);
      const cone = makeHeadlightCone(cache.coneGeo, TRAFFIC_LIGHT_MATS.cone);
      cone.position.set(sx * 0.75, 0.68, -2.02);
      headlightCones.push(cone);

      const brk = new THREE.Mesh(brkGeo, TRAFFIC_LIGHT_MATS.brakeOff);
      brk.position.set(sx * 0.75, 0.54, 2.02);
      const ind = new THREE.Mesh(indGeo, TRAFFIC_LIGHT_MATS.indOff);
      ind.position.set(sx * 0.95, 0.54, 2.02);
      brakeLights.push(brk);
      bodyGroup.add(hl, cone, brk, ind);
      if (sx < 0) leftIndicators.push(ind);
      else rightIndicators.push(ind);
    }
  }

  addContactShadow(root, width, length, shadowTex);
  return {
    root,
    bodyGroup,
    wheels,
    brakeLights,
    leftIndicators,
    rightIndicators,
    headlightCones,
    width,
    length,
  };
}

/**
 * Builds the articulated 3rd-person playable GTA-style driver character for on-foot exploration.
 */
export function createPlayerPedestrian(shadowTex: THREE.Texture): BuiltPlayerPedestrian {
  const root = new THREE.Group();
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 14),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 });
  const teeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78 });
  const denimMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.84 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.68 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });

  const makeLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.78, 0);
    const trouser = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.68, 0.18), denimMat);
    trouser.position.y = -0.34;
    trouser.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.26), shoeMat);
    shoe.position.set(0, -0.72, -0.04);
    leg.add(trouser, shoe);
    return leg;
  };
  const leftLeg = makeLeg(-0.12);
  const rightLeg = makeLeg(0.12);
  root.add(leftLeg, rightLeg);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.78, 0);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.24), jacketMat);
  torso.position.y = 0.28;
  torso.castShadow = true;
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.25), teeMat);
  collar.position.set(0, 0.34, -0.01);
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.15), teeMat);
  backpack.position.set(0, 0.3, 0.17);
  torsoGroup.add(torso, collar, backpack);

  const makeArm = (xOff: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOff, 0.52, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.28, 0.14), jacketMat);
    sleeve.position.y = -0.14;
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.12), skinMat);
    forearm.position.y = -0.38;
    arm.add(sleeve, forearm);
    return arm;
  };
  const leftArm = makeArm(-0.29);
  const rightArm = makeArm(0.29);
  torsoGroup.add(leftArm, rightArm);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.58, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skinMat);
  head.position.y = 0.14;
  head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.26), hairMat);
  hair.position.set(0, 0.25, 0.01);
  headGroup.add(head, hair);
  torsoGroup.add(headGroup);

  root.add(torsoGroup);
  return { root, torsoGroup, headGroup, leftLeg, rightLeg, leftArm, rightArm };
}

