import * as THREE from 'three';
import { AVENUE_COORDS } from './rules';
import { pickPedestrianStyle } from './trafficVisuals';
import type { WeatherMode } from './types';
import {
  buildBengaluruPedestrianGraph,
  findPedestrianPath,
  lerpYawAngle,
  pickNextPedestrianGoal,
  type PedestrianEdge,
} from './pedestrianPathfinding';

export interface PedestrianNpc {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  umbrellaGroup: THREE.Group | null;
  kind: 'graph-walker' | 'sidewalk' | 'bus-waiter' | 'traffic-police';
  // Graph-pathfinding state
  path: string[];
  pathIndex: number;
  currentEdge: PedestrianEdge | null;
  segProgress: number; // 0..1 along current edge
  tripSeed: number;
  curX: number;
  curZ: number;
  curYaw: number;
  // Secondary sidewalk loop state
  axis: 'NS' | 'EW';
  avenueCoord: number;
  sideOffset: number;
  dir: 1 | -1;
  along: number;
  minAlong: number;
  maxAlong: number;
  // Gait & reaction state
  walkPhase: number;
  baseSpeed: number;
  curSpeed: number;
  waitPhaseOffset: number;
  alertTimer: number;
}

const _npcSphere = new THREE.Sphere(new THREE.Vector3(), 1.35);

export interface PedestrianSystem {
  root: THREE.Group;
  update: (
    dt: number,
    elapsedTime: number,
    playerX: number,
    playerZ: number,
    isSignalGreenFor: (ax: number, az: number, axis: 'NS' | 'EW') => boolean,
    perfMode?: boolean,
    frustum?: THREE.Frustum,
    visDistOverride?: number,
    animDistOverride?: number,
    weather?: WeatherMode,
  ) => void;
  notifyPlayerHonk: (playerX: number, playerZ: number) => void;
  getAgentCounts: () => {
    total: number;
    visible: number;
    frustumCulled: number;
    graphWalkers: number;
    trafficPolice: number;
  };
  dispose: () => void;
}

const SHIRT_COLORS = [
  0xe11d48,
  0x2563eb,
  0x059669,
  0xd97706,
  0x7c3aed,
  0xf59e0b,
  0x0284c7,
  0xf8fafc,
  0xec4899,
  0x0f766e,
  0x0ea5e9,
  0xea580c,
];

const PANTS_COLORS = [0x1e293b, 0x334155, 0x27272a, 0x3f3f46, 0x1c1917];
const SKIN_TONES = [0x8d5524, 0xa5694f, 0xc68642, 0x704124];
const SAREE_COLORS = [0xdc2626, 0x0f766e, 0xd97706, 0xa21caf, 0x1d4ed8, 0x059669];
const UMBRELLA_COLORS = [0x18181b, 0x1d4ed8, 0xdc2626, 0x0f766e, 0xeab308];

interface PedestrianAssetPool {
  shadowGeo: THREE.PlaneGeometry;
  legGeo: THREE.CylinderGeometry;
  shoeGeo: THREE.BoxGeometry;
  torsoGeo: THREE.CylinderGeometry;
  kurtaSkirtGeo: THREE.CylinderGeometry;
  sareeSkirtGeo: THREE.CylinderGeometry;
  sareePalluGeo: THREE.BoxGeometry;
  vestGeo: THREE.BoxGeometry;
  packGeo: THREE.BoxGeometry;
  bagGeo: THREE.BoxGeometry;
  sleeveGeo: THREE.CylinderGeometry;
  forearmGeo: THREE.CylinderGeometry;
  headGeo: THREE.SphereGeometry;
  hairGeo: THREE.SphereGeometry;
  capGeo: THREE.CylinderGeometry;
  brimGeo: THREE.BoxGeometry;
  umbrellaShaftGeo: THREE.CylinderGeometry;
  umbrellaCanopyGeo: THREE.ConeGeometry;
  shadowMat: THREE.MeshBasicMaterial;
  shirtMats: THREE.MeshStandardMaterial[];
  sareeMats: THREE.MeshStandardMaterial[];
  umbrellaMats: THREE.MeshStandardMaterial[];
  policeShirtMat: THREE.MeshStandardMaterial;
  pantsMats: THREE.MeshStandardMaterial[];
  policePantsMat: THREE.MeshStandardMaterial;
  skinMats: THREE.MeshStandardMaterial[];
  hairMat: THREE.MeshStandardMaterial;
  shoeMat: THREE.MeshStandardMaterial;
  vestMat: THREE.MeshStandardMaterial;
  packMats: THREE.MeshStandardMaterial[];
  bagMat: THREE.MeshStandardMaterial;
  capMat: THREE.MeshStandardMaterial;
  brimMat: THREE.MeshStandardMaterial;
}

function createPedestrianPool(shadowTex: THREE.Texture): PedestrianAssetPool {
  const torsoGeo = new THREE.CylinderGeometry(0.2, 0.17, 0.56, 8);
  torsoGeo.scale(1.08, 1.0, 0.64);
  const legGeo = new THREE.CylinderGeometry(0.082, 0.068, 0.64, 7);
  const sleeveGeo = new THREE.CylinderGeometry(0.068, 0.06, 0.22, 7);
  const forearmGeo = new THREE.CylinderGeometry(0.056, 0.048, 0.34, 7);
  const sareeSkirtGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.72, 9);
  sareeSkirtGeo.scale(1.05, 1, 0.78);
  const kurtaSkirtGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.28, 8);
  kurtaSkirtGeo.scale(1.06, 1, 0.72);

  return {
    shadowGeo: new THREE.PlaneGeometry(0.92, 0.92),
    legGeo,
    shoeGeo: new THREE.BoxGeometry(0.16, 0.1, 0.24),
    torsoGeo,
    kurtaSkirtGeo,
    sareeSkirtGeo,
    sareePalluGeo: new THREE.BoxGeometry(0.38, 0.52, 0.25),
    vestGeo: new THREE.BoxGeometry(0.44, 0.42, 0.25),
    packGeo: new THREE.BoxGeometry(0.32, 0.4, 0.16),
    bagGeo: new THREE.BoxGeometry(0.12, 0.28, 0.26),
    sleeveGeo,
    forearmGeo,
    headGeo: new THREE.SphereGeometry(0.145, 8, 6),
    hairGeo: new THREE.SphereGeometry(0.152, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56),
    capGeo: new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10),
    brimGeo: new THREE.BoxGeometry(0.22, 0.02, 0.12),
    umbrellaShaftGeo: new THREE.CylinderGeometry(0.014, 0.014, 0.78, 5),
    umbrellaCanopyGeo: new THREE.ConeGeometry(0.56, 0.22, 10, 1, false),
    shadowMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
    shirtMats: SHIRT_COLORS.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.76 })),
    sareeMats: SAREE_COLORS.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.64 })),
    umbrellaMats: UMBRELLA_COLORS.map(
      (color) =>
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.36,
          metalness: 0.08,
          side: THREE.DoubleSide,
        }),
    ),
    policeShirtMat: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 }),
    pantsMats: PANTS_COLORS.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 })),
    policePantsMat: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }),
    skinMats: SKIN_TONES.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.72 })),
    hairMat: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 }),
    shoeMat: new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.85 }),
    vestMat: new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0x65a30d,
      emissiveIntensity: 0.38,
      roughness: 0.48,
    }),
    packMats: [
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.82 }),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.82 }),
    ],
    bagMat: new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 }),
    capMat: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }),
    brimMat: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
  };
}

function buildPedestrianMesh(
  seed: number,
  pool: PedestrianAssetPool,
  isPolice = false,
): {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  umbrellaGroup: THREE.Group | null;
} {
  const root = new THREE.Group();
  const style = pickPedestrianStyle(seed, isPolice, 'sunny');

  const isSaree = style.attire === 'saree';
  const shirtMat = isPolice
    ? pool.policeShirtMat
    : isSaree
      ? pool.sareeMats[style.sareeColorIndex % pool.sareeMats.length]
      : pool.shirtMats[seed % pool.shirtMats.length];
  const pantsMat = isPolice
    ? pool.policePantsMat
    : pool.pantsMats[(seed * 3) % pool.pantsMats.length];
  const skinMat = pool.skinMats[(seed * 5) % pool.skinMats.length];

  // Contact shadow disc
  const shadow = new THREE.Mesh(pool.shadowGeo, pool.shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const mkLeg = (xOff: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.72, 0);
    const leg = new THREE.Mesh(pool.legGeo, isSaree ? shirtMat : pantsMat);
    leg.position.y = -0.32;
    const shoe = new THREE.Mesh(pool.shoeGeo, pool.shoeMat);
    shoe.position.set(0, -0.66, 0.03);
    pivot.add(leg, shoe);
    return pivot;
  };
  const leftLeg = mkLeg(-0.11);
  const rightLeg = mkLeg(0.11);
  root.add(leftLeg, rightLeg);

  if (isSaree) {
    const sareeLower = new THREE.Mesh(pool.sareeSkirtGeo, shirtMat);
    sareeLower.position.set(0, 0.44, 0);
    root.add(sareeLower);
  }

  // Articulated upper body torso pivot at hip height
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.74, 0);
  root.add(torsoGroup);

  const torso = new THREE.Mesh(pool.torsoGeo, shirtMat);
  torso.position.set(0, 0.3, 0);
  torsoGroup.add(torso);

  if (style.attire === 'kurta') {
    const kurtaLower = new THREE.Mesh(pool.kurtaSkirtGeo, shirtMat);
    kurtaLower.position.set(0, -0.06, 0);
    torsoGroup.add(kurtaLower);
  } else if (isSaree) {
    const pallu = new THREE.Mesh(pool.sareePalluGeo, shirtMat);
    pallu.position.set(-0.04, 0.31, 0);
    pallu.rotation.z = 0.24;
    torsoGroup.add(pallu);
  }

  if (isPolice) {
    const vest = new THREE.Mesh(pool.vestGeo, pool.vestMat);
    vest.position.set(0, 0.31, 0);
    torsoGroup.add(vest);
  } else if (style.hasBackpack) {
    const pack = new THREE.Mesh(pool.packGeo, pool.packMats[seed % 4 === 0 ? 0 : 1]);
    pack.position.set(0, 0.32, -0.18);
    torsoGroup.add(pack);
  } else if (style.hasShoulderBag) {
    const bag = new THREE.Mesh(pool.bagGeo, pool.bagMat);
    bag.position.set(0.24, 0.12, 0.02);
    torsoGroup.add(bag);
  }

  const mkArm = (xOff: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.54, 0);
    const sleeve = new THREE.Mesh(pool.sleeveGeo, shirtMat);
    sleeve.position.y = -0.1;
    const forearm = new THREE.Mesh(pool.forearmGeo, skinMat);
    forearm.position.y = -0.34;
    pivot.add(sleeve, forearm);
    return pivot;
  };
  const leftArm = mkArm(-0.27);
  const rightArm = mkArm(0.27);
  torsoGroup.add(leftArm, rightArm);

  let umbrellaGroup: THREE.Group | null = null;
  if (style.carriesUmbrellaInRain) {
    umbrellaGroup = new THREE.Group();
    umbrellaGroup.position.set(0, -0.45, 0.06);
    umbrellaGroup.rotation.x = 0.85;
    const shaft = new THREE.Mesh(pool.umbrellaShaftGeo, pool.shoeMat);
    shaft.position.y = 0.38;
    const canopy = new THREE.Mesh(
      pool.umbrellaCanopyGeo,
      pool.umbrellaMats[style.umbrellaColorIndex % pool.umbrellaMats.length],
    );
    canopy.position.y = 0.78;
    umbrellaGroup.add(shaft, canopy);
    umbrellaGroup.visible = false;
    rightArm.add(umbrellaGroup);
  }

  // Articulated head pivot for looking left/right before crossing streets
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.64, 0);
  torsoGroup.add(headGroup);

  const head = new THREE.Mesh(pool.headGeo, skinMat);
  head.position.set(0, 0.12, 0);
  const hair = new THREE.Mesh(pool.hairGeo, pool.hairMat);
  hair.position.set(0, 0.14, -0.01);
  headGroup.add(head, hair);

  if (isPolice) {
    const cap = new THREE.Mesh(pool.capGeo, pool.capMat);
    cap.position.set(0, 0.25, 0);
    const brim = new THREE.Mesh(pool.brimGeo, pool.brimMat);
    brim.position.set(0, 0.22, 0.13);
    headGroup.add(cap, brim);
  }

  const scale = 0.93 + (seed % 6) * 0.025;
  root.scale.setScalar(scale);

  return { root, torsoGroup, headGroup, leftLeg, rightLeg, leftArm, rightArm, umbrellaGroup };
}

export function createPedestrianSystem(
  shadowTex: THREE.Texture,
  _isSoftwareGl: boolean,
): PedestrianSystem {
  const root = new THREE.Group();
  const npcs: PedestrianNpc[] = [];
  const pool = createPedestrianPool(shadowTex);
  const graph = buildBengaluruPedestrianGraph();

  let seed = 1;

  // 1. 64 Graph-Pathfinding Pedestrian Walkers traversing sidewalks & crossing zebra stripes at intersections
  const priorityStartNodes: string[] = [
    '-220:0:WN',
    '-220:0:EN',
    '-220:0:ES',
    '-220:0:WS',
    '-220:0:WN',
    '-220:0:WS',
    '-220:-220:ES',
    '-220:-220:WS',
    '-220:-220:EN',
    '-220:-220:WS',
    '0:0:WN',
    '0:0:WS',
    '0:0:EN',
    '0:0:ES',
    '220:0:WN',
    '220:0:EN',
    '220:0:WS',
    '220:0:ES',
    '0:220:WN',
    '0:220:EN',
    '0:220:ES',
    '0:440:WN',
    '0:440:EN',
    '220:220:WN',
    '220:220:ES',
    '-440:0:EN',
    '-440:0:ES',
    '-440:-220:ES',
    '440:0:WN',
    '440:0:WS',
    '0:-220:WS',
    '0:-220:ES',
    '220:-220:WS',
    '-220:220:EN',
    '440:220:WN',
    '-220:0:WN',
    '-220:-220:WS',
    '-220:0:EN',
    '0:0:WN',
    '220:0:WN',
  ];

  const TOTAL_GRAPH_WALKERS = 104;
  for (let i = 0; i < TOTAL_GRAPH_WALKERS; i++) {
    const startId =
      i < priorityStartNodes.length
        ? priorityStartNodes[i]
        : graph.nodeIds[(i * 11 + 3) % graph.nodeIds.length];
    const startNode = graph.nodes.get(startId) ?? graph.nodes.get(graph.nodeIds[0])!;
    const goalId = pickNextPedestrianGoal(graph, startNode.id, seed * 1.7 + i);
    const path = findPedestrianPath(graph, startNode.id, goalId);
    const nextId = path.length >= 2 ? path[1] : startNode.id;
    const edge =
      (graph.edges.get(startNode.id) ?? []).find((e) => e.to === nextId) ?? null;
    const nextNode = graph.nodes.get(nextId) ?? startNode;
    const segProg = edge ? ((i * 0.29) % 0.72) : 0;

    const x = THREE.MathUtils.lerp(startNode.x, nextNode.x, segProg);
    const z = THREE.MathUtils.lerp(startNode.z, nextNode.z, segProg);
    const yaw = Math.atan2(nextNode.x - startNode.x, nextNode.z - startNode.z);

    const built = buildPedestrianMesh(seed++, pool);
    built.root.position.set(x, 0.2, z);
    built.root.rotation.y = yaw;
    root.add(built.root);

    npcs.push({
      ...built,
      kind: 'graph-walker',
      path: path.length >= 2 ? path : [startNode.id],
      pathIndex: 0,
      currentEdge: edge,
      segProgress: segProg,
      tripSeed: seed,
      curX: x,
      curZ: z,
      curYaw: yaw,
      axis: 'NS',
      avenueCoord: 0,
      sideOffset: 0,
      dir: 1,
      along: 0,
      minAlong: 0,
      maxAlong: 0,
      walkPhase: seed * 1.1,
      baseSpeed: 1.32 + (seed % 5) * 0.14,
      curSpeed: 1.32,
      waitPhaseOffset: seed * 0.85,
      alertTimer: 0,
    });
  }

  // 2. Neighborhood Secondary Street Footpaths (Church St, Brigade Rd, 12th Main Indiranagar, 80ft Koramangala, Sampige Rd)
  const secondaryWalkConfigs: Array<{
    axis: 'NS' | 'EW';
    coord: number;
    side: 1 | -1;
    sideDist: number;
    startAlong: number;
    minAlong: number;
    maxAlong: number;
    dir: 1 | -1;
  }> = [
    // Church Street (z = 110) & Brigade Road (x = -110)
    { axis: 'EW', coord: 110, side: 1, sideDist: 6.8, startAlong: -180, minAlong: -198, maxAlong: -22, dir: 1 },
    { axis: 'EW', coord: 110, side: -1, sideDist: 6.8, startAlong: -135, minAlong: -198, maxAlong: -22, dir: -1 },
    { axis: 'EW', coord: 110, side: 1, sideDist: 6.8, startAlong: -70, minAlong: -198, maxAlong: -22, dir: -1 },
    { axis: 'EW', coord: 110, side: 1, sideDist: 6.8, startAlong: 48, minAlong: 22, maxAlong: 198, dir: 1 },
    { axis: 'EW', coord: 110, side: -1, sideDist: 6.8, startAlong: 150, minAlong: 22, maxAlong: 198, dir: -1 },
    { axis: 'NS', coord: -110, side: 1, sideDist: 6.8, startAlong: 45, minAlong: 22, maxAlong: 198, dir: 1 },
    { axis: 'NS', coord: -110, side: -1, sideDist: 6.8, startAlong: 155, minAlong: 22, maxAlong: 198, dir: -1 },
    { axis: 'NS', coord: -110, side: 1, sideDist: 6.8, startAlong: 270, minAlong: 242, maxAlong: 415, dir: 1 },
    // 12th Main Indiranagar (x = 330) & 80ft Koramangala (x = 110)
    { axis: 'NS', coord: 330, side: 1, sideDist: 6.8, startAlong: -80, minAlong: -195, maxAlong: -24, dir: 1 },
    { axis: 'NS', coord: 330, side: -1, sideDist: 6.8, startAlong: 75, minAlong: 24, maxAlong: 195, dir: -1 },
    { axis: 'NS', coord: 110, side: 1, sideDist: 6.8, startAlong: 75, minAlong: 24, maxAlong: 195, dir: 1 },
    { axis: 'NS', coord: 110, side: -1, sideDist: 6.8, startAlong: 295, minAlong: 242, maxAlong: 415, dir: -1 },
    // Sampige Rd (x = -330) & HSR 27th Main (z = 330)
    { axis: 'NS', coord: -330, side: 1, sideDist: 6.8, startAlong: -310, minAlong: -415, maxAlong: -245, dir: 1 },
    { axis: 'EW', coord: 330, side: 1, sideDist: 6.8, startAlong: 120, minAlong: 28, maxAlong: 196, dir: 1 },
    { axis: 'EW', coord: -330, side: 1, sideDist: 6.8, startAlong: -155, minAlong: -195, maxAlong: -24, dir: -1 },
    // Bustling Vidhana Soudha Front Promenade Strollers along Ambedkar Veedhi sidewalks (Photo 1)
    { axis: 'NS', coord: -220, side: -1, sideDist: 12.2, startAlong: -110, minAlong: -135, maxAlong: -24, dir: 1 },
    { axis: 'NS', coord: -220, side: -1, sideDist: 12.8, startAlong: -88, minAlong: -135, maxAlong: -24, dir: -1 },
    { axis: 'NS', coord: -220, side: -1, sideDist: 11.9, startAlong: -72, minAlong: -135, maxAlong: -24, dir: 1 },
    { axis: 'NS', coord: -220, side: -1, sideDist: 12.6, startAlong: -55, minAlong: -135, maxAlong: -24, dir: -1 },
    { axis: 'NS', coord: -220, side: -1, sideDist: 12.1, startAlong: -38, minAlong: -135, maxAlong: -24, dir: 1 },
    { axis: 'NS', coord: -220, side: 1, sideDist: 12.2, startAlong: -96, minAlong: -135, maxAlong: -24, dir: 1 },
    { axis: 'NS', coord: -220, side: 1, sideDist: 12.5, startAlong: -62, minAlong: -135, maxAlong: -24, dir: -1 },
    // MG Road Promenade & Cubbon Edge Walkers
    { axis: 'EW', coord: 0, side: -1, sideDist: 12.2, startAlong: -180, minAlong: -198, maxAlong: -32, dir: 1 },
    { axis: 'EW', coord: 0, side: 1, sideDist: 12.2, startAlong: -120, minAlong: -198, maxAlong: -32, dir: -1 },
    { axis: 'EW', coord: 0, side: -1, sideDist: 12.2, startAlong: 90, minAlong: 32, maxAlong: 198, dir: 1 },
  ];

  for (const cfg of secondaryWalkConfigs) {
    const built = buildPedestrianMesh(seed++, pool);
    const sideOffset = cfg.side * cfg.sideDist;
    const x = cfg.axis === 'NS' ? cfg.coord + sideOffset : cfg.startAlong;
    const z = cfg.axis === 'NS' ? cfg.startAlong : cfg.coord + sideOffset;
    const yaw =
      cfg.axis === 'NS'
        ? cfg.dir === 1
          ? 0
          : Math.PI
        : cfg.dir === 1
          ? Math.PI / 2
          : -Math.PI / 2;
    built.root.position.set(x, 0.2, z);
    built.root.rotation.y = yaw;
    root.add(built.root);

    npcs.push({
      ...built,
      kind: 'sidewalk',
      path: [],
      pathIndex: 0,
      currentEdge: null,
      segProgress: 0,
      tripSeed: seed,
      curX: x,
      curZ: z,
      curYaw: yaw,
      axis: cfg.axis,
      avenueCoord: cfg.coord,
      sideOffset,
      dir: cfg.dir,
      along: cfg.startAlong,
      minAlong: cfg.minAlong,
      maxAlong: cfg.maxAlong,
      walkPhase: seed * 1.1,
      baseSpeed: 1.25 + (seed % 5) * 0.14,
      curSpeed: 1.35,
      waitPhaseOffset: seed * 0.7,
      alertTimer: 0,
    });
  }

  // 3. BMTC Bus Shelter Waiters + Cubbon Park / Vidhana Soudha / Lakeside / Church St Crowd NPCs
  const waiterSpots: Array<{ x: number; z: number; yaw: number }> = [
    { x: -207.2, z: -57, yaw: -Math.PI / 2 },
    { x: -207.2, z: -60, yaw: -Math.PI / 2 },
    { x: -207.2, z: -63, yaw: -Math.PI / 2 },
    { x: -64, z: 12.8, yaw: Math.PI },
    { x: -67, z: 12.8, yaw: Math.PI },
    { x: 255, z: 12.8, yaw: Math.PI },
    { x: 258, z: 12.8, yaw: Math.PI },
    { x: 261, z: 12.8, yaw: Math.PI },
    { x: -427.2, z: -83, yaw: -Math.PI / 2 },
    { x: -427.2, z: -87, yaw: -Math.PI / 2 },
    { x: 427.2, z: -88, yaw: Math.PI / 2 },
    { x: 427.2, z: -92, yaw: Math.PI / 2 },
    // Silk Board commuters & Church St / Indiranagar hangout clusters
    { x: 12.2, z: 472, yaw: -Math.PI / 2 },
    { x: 12.2, z: 475, yaw: -Math.PI / 2 },
    { x: -12.2, z: 486, yaw: Math.PI / 2 },
    { x: -102, z: 103, yaw: 0 },
    { x: -99, z: 103, yaw: 0.4 },
    { x: -82, z: 103, yaw: -0.3 },
    { x: -79, z: 117, yaw: Math.PI },
    { x: 117, z: 14, yaw: Math.PI },
    { x: 170, z: 14, yaw: Math.PI },
    // Brigade Road & UB City shoppers
    { x: -103, z: 58, yaw: -Math.PI / 2 },
    { x: -103, z: 62, yaw: -Math.PI / 2 },
    { x: -117, z: 142, yaw: Math.PI / 2 },
    { x: -117, z: 146, yaw: Math.PI / 2 },
    // Vidhana Soudha Front Plaza & Promenade Crowd (admiring Dr. Ambedkar statue, fence & portico, Photo 1 & 2)
    { x: -233.6, z: -102, yaw: -Math.PI / 2 },
    { x: -233.2, z: -95, yaw: -Math.PI / 2 + 0.3 },
    { x: -233.5, z: -87, yaw: -Math.PI / 2 - 0.2 },
    { x: -233.3, z: -79, yaw: -Math.PI / 2 },
    { x: -233.6, z: -75, yaw: -Math.PI / 2 + 0.2 },
    { x: -233.2, z: -69, yaw: -Math.PI / 2 - 0.15 },
    { x: -233.5, z: -62, yaw: -Math.PI / 2 },
    { x: -233.1, z: -55, yaw: -Math.PI / 2 + 0.25 },
    { x: -233.6, z: -49, yaw: -Math.PI / 2 },
    { x: -233.3, z: -42, yaw: -Math.PI / 2 - 0.2 },
    { x: -237.0, z: -51, yaw: -Math.PI / 2 },
    { x: -237.2, z: -54, yaw: -Math.PI / 2 + 0.3 },
    { x: -244.0, z: -70, yaw: -Math.PI / 2 },
    { x: -244.5, z: -74, yaw: -Math.PI / 2 - 0.2 },
    // Cubbon Park Bandstand / Attara Kacheri / Library visitors
    { x: -186, z: -72, yaw: Math.PI / 2 },
    { x: -186, z: -79, yaw: -Math.PI / 2 },
    { x: -132, z: -96, yaw: 0.2 },
    { x: -120, z: -96, yaw: -0.4 },
    { x: -65, z: -140, yaw: 0.8 },
    { x: -58, z: -142, yaw: -1.1 },
    // Ulsoor Lake & Lalbagh Glass House visitors
    { x: 28, z: -88, yaw: Math.PI / 2 },
    { x: 28, z: -93, yaw: Math.PI / 2 },
    { x: 188, z: -122, yaw: -Math.PI / 2 },
    { x: -322, z: 126, yaw: Math.PI },
    { x: -336, z: 126, yaw: Math.PI },
    { x: -328, z: 92, yaw: 0 },
    // 12th Main Indiranagar, 80ft Koramangala & ORR IT clusters
    { x: 323, z: -48, yaw: Math.PI / 2 },
    { x: 323, z: -52, yaw: Math.PI / 2 },
    { x: 103, z: 268, yaw: Math.PI / 2 },
    { x: 117, z: 285, yaw: -Math.PI / 2 },
    { x: 453, z: 158, yaw: -Math.PI / 2 },
    { x: 453, z: 162, yaw: -Math.PI / 2 },
    // Kempegowda Bus Station (KBS / Majestic) Boarding Platforms & Food Stalls Crowds
    { x: -396.5, z: -138, yaw: -Math.PI / 2 },
    { x: -396.2, z: -124, yaw: -Math.PI / 2 },
    { x: -393.4, z: -112, yaw: Math.PI / 2 },
    { x: -393.6, z: -98, yaw: Math.PI / 2 },
    { x: -396.0, z: -84, yaw: -Math.PI / 2 },
    { x: -393.8, z: -72, yaw: Math.PI / 2 },
    { x: -374.5, z: -142, yaw: -Math.PI / 2 },
    { x: -371.4, z: -128, yaw: Math.PI / 2 },
    { x: -374.6, z: -116, yaw: -Math.PI / 2 },
    { x: -371.2, z: -102, yaw: Math.PI / 2 },
    { x: -374.4, z: -88, yaw: -Math.PI / 2 },
    { x: -371.5, z: -76, yaw: Math.PI / 2 },
    { x: -352.4, z: -140, yaw: -Math.PI / 2 },
    { x: -349.5, z: -126, yaw: Math.PI / 2 },
    { x: -352.6, z: -110, yaw: -Math.PI / 2 },
    { x: -349.4, z: -94, yaw: Math.PI / 2 },
    { x: -352.5, z: -78, yaw: -Math.PI / 2 },
    // KBS Nandini, Darshini, Sugarcane & Flower Stall queues
    { x: -335.2, z: -146, yaw: -Math.PI / 2 },
    { x: -335.4, z: -143, yaw: -Math.PI / 2 },
    { x: -335.1, z: -125, yaw: -Math.PI / 2 },
    { x: -335.3, z: -122, yaw: -Math.PI / 2 },
    { x: -335.5, z: -103, yaw: -Math.PI / 2 },
    { x: -335.2, z: -100, yaw: -Math.PI / 2 },
    { x: -335.4, z: -81, yaw: -Math.PI / 2 },
    { x: -335.1, z: -78, yaw: -Math.PI / 2 },
    // KBS Rotunda & Skywalk commuters
    { x: -380, z: -48, yaw: 0.4 },
    { x: -366, z: -46, yaw: -0.5 },
    { x: -396, z: -53, yaw: 0.1 },
    { x: -388, z: -53, yaw: -0.2 },
    // KR Market Flower Bazaar shoppers
    { x: -385, z: 292, yaw: 0.3 },
    { x: -376, z: 294, yaw: -0.4 },
    { x: -368, z: 288, yaw: 0.1 },
    // Chinnaswamy Stadium Gate crowd
    { x: -58, z: -242, yaw: Math.PI },
    { x: -52, z: -242, yaw: Math.PI },
  ];
  for (const spot of waiterSpots) {
    const built = buildPedestrianMesh(seed++, pool);
    built.root.position.set(spot.x, 0.2, spot.z);
    built.root.rotation.y = spot.yaw;
    root.add(built.root);

    npcs.push({
      ...built,
      kind: 'bus-waiter',
      path: [],
      pathIndex: 0,
      currentEdge: null,
      segProgress: 0,
      tripSeed: seed,
      curX: spot.x,
      curZ: spot.z,
      curYaw: spot.yaw,
      axis: 'NS',
      avenueCoord: 0,
      sideOffset: 0,
      dir: 1,
      along: 0,
      minAlong: 0,
      maxAlong: 0,
      walkPhase: 0,
      baseSpeed: 0,
      curSpeed: 0,
      waitPhaseOffset: seed * 1.4,
      alertTimer: 0,
    });
  }

  // 3B. Animated KBS Platform & Concourse Commuters + Church Street Night Strollers
  const kbsWalkerConfigs: Array<{ axis: 'NS' | 'EW'; coord: number; sideOffset: number; minAlong: number; maxAlong: number; dir: 1 | -1; startAlong: number }> = [
    { axis: 'NS', coord: -395, sideOffset: 0, minAlong: -152, maxAlong: -62, dir: 1, startAlong: -135 },
    { axis: 'NS', coord: -395, sideOffset: 1.4, minAlong: -152, maxAlong: -62, dir: -1, startAlong: -82 },
    { axis: 'NS', coord: -395, sideOffset: -1.3, minAlong: -152, maxAlong: -62, dir: 1, startAlong: -102 },
    { axis: 'NS', coord: -373, sideOffset: -1.2, minAlong: -152, maxAlong: -62, dir: 1, startAlong: -120 },
    { axis: 'NS', coord: -373, sideOffset: 1.2, minAlong: -152, maxAlong: -62, dir: -1, startAlong: -70 },
    { axis: 'NS', coord: -373, sideOffset: 0.4, minAlong: -152, maxAlong: -62, dir: 1, startAlong: -95 },
    { axis: 'NS', coord: -351, sideOffset: -1.1, minAlong: -152, maxAlong: -62, dir: 1, startAlong: -144 },
    { axis: 'NS', coord: -351, sideOffset: 1.1, minAlong: -152, maxAlong: -62, dir: -1, startAlong: -90 },
    { axis: 'NS', coord: -337, sideOffset: 0, minAlong: -152, maxAlong: -68, dir: 1, startAlong: -130 },
    { axis: 'EW', coord: -56, sideOffset: 0, minAlong: -408, maxAlong: -336, dir: 1, startAlong: -385 },
    // Church St & Udupi Corner evening crowd promenade (REF-08 / REF-17)
    { axis: 'EW', coord: 110, sideOffset: 5.8, minAlong: -172, maxAlong: -34, dir: 1, startAlong: -120 },
    { axis: 'EW', coord: 110, sideOffset: -5.8, minAlong: -172, maxAlong: -34, dir: -1, startAlong: -92 },
    { axis: 'EW', coord: 110, sideOffset: 5.4, minAlong: -172, maxAlong: -34, dir: -1, startAlong: -58 },
    { axis: 'EW', coord: 110, sideOffset: -5.4, minAlong: -172, maxAlong: -34, dir: 1, startAlong: -148 },
  ];
  for (const kw of kbsWalkerConfigs) {
    const built = buildPedestrianMesh(seed++, pool);
    const x = kw.axis === 'NS' ? kw.coord + kw.sideOffset : kw.startAlong;
    const z = kw.axis === 'NS' ? kw.startAlong : kw.coord + kw.sideOffset;
    const yaw = kw.axis === 'NS' ? (kw.dir === 1 ? 0 : Math.PI) : kw.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    built.root.position.set(x, 0.36, z);
    built.root.rotation.y = yaw;
    root.add(built.root);
    npcs.push({
      ...built,
      kind: 'sidewalk',
      path: [],
      pathIndex: 0,
      currentEdge: null,
      segProgress: 0,
      tripSeed: seed,
      curX: x,
      curZ: z,
      curYaw: yaw,
      axis: kw.axis,
      avenueCoord: kw.coord,
      sideOffset: kw.sideOffset,
      dir: kw.dir,
      along: kw.startAlong,
      minAlong: kw.minAlong,
      maxAlong: kw.maxAlong,
      walkPhase: seed * 0.9,
      baseSpeed: 1.32 + (seed % 4) * 0.12,
      curSpeed: 1.35,
      waitPhaseOffset: seed * 0.5,
      alertTimer: 0,
    });
  }

  // 4. Bengaluru Traffic Police NPCs at major signal corners & busy junctions
  const policeSpots: Array<{ x: number; z: number; yaw: number }> = [
    { x: -208, z: -13, yaw: -Math.PI / 4 },
    { x: -208, z: -208, yaw: -Math.PI / 4 },
    { x: -14, z: 14, yaw: (Math.PI * 3) / 4 },
    { x: 13, z: 427, yaw: -Math.PI / 4 },
    { x: 208, z: -13, yaw: Math.PI / 4 },
    { x: 208, z: -208, yaw: Math.PI / 4 },
    { x: -427, z: -13, yaw: -Math.PI / 4 },
    { x: 13, z: -427, yaw: (Math.PI * 3) / 4 },
    { x: -103, z: 103, yaw: -Math.PI / 4 },
    { x: 427, z: 13, yaw: Math.PI / 4 },
    { x: 13, z: 208, yaw: -Math.PI / 4 },
    { x: -208, z: 208, yaw: Math.PI / 4 },
  ];
  for (const ps of policeSpots) {
    const built = buildPedestrianMesh(seed++, pool, true);
    built.root.position.set(ps.x, 0.2, ps.z);
    built.root.rotation.y = ps.yaw;
    root.add(built.root);

    npcs.push({
      ...built,
      kind: 'traffic-police',
      path: [],
      pathIndex: 0,
      currentEdge: null,
      segProgress: 0,
      tripSeed: seed,
      curX: ps.x,
      curZ: ps.z,
      curYaw: ps.yaw,
      axis: 'NS',
      avenueCoord: 0,
      sideOffset: 0,
      dir: 1,
      along: 0,
      minAlong: 0,
      maxAlong: 0,
      walkPhase: 0,
      baseSpeed: 0,
      curSpeed: 0,
      waitPhaseOffset: seed * 1.9,
      alertTimer: 0,
    });
  }

  function advanceWalkerDestination(npc: PedestrianNpc): void {
    const curNodeId = npc.path[npc.pathIndex] ?? graph.nodeIds[0];
    npc.tripSeed += 13;
    const nextGoal = pickNextPedestrianGoal(graph, curNodeId, npc.tripSeed);
    const nextPath = findPedestrianPath(graph, curNodeId, nextGoal);
    if (nextPath.length >= 2) {
      npc.path = nextPath;
      npc.pathIndex = 0;
      npc.segProgress = 0;
      const e = (graph.edges.get(nextPath[0]) ?? []).find((ed) => ed.to === nextPath[1]) ?? null;
      npc.currentEdge = e;
    }
  }

  function notifyPlayerHonk(playerX: number, playerZ: number): void {
    for (const npc of npcs) {
      const d = Math.hypot(npc.root.position.x - playerX, npc.root.position.z - playerZ);
      if (d < 26) {
        npc.alertTimer = 2.4;
      }
    }
  }

  let visibleCount = 0;
  let frustumCulledCount = 0;

  function update(
    dt: number,
    elapsedTime: number,
    playerX: number,
    playerZ: number,
    isSignalGreenFor: (ax: number, az: number, axis: 'NS' | 'EW') => boolean,
    perfMode = false,
    frustum?: THREE.Frustum,
    visDistOverride?: number,
    animDistOverride?: number,
    weather: WeatherMode = 'sunny',
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    const visDist = visDistOverride ?? (perfMode ? 115 : 185);
    const animDist = animDistOverride ?? (perfMode ? 70 : 125);
    const VIS_DIST_SQ = visDist * visDist;
    const ANIM_DIST_SQ = animDist * animDist;
    const isRain = weather === 'rain';
    visibleCount = 0;
    frustumCulledCount = 0;

    for (const npc of npcs) {
      if (npc.alertTimer > 0) {
        npc.alertTimer = Math.max(0, npc.alertTimer - clampedDt);
      }

      if (npc.umbrellaGroup && npc.umbrellaGroup.visible !== isRain) {
        npc.umbrellaGroup.visible = isRain;
      }

      if (npc.kind === 'bus-waiter' || npc.kind === 'traffic-police') {
        const dx = npc.curX - playerX;
        const dz = npc.curZ - playerZ;
        const distSq = dx * dx + dz * dz;
        let vis = distSq < VIS_DIST_SQ;
        if (vis && frustum) {
          _npcSphere.center.set(npc.curX, npc.root.position.y + 0.9, npc.curZ);
          if (!frustum.intersectsSphere(_npcSphere)) {
            vis = false;
            frustumCulledCount += 1;
          }
        }
        if (npc.root.visible !== vis) npc.root.visible = vis;
        if (!vis) continue;
        visibleCount += 1;
        if (distSq < ANIM_DIST_SQ) {
          if (npc.kind === 'traffic-police') {
            npc.rightArm.rotation.x =
              -0.8 + Math.sin(elapsedTime * 3.6 + npc.waitPhaseOffset) * 0.42;
            npc.leftArm.rotation.x = Math.sin(elapsedTime * 1.4 + npc.waitPhaseOffset) * 0.08;
            npc.headGroup.rotation.y = Math.sin(elapsedTime * 1.1 + npc.waitPhaseOffset) * 0.35;
          } else {
            const idleSway = Math.sin(elapsedTime * 1.4 + npc.waitPhaseOffset) * 0.04;
            npc.leftArm.rotation.x = idleSway;
            npc.rightArm.rotation.x =
              isRain && npc.umbrellaGroup ? -0.85 : -idleSway * 0.8;
            npc.headGroup.rotation.y = Math.sin(elapsedTime * 0.8 + npc.waitPhaseOffset) * 0.25;
          }
        }
        continue;
      }

      let activeSpeed = npc.baseSpeed;
      let groundY = 0.2;
      let targetYaw = npc.curYaw;
      let waitingAtCrosswalk = false;

      if (npc.kind === 'graph-walker') {
        if (!npc.currentEdge || npc.pathIndex >= npc.path.length - 1) {
          advanceWalkerDestination(npc);
        }

        const fromId = npc.path[npc.pathIndex];
        const toId = npc.path[npc.pathIndex + 1];
        const fromNode = graph.nodes.get(fromId);
        const toNode = graph.nodes.get(toId);
        const edge = npc.currentEdge;

        if (fromNode && toNode && edge) {
          targetYaw = Math.atan2(toNode.x - fromNode.x, toNode.z - fromNode.z);

          if (edge.kind === 'crosswalk') {
            const atCurbStart = npc.segProgress < 0.08;
            const inRoadway = npc.segProgress >= 0.08 && npc.segProgress <= 0.92;
            const signalSafe =
              edge.signalAx !== undefined &&
              edge.signalAz !== undefined &&
              edge.crossAxis !== undefined
                ? isSignalGreenFor(edge.signalAx, edge.signalAz, edge.crossAxis)
                : true;
            const playerDistSq =
              (npc.curX - playerX) * (npc.curX - playerX) +
              (npc.curZ - playerZ) * (npc.curZ - playerZ);

            if (atCurbStart && (!signalSafe || playerDistSq < 9.5 * 9.5)) {
              activeSpeed = 0;
              waitingAtCrosswalk = true;
            } else if (inRoadway) {
              activeSpeed =
                npc.baseSpeed * (npc.alertTimer > 0 || playerDistSq < 12 * 12 ? 1.48 : 1.18);
            }
            groundY = inRoadway ? 0.03 : 0.2;
          } else {
            groundY = 0.2;
          }

          npc.curSpeed = THREE.MathUtils.damp(npc.curSpeed, activeSpeed, 7.5, clampedDt);
          const stepMeters = npc.curSpeed * clampedDt;
          npc.segProgress += stepMeters / Math.max(1, edge.length);

          if (npc.segProgress >= 1) {
            npc.pathIndex += 1;
            npc.segProgress = 0;
            if (npc.pathIndex >= npc.path.length - 1) {
              advanceWalkerDestination(npc);
            } else {
              const curId = npc.path[npc.pathIndex];
              const nxtId = npc.path[npc.pathIndex + 1];
              npc.currentEdge =
                (graph.edges.get(curId) ?? []).find((ed) => ed.to === nxtId) ?? null;
            }
          }

          const updatedFrom = graph.nodes.get(npc.path[npc.pathIndex]) ?? fromNode;
          const updatedTo = graph.nodes.get(npc.path[npc.pathIndex + 1]) ?? toNode;
          npc.curX = THREE.MathUtils.lerp(updatedFrom.x, updatedTo.x, npc.segProgress);
          npc.curZ = THREE.MathUtils.lerp(updatedFrom.z, updatedTo.z, npc.segProgress);
          npc.curYaw = lerpYawAngle(npc.curYaw, targetYaw, Math.min(1, clampedDt * 7.5));
          activeSpeed = npc.curSpeed;
        }
      } else {
        // Secondary street sidewalk stroller
        const nextAlong = npc.along + npc.dir * npc.baseSpeed * clampedDt;
        if (nextAlong >= npc.maxAlong) {
          npc.dir = -1;
        } else if (nextAlong <= npc.minAlong) {
          npc.dir = 1;
        }
        npc.along += npc.dir * activeSpeed * clampedDt;

        const nearestCross = AVENUE_COORDS.reduce(
          (best, c) => (Math.abs(npc.along - c) < Math.abs(npc.along - best) ? c : best),
          AVENUE_COORDS[0],
        );
        if (Math.abs(npc.along - nearestCross) < 13.8) {
          npc.dir = npc.along >= nearestCross ? 1 : -1;
        }

        const x = npc.axis === 'NS' ? npc.avenueCoord + npc.sideOffset : npc.along;
        const z = npc.axis === 'NS' ? npc.along : npc.avenueCoord + npc.sideOffset;
        targetYaw =
          npc.axis === 'NS'
            ? npc.dir === 1
              ? 0
              : Math.PI
            : npc.dir === 1
              ? Math.PI / 2
              : -Math.PI / 2;
        npc.curYaw = lerpYawAngle(npc.curYaw, targetYaw, Math.min(1, clampedDt * 8));
        npc.curX = x;
        npc.curZ = z;
      }

      // Distance + Camera Frustum culling + limb animation LOD
      const dx = npc.curX - playerX;
      const dz = npc.curZ - playerZ;
      const distSq = dx * dx + dz * dz;
      let vis = distSq < VIS_DIST_SQ;
      if (vis && frustum) {
        _npcSphere.center.set(npc.curX, groundY + 0.9, npc.curZ);
        if (!frustum.intersectsSphere(_npcSphere)) {
          vis = false;
          frustumCulledCount += 1;
        }
      }
      if (npc.root.visible !== vis) npc.root.visible = vis;
      if (!vis) continue;
      visibleCount += 1;

      npc.root.position.set(npc.curX, groundY, npc.curZ);
      npc.root.rotation.y = npc.curYaw;

      if (distSq < ANIM_DIST_SQ) {
        const holdingUmbrella = isRain && npc.umbrellaGroup !== null;
        if (activeSpeed > 0.14) {
          npc.walkPhase += activeSpeed * clampedDt * 3.15;
          const swing = Math.sin(npc.walkPhase) * 0.56;
          npc.leftLeg.rotation.x = swing;
          npc.rightLeg.rotation.x = -swing;
          npc.leftArm.rotation.x = -swing * 0.72;
          npc.rightArm.rotation.x = holdingUmbrella ? -0.85 : swing * 0.72;
          npc.torsoGroup.rotation.x = 0.06;
          npc.headGroup.rotation.y =
            npc.alertTimer > 0
              ? Math.sin(elapsedTime * 6.5 + npc.waitPhaseOffset) * 0.45
              : Math.sin(elapsedTime * 0.9 + npc.waitPhaseOffset) * 0.12;
          npc.root.position.y = groundY + Math.abs(Math.sin(npc.walkPhase)) * 0.036;
        } else {
          npc.leftLeg.rotation.x = THREE.MathUtils.damp(npc.leftLeg.rotation.x, 0, 8, clampedDt);
          npc.rightLeg.rotation.x = THREE.MathUtils.damp(npc.rightLeg.rotation.x, 0, 8, clampedDt);
          npc.leftArm.rotation.x = THREE.MathUtils.damp(npc.leftArm.rotation.x, 0, 8, clampedDt);
          npc.rightArm.rotation.x = holdingUmbrella
            ? -0.85
            : THREE.MathUtils.damp(npc.rightArm.rotation.x, 0, 8, clampedDt);
          npc.torsoGroup.rotation.x = THREE.MathUtils.damp(npc.torsoGroup.rotation.x, 0, 8, clampedDt);
          npc.headGroup.rotation.y = waitingAtCrosswalk
            ? Math.sin(elapsedTime * 1.9 + npc.waitPhaseOffset) * 0.52
            : Math.sin(elapsedTime * 0.7 + npc.waitPhaseOffset) * 0.18;
        }
      }
    }
  }

  function getAgentCounts() {
    let graphWalkers = 0;
    let trafficPolice = 0;
    for (const n of npcs) {
      if (n.kind === 'graph-walker') graphWalkers += 1;
      else if (n.kind === 'traffic-police') trafficPolice += 1;
    }
    return {
      total: npcs.length,
      visible: visibleCount,
      frustumCulled: frustumCulledCount,
      graphWalkers,
      trafficPolice,
    };
  }

  function dispose(): void {
    root.clear();
    pool.shadowGeo.dispose();
    pool.legGeo.dispose();
    pool.shoeGeo.dispose();
    pool.torsoGeo.dispose();
    pool.kurtaSkirtGeo.dispose();
    pool.sareeSkirtGeo.dispose();
    pool.sareePalluGeo.dispose();
    pool.vestGeo.dispose();
    pool.packGeo.dispose();
    pool.bagGeo.dispose();
    pool.sleeveGeo.dispose();
    pool.forearmGeo.dispose();
    pool.headGeo.dispose();
    pool.hairGeo.dispose();
    pool.capGeo.dispose();
    pool.brimGeo.dispose();
    pool.umbrellaShaftGeo.dispose();
    pool.umbrellaCanopyGeo.dispose();
    pool.shadowMat.dispose();
    pool.shirtMats.forEach((m) => m.dispose());
    pool.sareeMats.forEach((m) => m.dispose());
    pool.umbrellaMats.forEach((m) => m.dispose());
    pool.policeShirtMat.dispose();
    pool.pantsMats.forEach((m) => m.dispose());
    pool.policePantsMat.dispose();
    pool.skinMats.forEach((m) => m.dispose());
    pool.hairMat.dispose();
    pool.shoeMat.dispose();
    pool.vestMat.dispose();
    pool.packMats.forEach((m) => m.dispose());
    pool.bagMat.dispose();
    pool.capMat.dispose();
    pool.brimMat.dispose();
  }

  return { root, update, notifyPlayerHonk, getAgentCounts, dispose };
}
