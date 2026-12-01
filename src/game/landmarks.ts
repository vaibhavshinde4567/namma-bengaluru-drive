import * as THREE from 'three';
import { perturbOrganicCanopyGeometry } from './foliage';
import { createClockDialTexture, createSignboardTexture } from './textures';
import {
  createTrafficVehicle,
  TRAFFIC_LIGHT_MATS,
  type BuiltTrafficVehicle,
  type TrafficKind,
} from './vehicles';

import type { AsphaltTextureSet, BuildingFacadeTextureSet } from './textures';

export interface LandmarkAnimations {
  fountainWaterDiscs: THREE.Mesh[];
  aviationBeacons: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export interface VidhanaMonumentBuilt {
  group: THREE.Group;
  fountainDiscs: THREE.Mesh[];
  graniteMat: THREE.MeshStandardMaterial;
  verandaGlowMat: THREE.MeshStandardMaterial;
  globeMat: THREE.MeshStandardMaterial;
  wingAmberMat: THREE.MeshStandardMaterial;
  centerCyanMat: THREE.MeshStandardMaterial;
  wingEmeraldMat: THREE.MeshStandardMaterial;
}

/**
 * Photo-Accurate Procedural Vidhana Soudha Monument (-280, 0, -72) & Ambedkar Veedhi Forecourt
 * Faithful to the Neo-Dravidian Magadi buff granite monument:
 * - 96m span with 3 tiers of deep recessed lit arched colonnade verandas & carved balustrades
 * - 4 stepped square towers (2 outer wings + 2 portico-flanking) with overhanging chhajjas & Kudoo domes
 * - Grand stepped East staircase, fluted portico columns, subtle pediment motto, Tricolour flagpole
 * - Columned circular drum, LatheGeometry ribbed bulbous central dome & 4-Lion Ashoka emblem apex
 * - Front plaza: pointed dark-green spear fence, Dr. B.R. Ambedkar bronze statue, tiered topiaries,
 *   bougainvillea flower beds, twin fountains & vintage multi-globe garden lamps.
 */
export function buildVidhanaSoudhaMonument(
  graniteTex: BuildingFacadeTextureSet,
  grassTex: {
    map: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  },
  waterTex: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture },
  anisotropy: number,
  disposables: Array<{ dispose: () => void }>,
): VidhanaMonumentBuilt {
  const group = new THREE.Group();
  const fountainDiscs: THREE.Mesh[] = [];

  // Authentic Magadi buff / ochre-cream granite palette (never sterile chalk white)
  const graniteMat = new THREE.MeshStandardMaterial({
    color: 0xe3d3b8,
    map: graniteTex.map,
    normalMap: graniteTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    emissive: 0xf59e0b,
    emissiveMap: graniteTex.emissiveMap,
    emissiveIntensity: 0.16,
    roughness: 0.82,
    metalness: 0.04,
  });
  const carvedStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd4c09e,
    map: graniteTex.map,
    normalMap: graniteTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.72,
    metalness: 0.05,
  });
  const corniceStoneMat = new THREE.MeshStandardMaterial({
    color: 0xbba27a,
    roughness: 0.78,
    metalness: 0.05,
  });
  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: 0x1b140d,
    emissive: 0xd97706,
    emissiveIntensity: 0.14,
    roughness: 0.9,
  });
  const warmVerandaGlowMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c1a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.24,
    roughness: 0.75,
  });
  const stepMat = new THREE.MeshStandardMaterial({
    color: 0xb0a088,
    roughness: 0.86,
  });
  const sandstoneMat = new THREE.MeshStandardMaterial({
    color: 0xc8b59b,
    roughness: 0.84,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    roughness: 0.28,
    metalness: 0.84,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x26211c,
    roughness: 0.34,
    metalness: 0.86,
  });
  const ironFenceMat = new THREE.MeshStandardMaterial({
    color: 0x14532d,
    roughness: 0.44,
    metalness: 0.62,
  });

  const palace = new THREE.Group();
  palace.position.set(-280, 0, -72);
  group.add(palace);

  // 1. Wide Ceremonial Granite Plinth (96m span along Z, safely inside protected zone -125..-20)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(33, 2.6, 96), carvedStoneMat);
  plinth.position.set(0, 1.3, 0);
  palace.add(plinth);

  const plinthCornice = new THREE.Mesh(new THREE.BoxGeometry(33.8, 0.45, 96.8), corniceStoneMat);
  plinthCornice.position.set(0, 2.7, 0);
  palace.add(plinthCornice);

  // Grand 42m-wide Ceremonial Stepped East Staircase facing Ambedkar Veedhi
  for (let s = 0; s < 7; s++) {
    const stepW = 40 - s * 0.5;
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.38, stepW), stepMat);
    step.position.set(16.8 + s * 1.05, 2.48 - s * 0.38, 0);
    palace.add(step);
  }
  // Staircase flanking stone cheeks & granite lamp pedestals
  for (const sz of [-19.8, 19.8]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.5, 1.5), carvedStoneMat);
    cheek.position.set(20.2, 1.25, sz);
    const pedestalCap = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 1.8), corniceStoneMat);
    pedestalCap.position.set(23.8, 2.65, sz);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), warmVerandaGlowMat);
    orb.position.set(23.8, 3.25, sz);
    palace.add(cheek, pedestalCap, orb);
  }

  // 2. Main 3-Story Secretariat Wings (South z=-44..-16 & North z=+16..+44) + Recessed Veranda Backing
  const coreBody = new THREE.Mesh(new THREE.BoxGeometry(20, 15.8, 84), graniteMat);
  coreBody.position.set(-4.2, 10.7, 0);
  palace.add(coreBody);

  // Deep shaded lit veranda backing walls for the 3-tier arcades on both wings
  for (const wz of [-27.5, 27.5]) {
    const verandaBack = new THREE.Mesh(new THREE.BoxGeometry(0.8, 14.6, 25), darkRecessMat);
    verandaBack.position.set(6.2, 10.2, wz);
    const verandaFloorGlow = new THREE.Mesh(new THREE.BoxGeometry(2.6, 13.8, 24.4), warmVerandaGlowMat);
    verandaFloorGlow.position.set(6.8, 10.0, wz);
    palace.add(verandaBack, verandaFloorGlow);
  }

  // 3-Tier Arched Veranda Colonnade Bays + Stone Balustrades + Rooftop Merlon Cresting (InstancedMesh)
  const wingZCenters: number[] = [];
  for (let z = -38.5; z <= -16.5; z += 2.75) wingZCenters.push(z);
  for (let z = 16.5; z <= 38.5; z += 2.75) wingZCenters.push(z);

  const floorYs = [4.9, 9.6, 14.3];
  const bayCount = wingZCenters.length * floorYs.length;
  const dummy = new THREE.Object3D();

  const pilasterInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.3, 4.1, 0.55),
    carvedStoneMat,
    bayCount + floorYs.length * 2,
  );
  const archSpandrelInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.35, 1.05, 2.78),
    carvedStoneMat,
    bayCount,
  );
  const balustradeInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.45, 0.95, 2.2),
    corniceStoneMat,
    bayCount,
  );
  const recessWindowInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.35, 2.8, 1.85),
    darkRecessMat,
    bayCount,
  );

  let bIdx = 0;
  for (const fy of floorYs) {
    for (const wz of wingZCenters) {
      dummy.position.set(8.35, fy, wz + 1.37);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pilasterInst.setMatrixAt(bIdx, dummy.matrix);

      dummy.position.set(8.35, fy + 1.82, wz);
      dummy.updateMatrix();
      archSpandrelInst.setMatrixAt(bIdx, dummy.matrix);

      dummy.position.set(8.55, fy - 1.55, wz);
      dummy.updateMatrix();
      balustradeInst.setMatrixAt(bIdx, dummy.matrix);

      dummy.position.set(7.55, fy - 0.1, wz);
      dummy.updateMatrix();
      recessWindowInst.setMatrixAt(bIdx, dummy.matrix);

      bIdx += 1;
    }
  }
  // End pilasters closing the bays cleanly
  for (const fy of floorYs) {
    for (const endZ of [-39.87, 15.13]) {
      dummy.position.set(8.35, fy, endZ);
      dummy.updateMatrix();
      pilasterInst.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  pilasterInst.computeBoundingSphere();
  archSpandrelInst.computeBoundingSphere();
  balustradeInst.computeBoundingSphere();
  recessWindowInst.computeBoundingSphere();
  palace.add(pilasterInst, archSpandrelInst, balustradeInst, recessWindowInst);

  // Horizontal String Courses, Overhanging Chhajja Cornice & Rooftop Merlon Cresting
  for (const cy of [7.15, 11.85, 17.1]) {
    const course = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.55, 86), corniceStoneMat);
    course.position.set(-2.2, cy, 0);
    palace.add(course);
  }
  const roofParapet = new THREE.Mesh(new THREE.BoxGeometry(21.6, 1.1, 84.5), carvedStoneMat);
  roofParapet.position.set(-2.6, 17.9, 0);
  palace.add(roofParapet);

  // Carved rooftop merlons / Kalasha battlements along East skyline (reference photos show ornate crenellated roofline)
  const merlonPositionsZ: number[] = [];
  for (let z = -39.5; z <= -16.5; z += 2.3) merlonPositionsZ.push(z);
  for (let z = 16.5; z <= 39.5; z += 2.3) merlonPositionsZ.push(z);
  const merlonInst = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.55, 1.35, 4),
    carvedStoneMat,
    merlonPositionsZ.length,
  );
  merlonPositionsZ.forEach((mz, idx) => {
    dummy.position.set(8.2, 19.0, mz);
    dummy.rotation.set(0, Math.PI / 4, 0);
    dummy.scale.set(0.85, 1, 1.1);
    dummy.updateMatrix();
    merlonInst.setMatrixAt(idx, dummy.matrix);
  });
  merlonInst.computeBoundingSphere();
  palace.add(merlonInst);

  // Helper: Stepped Neo-Dravidian Tower with overhanging Chhajja Eaves & Ribbed Bulbous Kudoo Dome
  const buildNeoDravidianTower = (
    tx: number,
    tz: number,
    widthX: number,
    widthZ: number,
    topY: number,
    domeRadius: number,
    hasLatticeWindow: boolean,
  ) => {
    const tower = new THREE.Group();
    tower.position.set(tx, 0, tz);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(widthX, topY, widthZ), graniteMat);
    shaft.position.y = topY * 0.5 + 2.4;
    tower.add(shaft);

    // Overhanging Neo-Dravidian Chhajja Eaves + Cornice Collar
    const chhajja = new THREE.Mesh(
      new THREE.BoxGeometry(widthX + 2.4, 0.68, widthZ + 2.4),
      corniceStoneMat,
    );
    chhajja.position.y = topY + 2.3;
    const upperNeck = new THREE.Mesh(
      new THREE.BoxGeometry(widthX * 0.82, 2.2, widthZ * 0.82),
      carvedStoneMat,
    );
    upperNeck.position.y = topY + 3.6;
    const upperEave = new THREE.Mesh(
      new THREE.BoxGeometry(widthX * 0.94, 0.52, widthZ * 0.94),
      corniceStoneMat,
    );
    upperEave.position.y = topY + 4.8;
    tower.add(chhajja, upperNeck, upperEave);

    if (hasLatticeWindow) {
      const latticeFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 6.6, widthZ * 0.48),
        corniceStoneMat,
      );
      latticeFrame.position.set(widthX * 0.5 + 0.02, 11.4, 0);
      const lattice = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 5.8, widthZ * 0.4),
        darkRecessMat,
      );
      lattice.position.set(widthX * 0.5 + 0.08, 11.4, 0);
      // Crisp stone window mullions across the tall tower window (visible in Photo 2 & 3)
      for (const mOff of [-1.2, 0, 1.2]) {
        const mullion = new THREE.Mesh(
          new THREE.BoxGeometry(0.44, 5.8, 0.16),
          carvedStoneMat,
        );
        mullion.position.set(widthX * 0.5 + 0.1, 11.4, mOff);
        tower.add(mullion);
      }
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.5, widthZ * 0.56),
        corniceStoneMat,
      );
      canopy.position.set(widthX * 0.5 + 0.5, 15.0, 0);
      tower.add(latticeFrame, lattice, canopy);
    }

    // Columned tower drum + LatheGeometry ribbed bulbous dome + brass kalasha spire
    const tDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(domeRadius * 0.92, domeRadius * 1.05, 2.4, 16),
      carvedStoneMat,
    );
    tDrum.position.y = topY + 6.1;

    const kProfile = [
      new THREE.Vector2(domeRadius * 0.94, 0.0),
      new THREE.Vector2(domeRadius * 1.04, 0.9),
      new THREE.Vector2(domeRadius * 0.96, 2.0),
      new THREE.Vector2(domeRadius * 0.72, 3.1),
      new THREE.Vector2(domeRadius * 0.34, 3.85),
      new THREE.Vector2(domeRadius * 0.16, 4.35),
      new THREE.Vector2(0.0, 4.6),
    ];
    const tDome = new THREE.Mesh(new THREE.LatheGeometry(kProfile, 20), carvedStoneMat);
    tDome.position.y = topY + 7.2;

    const tFinial = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.9, 10), brassMat);
    tFinial.position.y = topY + 12.6;
    tower.add(tDrum, tDome, tFinial);

    palace.add(tower);
  };

  // 3. Four Iconic Towers from Reference Photos:
  // Two grand outer corner wing pavilions (z = -43, +43) + Two portico-flanking inner towers (z = -14.5, +14.5)
  buildNeoDravidianTower(0.5, -42.8, 17.5, 12.2, 16.4, 3.2, true);
  buildNeoDravidianTower(0.5, 42.8, 17.5, 12.2, 16.4, 3.2, true);
  buildNeoDravidianTower(4.8, -14.5, 12.5, 6.2, 17.6, 2.5, true);
  buildNeoDravidianTower(4.8, 14.5, 12.5, 6.2, 17.6, 2.5, true);

  // 4. Grand Central East Portico (Double Colonnade of Tall Fluted Granite Columns + Pediment + Tricolour)
  const porticoLoggia = new THREE.Mesh(new THREE.BoxGeometry(1.2, 14.2, 23), warmVerandaGlowMat);
  porticoLoggia.position.set(6.4, 9.7, 0);
  palace.add(porticoLoggia);

  for (const rowX of [10.4, 13.8]) {
    for (let z = -10.5; z <= 10.5; z += 4.2) {
      const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.85, 1.35), corniceStoneMat);
      basePlinth.position.set(rowX, 3.02, z);
      const colShaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.54, 12.1, 14),
        carvedStoneMat,
      );
      colShaft.position.set(rowX, 9.5, z);
      const colCapital = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.72, 1.42), corniceStoneMat);
      colCapital.position.set(rowX, 15.85, z);
      palace.add(basePlinth, colShaft, colCapital);
    }
  }

  // Portico Pediment + Overhanging Eave + Crisp 1024x160 Carved Inscription ("GOVERNMENT WORK IS GOD'S WORK")
  const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(11.0, 2.5, 24.4), graniteMat);
  porticoRoof.position.set(10.0, 17.6, 0);
  const porticoEave = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.52, 25.2), corniceStoneMat);
  porticoEave.position.set(10.2, 16.1, 0);
  const porticoCrest = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.4, 22.8), carvedStoneMat);
  porticoCrest.position.set(14.5, 19.4, 0);
  const porticoApexCrown = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 5.8), corniceStoneMat);
  porticoApexCrown.position.set(14.5, 20.6, 0);
  palace.add(porticoRoof, porticoEave, porticoCrest, porticoApexCrown);

  const mottoCanvas = document.createElement('canvas');
  mottoCanvas.width = 1024;
  mottoCanvas.height = 160;
  const mctx = mottoCanvas.getContext('2d')!;
  mctx.fillStyle = '#c9b48f';
  mctx.fillRect(0, 0, 1024, 160);
  mctx.strokeStyle = '#7c6747';
  mctx.lineWidth = 6;
  mctx.strokeRect(8, 8, 1008, 144);
  mctx.fillStyle = '#3b2d1c';
  mctx.textAlign = 'center';
  mctx.font = 'bold 34px sans-serif';
  mctx.fillText('ಸರ್ಕಾರದ ಕೆಲಸ ದೇವರ ಕೆಲಸ', 512, 62);
  mctx.font = 'bold 42px serif';
  mctx.fillText("GOVERNMENT WORK IS GOD'S WORK", 512, 122);
  const mottoTex = new THREE.CanvasTexture(mottoCanvas);
  mottoTex.colorSpace = THREE.SRGBColorSpace;
  mottoTex.anisotropy = anisotropy;
  disposables.push(mottoTex);
  const mottoBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(18.6, 2.15),
    new THREE.MeshBasicMaterial({ map: mottoTex }),
  );
  mottoBoard.position.set(15.66, 17.65, 0);
  mottoBoard.rotation.y = Math.PI / 2;
  palace.add(mottoBoard);

  // Indian Tricolour Flagpole rising above the portico ridge (prominent in Photo 3)
  const porticoFlagPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.12, 8.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.25 }),
  );
  porticoFlagPole.position.set(14.2, 24.6, 0);
  palace.add(porticoFlagPole);
  const tricolourBands = [0xf97316, 0xffffff, 0x16a34a];
  tricolourBands.forEach((hex, idx) => {
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.55, 2.7),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55 }),
    );
    band.position.set(14.2, 28.2 - idx * 0.55, 1.4);
    palace.add(band);
  });

  // 5. Grand Central Columned Circular Drum + Bulbous Ribbed Dome + 4-Lion Ashoka Capital Emblem
  const drumBase = new THREE.Mesh(new THREE.BoxGeometry(16.5, 2.4, 16.5), graniteMat);
  drumBase.position.set(2.0, 19.6, 0);
  const drumCore = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.3, 5.2, 24), darkRecessMat);
  drumCore.position.set(2.0, 23.2, 0);
  palace.add(drumBase, drumCore);

  // 16 slender granite columns ringing the circular drum gallery (visible in Photo 1 & 3)
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.9, 8), carvedStoneMat);
    col.position.set(2.0 + Math.cos(ang) * 7.25, 23.2, Math.sin(ang) * 7.25);
    palace.add(col);
  }
  const drumCollar = new THREE.Mesh(new THREE.CylinderGeometry(7.9, 7.6, 0.9, 24), corniceStoneMat);
  drumCollar.position.set(2.0, 26.0, 0);
  palace.add(drumCollar);

  const centralDomeProfile = [
    new THREE.Vector2(6.9, 0.0),
    new THREE.Vector2(7.35, 1.5),
    new THREE.Vector2(7.1, 3.2),
    new THREE.Vector2(5.9, 5.1),
    new THREE.Vector2(3.8, 6.7),
    new THREE.Vector2(1.75, 7.65),
    new THREE.Vector2(1.15, 8.3),
    new THREE.Vector2(0.0, 8.6),
  ];
  const centralDome = new THREE.Mesh(new THREE.LatheGeometry(centralDomeProfile, 28), carvedStoneMat);
  centralDome.position.set(2.0, 26.4, 0);
  palace.add(centralDome);

  // 12 Carved Stone Ribs wrapping the Central Dome for authentic Kudoo silhouette
  for (let r = 0; r < 12; r++) {
    const rang = (r / 12) * Math.PI * 2;
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(6.55, 0.14, 6, 18, Math.PI * 0.44),
      corniceStoneMat,
    );
    rib.position.set(2.0, 27.6, 0);
    rib.rotation.y = rang;
    palace.add(rib);
  }

  // Sculpted 4-Lion Ashoka National Emblem atop the central dome apex (Photo 2 & 3)
  const emblemAbacus = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.85, 16), brassMat);
  emblemAbacus.position.set(2.0, 35.2, 0);
  palace.add(emblemAbacus);
  for (let l = 0; l < 4; l++) {
    const lang = (l / 4) * Math.PI * 2;
    const lionBody = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.45, 0.55), brassMat);
    lionBody.position.set(2.0 + Math.cos(lang) * 0.45, 36.25, Math.sin(lang) * 0.45);
    lionBody.rotation.y = -lang;
    const lionHead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 8), brassMat);
    lionHead.position.set(2.0 + Math.cos(lang) * 0.54, 37.1, Math.sin(lang) * 0.54);
    palace.add(lionBody, lionHead);
  }

  // 6. EXACT FRONT OF VIDHANA SOUDHA (x = -234.5..-258, z = -121..-23)
  // Textured lush garden turf + sandstone paths
  const lawnMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: grassTex.map,
    normalMap: grassTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: grassTex.roughnessMap,
    roughness: 0.94,
  });
  const forecourtLawn = new THREE.Mesh(new THREE.PlaneGeometry(24.5, 98), lawnMat);
  forecourtLawn.rotation.x = -Math.PI / 2;
  forecourtLawn.position.set(-246.2, 0.01, -72);
  group.add(forecourtLawn);

  const ceremonialWalk = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.08, 16), sandstoneMat);
  ceremonialWalk.position.set(-245.5, 0.04, -72);
  const lateralWalk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.07, 94), sandstoneMat);
  lateralWalk.position.set(-254.0, 0.035, -72);
  group.add(ceremonialWalk, lateralWalk);

  // Pointed Dark-Green Wrought-Iron Spear Fence along Ambedkar Veedhi Promenade (x = -234.6, Photos 2 & 3)
  const fenceSpanZs: number[] = [];
  for (let z = -120; z <= -24; z += 4) {
    // Leave main ceremonial gate open directly in front of the portico (-78..-66)
    if (z >= -78 && z <= -66) continue;
    fenceSpanZs.push(z);
  }
  const fPostInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.24, 1.55, 0.24),
    ironFenceMat,
    fenceSpanZs.length,
  );
  const fRailInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.1, 0.08, 4.0),
    ironFenceMat,
    fenceSpanZs.length * 2,
  );
  const spearsPerSpan = 6;
  const fSpearInst = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.06, 1.38, 6),
    ironFenceMat,
    fenceSpanZs.length * spearsPerSpan,
  );
  fenceSpanZs.forEach((fz, sIdx) => {
    dummy.position.set(-234.6, 0.78, fz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    fPostInst.setMatrixAt(sIdx, dummy.matrix);

    dummy.position.set(-234.6, 0.34, fz + 2.0);
    dummy.updateMatrix();
    fRailInst.setMatrixAt(sIdx * 2, dummy.matrix);
    dummy.position.set(-234.6, 1.16, fz + 2.0);
    dummy.updateMatrix();
    fRailInst.setMatrixAt(sIdx * 2 + 1, dummy.matrix);

    for (let k = 0; k < spearsPerSpan; k++) {
      dummy.position.set(-234.6, 0.76, fz + 0.45 + k * 0.62);
      dummy.updateMatrix();
      fSpearInst.setMatrixAt(sIdx * spearsPerSpan + k, dummy.matrix);
    }
  });
  fPostInst.computeBoundingSphere();
  fRailInst.computeBoundingSphere();
  fSpearInst.computeBoundingSphere();
  group.add(fPostInst, fRailInst, fSpearInst);

  // Dr. B.R. Ambedkar Bronze Statue on Stepped Granite Plinth (Photo 2) facing Ambedkar Veedhi
  const ambedkarGroup = new THREE.Group();
  ambedkarGroup.position.set(-240.5, 0, -90);
  const ambSteps1 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.45, 5.2), sandstoneMat);
  ambSteps1.position.y = 0.22;
  const ambSteps2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.45, 3.8), sandstoneMat);
  ambSteps2.position.y = 0.66;
  const ambPedestal = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.7, 2.1), carvedStoneMat);
  ambPedestal.position.y = 2.2;
  const ambPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 1.15), bronzeMat);
  ambPlaque.position.set(1.06, 2.35, 0);
  // Bronze standing statue facing +X (East toward Ambedkar Veedhi)
  const ambLegs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, 0.7), bronzeMat);
  ambLegs.position.y = 4.2;
  const ambCoat = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 1.4, 10), bronzeMat);
  ambCoat.position.y = 5.45;
  const ambHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bronzeMat);
  ambHead.position.y = 6.4;
  const ambArmPoint = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 0.16), bronzeMat);
  ambArmPoint.position.set(0.55, 5.75, 0.24);
  ambArmPoint.rotation.z = 0.14;
  const ambBook = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.22), bronzeMat);
  ambBook.position.set(0.25, 5.15, -0.34);
  ambedkarGroup.add(
    ambSteps1,
    ambSteps2,
    ambPedestal,
    ambPlaque,
    ambLegs,
    ambCoat,
    ambHead,
    ambArmPoint,
    ambBook,
  );
  group.add(ambedkarGroup);

  // Ornamental Organic Tiered Topiary Cypresses & Red/Pink Bougainvillea Flower Beds (REF-01, REF-02)
  const topiaryBaseMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.86 });
  const topiaryTopMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.84 });
  const flowerBedMat = new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.88 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9 });
  const topiaryLowGeo = perturbOrganicCanopyGeometry(new THREE.SphereGeometry(1.12, 12, 8), 4.1, 0.16, 0.86);
  const topiaryMidGeo = perturbOrganicCanopyGeometry(new THREE.SphereGeometry(0.84, 12, 8), 8.7, 0.18, 1.05);
  const topiaryCrownGeo = perturbOrganicCanopyGeometry(new THREE.SphereGeometry(0.56, 12, 8), 12.3, 0.16, 1.35);
  disposables.push(topiaryLowGeo, topiaryMidGeo, topiaryCrownGeo, topiaryBaseMat, topiaryTopMat, flowerBedMat, hedgeMat);

  const topiaryCoords: Array<[number, number, number]> = [
    [-238.5, -45, 1.05],
    [-238.5, -59, 1.15],
    [-238.5, -85, 1.1],
    [-238.5, -99, 1.0],
    [-242.5, -108, 1.2],
    [-242.5, -36, 1.2],
    [-250.5, -44, 0.95],
    [-250.5, -100, 0.95],
  ];
  for (const [tx, tz, sc] of topiaryCoords) {
    const lowTier = new THREE.Mesh(topiaryLowGeo, topiaryBaseMat);
    lowTier.scale.setScalar(sc);
    lowTier.position.set(tx, 0.88 * sc, tz);
    const midTier = new THREE.Mesh(topiaryMidGeo, topiaryTopMat);
    midTier.scale.setScalar(sc);
    midTier.position.set(tx, 1.78 * sc, tz);
    const highTier = new THREE.Mesh(topiaryCrownGeo, topiaryTopMat);
    highTier.scale.setScalar(sc);
    highTier.position.set(tx, 2.55 * sc, tz);
    group.add(lowTier, midTier, highTier);
  }

  for (const bz of [-110, -96, -84, -60, -46, -34]) {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.36, 7.6), flowerBedMat);
    bed.position.set(-238.6, 0.18, bz);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.24, 8.1), hedgeMat);
    trim.position.set(-238.6, 0.12, bz);
    group.add(trim, bed);
  }

  // Twin Lotus Fountains + Vintage Triple-Globe Garden Lampposts
  for (const fz of [-92, -52]) {
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.58, 20), carvedStoneMat);
    basin.position.set(-247.5, 0.29, fz);
    const waterDisc = new THREE.Mesh(
      new THREE.CircleGeometry(3.8, 20),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        map: waterTex.map,
        normalMap: waterTex.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.12,
        metalness: 0.15,
        clearcoat: 0.9,
      }),
    );
    waterDisc.rotation.x = -Math.PI / 2;
    waterDisc.position.set(-247.5, 0.6, fz);
    fountainDiscs.push(waterDisc);
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 1.35, 12), carvedStoneMat);
    tier.position.set(-247.5, 0.95, fz);
    group.add(basin, waterDisc, tier);
  }

  const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.35 });
  const globeMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfde68a,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  for (const lz of [-108, -82, -62, -36]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 4.2, 8), lampPostMat);
    post.position.set(-236.2, 2.1, lz);
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.25), lampPostMat);
    crossBar.position.set(-236.2, 4.0, lz);
    const gMid = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), globeMat);
    gMid.position.set(-236.2, 4.45, lz);
    const gL = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 8), globeMat);
    gL.position.set(-236.2, 4.2, lz - 0.56);
    const gR = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 8), globeMat);
    gR.position.set(-236.2, 4.2, lz + 0.56);
    group.add(post, crossBar, gMid, gL, gR);
  }

  // Tricolor dusk/night architectural floodlight accents inside colonnade & dome gallery (REF-16)
  const wingAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.0,
    roughness: 0.6,
  });
  const centerCyanMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.0,
    roughness: 0.6,
  });
  const wingEmeraldMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 0.0,
    roughness: 0.6,
  });
  disposables.push(wingAmberMat, centerCyanMat, wingEmeraldMat);

  const northAmberFlood = new THREE.Mesh(new THREE.BoxGeometry(0.4, 12.2, 23.5), wingAmberMat);
  northAmberFlood.position.set(7.6, 10.2, -27.5);
  const southEmeraldFlood = new THREE.Mesh(new THREE.BoxGeometry(0.4, 12.2, 23.5), wingEmeraldMat);
  southEmeraldFlood.position.set(7.6, 10.2, 27.5);
  const domeCyanFlood = new THREE.Mesh(new THREE.CylinderGeometry(6.95, 7.1, 4.4, 20, 1, true), centerCyanMat);
  domeCyanFlood.position.set(2.0, 23.2, 0);
  palace.add(northAmberFlood, southEmeraldFlood, domeCyanFlood);

  return {
    group,
    fountainDiscs,
    graniteMat,
    verandaGlowMat: warmVerandaGlowMat,
    globeMat,
    wingAmberMat,
    centerCyanMat,
    wingEmeraldMat,
  };
}

/**
 * Refined Procedural Cubbon Park Architecture & Heritage Grounds:
 * - Attara Kacheri (Karnataka High Court) facing Vidhana Soudha
 * - State Central Library (Seshadri Iyer Memorial Hall)
 * - Cubbon Park Victorian Bandstand + Red-Laterite Walking Trails
 */
export function buildCubbonParkLandmarks(
  heritageTex: BuildingFacadeTextureSet,
  anisotropy: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const group = new THREE.Group();

  const redHeritageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: heritageTex.map,
    normalMap: heritageTex.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.78,
  });
  const whiteStoneMat = new THREE.MeshStandardMaterial({
    color: 0xfafaf9,
    roughness: 0.62,
    metalness: 0.05,
  });
  const mangaloreTileMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.74,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.58,
  });
  const lateriteMat = new THREE.MeshStandardMaterial({
    color: 0x9a3412,
    roughness: 0.94,
  });

  // 0. Red-laterite heritage walking trails criss-crossing Cubbon Park
  const trailEW = new THREE.Mesh(new THREE.BoxGeometry(168, 0.04, 4.2), lateriteMat);
  trailEW.position.set(-112, 0.01, -76);
  const trailNS = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.04, 168), lateriteMat);
  trailNS.position.set(-125, 0.01, -112);
  const trailDiag = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.04, 96), lateriteMat);
  trailDiag.position.set(-93, 0.01, -132);
  trailDiag.rotation.y = Math.PI / 4;
  group.add(trailEW, trailNS, trailDiag);

  // 1. Attara Kacheri (Karnataka High Court) at (-168, 0, -76) facing West toward Vidhana Soudha
  const highCourt = new THREE.Group();
  highCourt.position.set(-168, 0, -76);

  const hcPlinth = new THREE.Mesh(new THREE.BoxGeometry(20, 1.1, 46), whiteStoneMat);
  hcPlinth.position.y = 0.55;
  const hcBody = new THREE.Mesh(new THREE.BoxGeometry(15, 9.2, 42), redHeritageMat);
  hcBody.position.y = 5.7;
  const hcCornice = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.6, 42.8), whiteStoneMat);
  hcCornice.position.y = 10.4;
  const hcRoof = new THREE.Mesh(new THREE.BoxGeometry(15.2, 2.2, 41.8), mangaloreTileMat);
  hcRoof.position.y = 11.8;
  highCourt.add(hcPlinth, hcBody, hcCornice, hcRoof);

  // West Portico facing Vidhana Soudha (x = -10.5 in local coords)
  for (let z = -10; z <= 10; z += 4) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 8.8, 10), whiteStoneMat);
    col.position.set(-9.2, 5.5, z);
    highCourt.add(col);
  }
  const hcPediment = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 24), whiteStoneMat);
  hcPediment.position.set(-8.8, 11.2, 0);
  const hcClockTower = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4.6, 6.2), redHeritageMat);
  hcClockTower.position.set(-2.5, 14.2, 0);
  const hcCupola = new THREE.Mesh(new THREE.ConeGeometry(4.0, 2.8, 4), mangaloreTileMat);
  hcCupola.rotation.y = Math.PI / 4;
  hcCupola.position.set(-2.5, 17.8, 0);
  highCourt.add(hcPediment, hcClockTower, hcCupola);

  const hcSignTex = createSignboardTexture(
    'ಕರ್ನಾಟಕ ಉಚ್ಚ ನ್ಯಾಯಾಲಯ',
    'KARNATAKA HIGH COURT · ATTARA KACHERI',
    '#7f1d1d',
    '#fef3c7',
    anisotropy,
  );
  disposables.push(hcSignTex);
  const hcSign = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 1.7),
    new THREE.MeshBasicMaterial({ map: hcSignTex }),
  );
  hcSign.position.set(-10.95, 11.2, 0);
  hcSign.rotation.y = -Math.PI / 2;
  highCourt.add(hcSign);
  group.add(highCourt);

  // 2. Refined State Central Library (Seshadri Iyer Memorial Hall) at (-125, 0, -112)
  const library = new THREE.Group();
  library.position.set(-125, 0, -112);

  const libPlinth = new THREE.Mesh(new THREE.BoxGeometry(36, 1.1, 21), whiteStoneMat);
  libPlinth.position.y = 0.55;
  const libHall = new THREE.Mesh(new THREE.BoxGeometry(32, 9.6, 16), redHeritageMat);
  libHall.position.y = 5.9;
  const libCornice = new THREE.Mesh(new THREE.BoxGeometry(33, 0.65, 17), whiteStoneMat);
  libCornice.position.y = 10.9;
  const libRoof = new THREE.Mesh(new THREE.ConeGeometry(16, 4.4, 4), mangaloreTileMat);
  libRoof.rotation.y = Math.PI / 4;
  libRoof.scale.set(1.48, 1, 0.85);
  libRoof.position.y = 13.3;
  const libCupola = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 2.0, 8), whiteStoneMat);
  libCupola.position.y = 15.2;
  library.add(libPlinth, libHall, libCornice, libRoof, libCupola);

  for (let x = -12; x <= 12; x += 4) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 8.8, 10), whiteStoneMat);
    col.position.set(x, 5.5, 9.1);
    library.add(col);
  }
  const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(28, 1.0, 3.4), whiteStoneMat);
  porticoRoof.position.set(0, 10.3, 9.1);
  library.add(porticoRoof);

  const libSignTex = createSignboardTexture(
    'ರಾಜ್ಯ ಕೇಂದ್ರ ಗ್ರಂಥಾಲಯ',
    'STATE CENTRAL LIBRARY · CUBBON PARK',
    '#7f1d1d',
    '#ffffff',
    anisotropy,
  );
  disposables.push(libSignTex);
  const libSign = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 1.5),
    new THREE.MeshBasicMaterial({ map: libSignTex }),
  );
  libSign.position.set(0, 10.3, 10.85);
  library.add(libSign);
  group.add(library);

  // 3. Cubbon Park Victorian Bandstand (Octagonal Gazebo) at (-62, 0, -152)
  const bandstand = new THREE.Group();
  bandstand.position.set(-62, 0, -152);

  const bandPlinth = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.3, 0.9, 8), whiteStoneMat);
  bandPlinth.position.y = 0.45;
  const bandRail = new THREE.Mesh(
    new THREE.CylinderGeometry(6.2, 6.2, 0.75, 8, 1, true),
    ironMat,
  );
  bandRail.position.y = 1.25;
  const bandRoof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3.1, 8), mangaloreTileMat);
  bandRoof.position.y = 6.2;
  const bandFinial = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.4, 8), ironMat);
  bandFinial.position.y = 8.4;
  bandstand.add(bandPlinth, bandRail, bandRoof, bandFinial);

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.0, 8), ironMat);
    col.position.set(Math.cos(ang) * 5.9, 2.9, Math.sin(ang) * 5.9);
    bandstand.add(col);
  }
  // Surrounding stone park benches
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.4;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 0.8), whiteStoneMat);
    bench.position.set(Math.cos(ang) * 10.2, 0.28, Math.sin(ang) * 10.2);
    bench.rotation.y = -ang + Math.PI / 2;
    bandstand.add(bench);
  }
  group.add(bandstand);

  return group;
}

/**
 * Refined Procedural MG Road & CBD Skyline Markers:
 * - UB City & Kingfisher Luxury Twin Towers with Skybridge & Helipad (-162, 48 & -162, 78)
 * - MG Road Public Utility Building & Barton Centre Brutalist Tower (-55, 44)
 * - MG Road Boulevard Gateway Clock Pillars & Promenade Markers
 */
export function buildMgRoadSkylineMarkers(
  techMat: THREE.Material,
  commercialMat: THREE.Material,
  concreteMat: THREE.Material,
  anisotropy: number,
  disposables: Array<{ dispose: () => void }>,
): { group: THREE.Group; beacons: THREE.MeshStandardMaterial[] } {
  const group = new THREE.Group();
  const beacons: THREE.MeshStandardMaterial[] = [];

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.78,
    roughness: 0.24,
  });
  const warmAmberGlass = new THREE.MeshPhysicalMaterial({
    color: 0xb8d4f0,
    roughness: 0.10,
    metalness: 0.85,
    clearcoat: 0.90,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });
  const helipadMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.65,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.82,
    roughness: 0.24,
  });

  const makeBeacon = (x: number, y: number, z: number) => {
    const bMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), bMat);
    orb.position.set(x, y, z);
    group.add(orb);
    beacons.push(bMat);
  };

  // 1. UB City & Kingfisher Luxury Twin Towers (-162, 48 & -162, 78)
  const ubPodium = new THREE.Mesh(new THREE.BoxGeometry(24, 5.2, 54), concreteMat);
  ubPodium.position.set(-162, 2.6, 63);
  group.add(ubPodium);

  // Main Tower 1 (h = 64m)
  const t1Lower = new THREE.Mesh(new THREE.BoxGeometry(22, 42, 22), warmAmberGlass);
  t1Lower.position.set(-162, 21, 48);
  const t1Upper = new THREE.Mesh(new THREE.BoxGeometry(17, 22, 17), techMat);
  t1Upper.position.set(-162, 53, 48);
  const t1Crown = new THREE.Mesh(new THREE.BoxGeometry(18.2, 1.4, 18.2), steelMat);
  t1Crown.position.set(-162, 64.5, 48);
  const t1Spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 9, 8), steelMat);
  t1Spire.position.set(-162, 69.5, 48);
  // Rooftop Helipad Deck + Yellow Ring
  const helipad = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 0.35, 20), helipadMat);
  helipad.position.set(-162, 65.4, 48);
  const heliRing = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.24, 8, 24), goldTrimMat);
  heliRing.rotation.x = Math.PI / 2;
  heliRing.position.set(-162, 65.6, 48);
  group.add(t1Lower, t1Upper, t1Crown, t1Spire, helipad, heliRing);
  makeBeacon(-162, 74.2, 48);

  // Corner steel exo-fins on UB City Tower 1
  for (const fx of [-10.8, 10.8]) {
    for (const fz of [-10.8, 10.8]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 44, 0.9), steelMat);
      fin.position.set(-162 + fx, 22, 48 + fz);
      group.add(fin);
    }
  }

  // Twin Tower 2 (h = 48m) + Elevated Glass Skybridge
  const t2Lower = new THREE.Mesh(new THREE.BoxGeometry(18, 34, 18), techMat);
  t2Lower.position.set(-162, 17, 78);
  const t2Upper = new THREE.Mesh(new THREE.BoxGeometry(14, 14, 14), warmAmberGlass);
  t2Upper.position.set(-162, 41, 78);
  const skybridge = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 12), warmAmberGlass);
  skybridge.position.set(-162, 26, 63);
  const skybridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.7, 12.2), steelMat);
  skybridgeDeck.position.set(-162, 23.6, 63);
  group.add(t2Lower, t2Upper, skybridge, skybridgeDeck);

  const ubSignTex = createSignboardTexture(
    'ಯು.ಬಿ. ಸಿಟಿ · ಬೆಂಗಳೂರು',
    'UB CITY · VITTAL MALLYA RD',
    '#0f172a',
    '#facc15',
    anisotropy,
  );
  disposables.push(ubSignTex);
  const ubSign = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 2.6),
    new THREE.MeshBasicMaterial({ map: ubSignTex }),
  );
  ubSign.position.set(-162, 43.2, 36.8);
  ubSign.rotation.y = Math.PI;
  group.add(ubSign);

  // 2. MG Road Utility Building / Barton Centre Signature Landmark (-55, 44)
  const bPodium = new THREE.Mesh(new THREE.BoxGeometry(20, 4.2, 22), concreteMat);
  bPodium.position.set(-55, 2.1, 44);
  const bCore = new THREE.Mesh(new THREE.BoxGeometry(16, 40, 18), commercialMat);
  bCore.position.set(-55, 22, 44);
  const bCrown = new THREE.Mesh(new THREE.BoxGeometry(12.5, 12, 14), techMat);
  bCrown.position.set(-55, 48, 44);
  const bMast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.5, 8.5, 6), steelMat);
  bMast.position.set(-55, 58.2, 44);
  group.add(bPodium, bCore, bCrown, bMast);
  makeBeacon(-55, 62.6, 44);

  // Iconic Brutalist Vertical Concrete Sun-Breakers along MG Road Utility Building
  for (let fx = -6.4; fx <= 6.4; fx += 3.2) {
    const finN = new THREE.Mesh(new THREE.BoxGeometry(0.6, 38, 0.9), concreteMat);
    finN.position.set(-55 + fx, 23, 34.8);
    group.add(finN);
  }

  const bSignTex = createSignboardTexture(
    'ಎಂ.ಜಿ. ರೋಡ್ ಪಬ್ಲಿಕ್ ಯುಟಿಲಿಟಿ',
    'MG ROAD UTILITY TOWER',
    '#1e293b',
    '#38bdf8',
    anisotropy,
  );
  disposables.push(bSignTex);
  const bSign = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 2.3),
    new THREE.MeshBasicMaterial({ map: bSignTex }),
  );
  bSign.position.set(-55, 44, 34.8);
  bSign.rotation.y = Math.PI;
  group.add(bSign);

  // 3. MG Road Promenade Heritage Gateway Pillars (south sidewalk edge z = +15.8, clear of Metro & road)
  const mgArchPositions = [-145, -42];
  const mgSignTex = createSignboardTexture(
    'ಎಂ.ಜಿ. ರೋಡ್ ಬುಲೆವಾರ್ಡ್',
    'MG ROAD PROMENADE',
    '#14532d',
    '#fef3c7',
    anisotropy,
  );
  disposables.push(mgSignTex);
  for (const mx of mgArchPositions) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 2.2), concreteMat);
    plinth.position.set(mx, 0.5, 16.0);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.6, 1.1), steelMat);
    pillar.position.set(mx, 3.2, 16.0);
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 1.25, 0.24),
      new THREE.MeshBasicMaterial({ map: mgSignTex }),
    );
    plaque.position.set(mx, 4.8, 16.0);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), goldTrimMat);
    cap.position.set(mx, 5.7, 16.0);
    group.add(plinth, pillar, plaque, cap);
  }

  return { group, beacons };
}

export interface KbsTerminalController {
  group: THREE.Group;
  update: (
    elapsedTime: number,
    dt: number,
    playerX: number,
    playerZ: number,
    headlightsOn?: boolean,
  ) => void;
}

interface KbsBayBus {
  mesh: BuiltTrafficVehicle;
  laneX: number;
  startZ: number;
  bayZ: number;
  exitZ: number;
  phaseOffset: number;
  cycleSec: number;
}

/**
 * Iconic Kempegowda Bus Station (KBS / Majestic) inside x: -420..-324, z: -196..-24:
 * - Sweeping concourse apron, radial BMTC & KSRTC boarding islands + tactile curbs
 * - Instanced vaulted curved platform canopies + destination boards
 * - Kempegowda Clock Tower & BMTC Control Rotunda + Elevated Metro/Railway Glass Skywalk
 * - Bustling Nandini Milk Parlour, Namma Darshini Tiffin, Sugarcane & Flower stalls
 * - Live entering, boarding, & departing BMTC / KSRTC / AC Vayu Vajra buses
 */
export function buildKempegowdaBusStation(
  shadowTex: THREE.Texture,
  anisotropy: number,
  disposables: Array<{ dispose: () => void }>,
  isSoftwareGl: boolean,
  apronTex?: AsphaltTextureSet,
  drainSlabTex?: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture },
): KbsTerminalController {
  const group = new THREE.Group();
  const cx = -372;
  const cz = -110;

  const apronMat = new THREE.MeshStandardMaterial({
    color: apronTex ? 0xd4d8df : 0x334155,
    map: apronTex?.map,
    normalMap: apronTex?.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: apronTex?.dryRoughnessMap,
    roughness: 0.88,
    metalness: 0.04,
  });
  const platformMat = new THREE.MeshStandardMaterial({
    color: drainSlabTex ? 0xe2e8f0 : 0xcbd5e1,
    map: drainSlabTex?.map,
    normalMap: drainSlabTex?.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.84,
  });
  const curbYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.72 });
  const canopyRoofMat = new THREE.MeshStandardMaterial({
    color: 0x0369a1,
    roughness: 0.34,
    metalness: 0.45,
  });
  const trussSteelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.38,
    metalness: 0.68,
  });
  const glassWalkMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.56,
    roughness: 0.14,
    metalness: 0.3,
  });
  const brickTowerMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 });
  const sandstoneMat = new THREE.MeshStandardMaterial({ color: 0xe7dcc8, roughness: 0.8 });
  const clockGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.85,
  });
  const nandiniBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
  const darshiniOrangeMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45 });
  const stallWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
  const awningGreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
  const marigoldMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7 });

  disposables.push(
    apronMat,
    platformMat,
    curbYellowMat,
    canopyRoofMat,
    trussSteelMat,
    glassWalkMat,
    brickTowerMat,
    sandstoneMat,
    clockGlowMat,
    nandiniBlueMat,
    darshiniOrangeMat,
    stallWhiteMat,
    awningGreenMat,
    marigoldMat,
  );

  // 1. Concrete Terminal Apron & Perimeter Curbs (92m x 168m)
  const apronGeo = new THREE.BoxGeometry(92, 0.16, 168);
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.set(cx, 0.08, cz);
  apron.receiveShadow = !isSoftwareGl;
  group.add(apron);
  disposables.push(apronGeo);

  // Entry/Exit lane paint stripes connecting to KG Road (west) & Tank Bund (north)
  const bayLaneXs = [-406, -384, -362, -340];
  const zebraGeo = new THREE.BoxGeometry(4.2, 0.04, 1.1);
  const zebraInst = new THREE.InstancedMesh(zebraGeo, stallWhiteMat, 24);
  const dummy = new THREE.Object3D();
  let zIdx = 0;
  for (let i = 0; i < 6; i++) {
    for (const lx of bayLaneXs) {
      if (zIdx >= 24) break;
      dummy.position.set(lx, 0.18, -148 + i * 2.4);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      zebraInst.setMatrixAt(zIdx++, dummy.matrix);
    }
  }
  zebraInst.computeBoundingSphere();
  group.add(zebraInst);
  disposables.push(zebraGeo);

  // 2. Three Long Sawtooth Boarding Island Platforms + Vaulted Blue BMTC Roofs (Instanced!)
  const islandXs = [-395, -373, -351];
  const islandGeo = new THREE.BoxGeometry(6.6, 0.36, 98);
  const islandInst = new THREE.InstancedMesh(islandGeo, platformMat, islandXs.length);
  const curbGeo = new THREE.BoxGeometry(7.0, 0.12, 98.4);
  const curbInst = new THREE.InstancedMesh(curbGeo, curbYellowMat, islandXs.length);
  const roofGeo = new THREE.CylinderGeometry(4.4, 4.4, 96, 10, 1, true, -Math.PI * 0.35, Math.PI * 0.7);
  roofGeo.rotateX(Math.PI / 2);
  const roofInst = new THREE.InstancedMesh(roofGeo, canopyRoofMat, islandXs.length);
  roofInst.castShadow = !isSoftwareGl;

  islandXs.forEach((ix, idx) => {
    dummy.position.set(ix, 0.24, -108);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    islandInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(ix, 0.38, -108);
    dummy.updateMatrix();
    curbInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(ix, 3.3, -108);
    dummy.updateMatrix();
    roofInst.setMatrixAt(idx, dummy.matrix);
  });
  islandInst.computeBoundingSphere();
  curbInst.computeBoundingSphere();
  roofInst.computeBoundingSphere();
  group.add(islandInst, curbInst, roofInst);
  disposables.push(islandGeo, curbGeo, roofGeo);

  // Instanced Steel Roof Columns + Platform Benches
  const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 4.9, 8);
  const postInst = new THREE.InstancedMesh(postGeo, trussSteelMat, islandXs.length * 7);
  const benchGeo = new THREE.BoxGeometry(1.1, 0.45, 3.2);
  const benchInst = new THREE.InstancedMesh(benchGeo, canopyRoofMat, islandXs.length * 5);
  let pIdx = 0;
  let bIdx = 0;
  for (const ix of islandXs) {
    for (let s = 0; s < 7; s++) {
      dummy.position.set(ix, 2.8, -152 + s * 14.5);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(pIdx++, dummy.matrix);
    }
    for (let b = 0; b < 5; b++) {
      dummy.position.set(ix, 0.62, -142 + b * 17);
      dummy.updateMatrix();
      benchInst.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  postInst.computeBoundingSphere();
  benchInst.computeBoundingSphere();
  group.add(postInst, benchInst);
  disposables.push(postGeo, benchGeo);

  // Platform Route Signboards (Kannada + English)
  const platSpecs = [
    { x: -395, k: 'ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ 1–8', e: 'PLATFORMS 1–8 · ELECTRONIC CITY / SILK BOARD', bg: '#1e3a8a' },
    { x: -373, k: 'ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ 9–16', e: 'PLATFORMS 9–16 · WHITEFIELD / INDIRANAGAR', bg: '#14532d' },
    { x: -351, k: 'ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ 17–24', e: 'PLATFORMS 17–24 · KSRTC MYSURU / AIRPORT', bg: '#991b1b' },
  ];
  for (const ps of platSpecs) {
    const tex = createSignboardTexture(ps.k, ps.e, ps.bg, '#facc15', anisotropy);
    disposables.push(tex);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 1.15, 0.2),
      new THREE.MeshBasicMaterial({ map: tex }),
    );
    board.position.set(ps.x, 4.45, -59.5);
    group.add(board);
    const boardNorth = board.clone();
    boardNorth.position.set(ps.x, 4.45, -156.5);
    boardNorth.rotation.y = Math.PI;
    group.add(boardNorth);
  }

  // 3. Kempegowda Clock Tower & BMTC Terminal Rotunda (at south-center plaza -373, -44)
  const rotunda = new THREE.Group();
  rotunda.position.set(-373, 0.16, -42);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.8, 1.2, 16), sandstoneMat);
  plinth.position.y = 0.6;
  const controlHall = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.0, 4.2, 16), sandstoneMat);
  controlHall.position.y = 3.2;
  const hallDome = new THREE.Mesh(
    new THREE.SphereGeometry(5.6, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    canopyRoofMat,
  );
  hallDome.position.y = 5.3;

  const towerShaft = new THREE.Mesh(new THREE.BoxGeometry(5.2, 16.5, 5.2), brickTowerMat);
  towerShaft.position.y = 11.4;
  towerShaft.castShadow = !isSoftwareGl;
  const clockBand = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 5.6), sandstoneMat);
  clockBand.position.y = 18.8;
  const clockDialX = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 5.8, 16), clockGlowMat);
  clockDialX.rotation.z = Math.PI / 2;
  clockDialX.position.y = 18.8;
  const clockDialZ = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 5.8, 16), clockGlowMat);
  clockDialZ.rotation.x = Math.PI / 2;
  clockDialZ.position.y = 18.8;
  const belfrySpire = new THREE.Mesh(new THREE.ConeGeometry(4.2, 5.4, 4), brickTowerMat);
  belfrySpire.rotation.y = Math.PI / 4;
  belfrySpire.position.y = 23.4;

  const kbsMainTex = createSignboardTexture(
    'ಕೆಂಪೇಗೌಡ ಬಸ್ ನಿಲ್ದಾಣ · ಮೆಜೆಸ್ಟಿಕ್',
    'KEMPEGOWDA BUS STATION (KBS)',
    '#14532d',
    '#facc15',
    anisotropy,
    'BMTC & KSRTC CENTRAL TERMINAL',
  );
  disposables.push(kbsMainTex);
  const kbsSign = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 2.2, 0.25),
    new THREE.MeshBasicMaterial({ map: kbsMainTex }),
  );
  kbsSign.position.set(0, 6.6, 6.2);
  rotunda.add(plinth, controlHall, hallDome, towerShaft, clockBand, clockDialX, clockDialZ, belfrySpire, kbsSign);
  group.add(rotunda);

  // 4. Elevated Glass Skywalk linking KBS to Namma Metro / Railway Station (West edge -414..-386)
  const skywalk = new THREE.Group();
  const bridgeSpan = new THREE.Mesh(new THREE.BoxGeometry(34, 3.1, 4.4), glassWalkMat);
  bridgeSpan.position.set(-402, 7.1, -48);
  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(34.4, 0.55, 4.8), trussSteelMat);
  bridgeDeck.position.set(-402, 5.4, -48);
  const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(34.4, 0.35, 4.9), canopyRoofMat);
  bridgeRoof.position.set(-402, 8.8, -48);
  const towerW = new THREE.Mesh(new THREE.BoxGeometry(4.4, 9.0, 4.8), trussSteelMat);
  towerW.position.set(-416, 4.5, -48);
  const towerE = new THREE.Mesh(new THREE.BoxGeometry(4.4, 9.0, 4.8), trussSteelMat);
  towerE.position.set(-387, 4.5, -48);
  const skySignTex = createSignboardTexture(
    'ಮೆಜೆಸ್ಟಿಕ್ ಮೆಟ್ರೋ ಸ್ಕೈವಾಕ್',
    'SKYWAY TO METRO & CITY RAILWAY',
    '#0f172a',
    '#38bdf8',
    anisotropy,
  );
  disposables.push(skySignTex);
  const skySign = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 1.4),
    new THREE.MeshBasicMaterial({ map: skySignTex }),
  );
  skySign.position.set(-402, 7.1, -45.7);
  skywalk.add(bridgeSpan, bridgeDeck, bridgeRoof, towerW, towerE, skySign);
  group.add(skywalk);

  // 5. Bustling Food, Tea & Milk Stalls Promenade (East Concourse x = -334..-327)
  const stallSpecs = [
    {
      z: -145,
      k: 'ನಂದಿನಿ ಹಾಲಿನ ಬೂತ್',
      e: 'NANDINI MILK PARLOUR',
      bodyMat: nandiniBlueMat,
      awningMat: stallWhiteMat,
    },
    {
      z: -124,
      k: 'ನಮ್ಮ ದರ್ಶಿನಿ ತಿಂಡಿ',
      e: 'NAMMA DARSHINI TIFFIN & COFFEE',
      bodyMat: darshiniOrangeMat,
      awningMat: awningGreenMat,
    },
    {
      z: -102,
      k: 'ತಾಜಾ ಕಬ್ಬಿನ ಹಾಲು & ಚಾಟ್ಸ್',
      e: 'SUGARCANE JUICE & HOT BAJJI',
      bodyMat: awningGreenMat,
      awningMat: marigoldMat,
    },
    {
      z: -80,
      k: 'ಹೂವು ಮತ್ತು ಪತ್ರಿಕೆ ಅಂಗಡಿ',
      e: 'FLOWERS, FRUITS & NEWS',
      bodyMat: stallWhiteMat,
      awningMat: marigoldMat,
    },
  ];
  const tableGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.88, 10);
  const tableInst = new THREE.InstancedMesh(tableGeo, stallWhiteMat, stallSpecs.length * 3);
  let tIdx = 0;

  for (const st of stallSpecs) {
    const sg = new THREE.Group();
    sg.position.set(-331, 0.16, st.z);

    const booth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.0, 9.5), st.bodyMat);
    booth.position.y = 1.5;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.05, 8.8), sandstoneMat);
    counter.position.set(-2.9, 0.55, 0);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 10.2), st.awningMat);
    awning.position.set(-2.4, 2.85, 0);
    awning.rotation.z = 0.22;

    const stTex = createSignboardTexture(st.k, st.e, '#18181b', '#facc15', anisotropy);
    disposables.push(stTex);
    const stBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 1.1),
      new THREE.MeshBasicMaterial({ map: stTex }),
    );
    stBoard.position.set(-2.85, 3.35, 0);
    stBoard.rotation.y = -Math.PI / 2;

    sg.add(booth, counter, awning, stBoard);
    group.add(sg);

    for (let tb = -1; tb <= 1; tb++) {
      dummy.position.set(-336.4, 0.6, st.z + tb * 2.6);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tableInst.setMatrixAt(tIdx++, dummy.matrix);
    }
  }
  tableInst.computeBoundingSphere();
  group.add(tableInst);
  disposables.push(tableGeo);

  // 6. Live Entering, Boarding & Leaving BMTC / KSRTC / AC Vayu Vajra Buses
  const kbsBuses: KbsBayBus[] = [];
  const bayConfigs: Array<{ kind: TrafficKind; laneX: number; phase: number; cycle: number }> = [
    { kind: 'bmtc-bus', laneX: -406, phase: 0.05, cycle: 22 },
    { kind: 'ac-vajra-bus', laneX: -406, phase: 0.55, cycle: 22 },
    { kind: 'ksrtc-bus', laneX: -384, phase: 0.18, cycle: 24 },
    { kind: 'bmtc-bus', laneX: -384, phase: 0.68, cycle: 24 },
    { kind: 'ksrtc-bus', laneX: -362, phase: 0.30, cycle: 21 },
    { kind: 'bmtc-bus', laneX: -362, phase: 0.80, cycle: 21 },
    { kind: 'ac-vajra-bus', laneX: -340, phase: 0.12, cycle: 25 },
    { kind: 'ksrtc-bus', laneX: -340, phase: 0.62, cycle: 25 },
  ];

  for (const bc of bayConfigs) {
    const built = createTrafficVehicle(bc.kind, shadowTex, anisotropy);
    built.root.position.set(bc.laneX, 0.16, -182);
    group.add(built.root);
    kbsBuses.push({
      mesh: built,
      laneX: bc.laneX,
      startZ: -190,
      bayZ: -108,
      exitZ: -32,
      phaseOffset: bc.phase,
      cycleSec: bc.cycle,
    });
  }

  function update(
    elapsedTime: number,
    dt: number,
    playerX: number,
    playerZ: number,
    headlightsOn = false,
  ): void {
    const distSq = (playerX - cx) * (playerX - cx) + (playerZ - cz) * (playerZ - cz);
    const vis = distSq < 340 * 340;
    for (const bus of kbsBuses) {
      if (bus.mesh.root.visible !== vis) bus.mesh.root.visible = vis;
      if (!vis) continue;

      const u = ((elapsedTime / bus.cycleSec) + bus.phaseOffset) % 1;
      let zPos = bus.bayZ;
      let speed = 0;
      let braking = false;
      let leftInd = false;

      if (u < 0.36) {
        // Entering from North Tank Bund driveway toward boarding platform
        const p = u / 0.36;
        const ease = 1 - Math.pow(1 - p, 2);
        zPos = THREE.MathUtils.lerp(bus.startZ, bus.bayZ, ease);
        speed = 6.5 * (1 - p * 0.7);
        braking = p > 0.72;
      } else if (u < 0.66) {
        // Stopped cleanly at boarding platform while commuters board/alight
        zPos = bus.bayZ;
        speed = 0;
        braking = true;
        leftInd = Math.floor(elapsedTime * 2.5) % 2 === 0;
      } else {
        // Pulling out smoothly toward Subhash Nagar / KG Rd south exit
        const p = (u - 0.66) / 0.34;
        const ease = p * p;
        zPos = THREE.MathUtils.lerp(bus.bayZ, bus.exitZ, ease);
        speed = 7.2 * p;
        braking = false;
      }

      bus.mesh.root.position.set(bus.laneX, 0.16, zPos);
      bus.mesh.root.rotation.y = Math.PI; // Facing South (+Z) through bay lanes
      for (const w of bus.mesh.wheels) {
        w.rotation.x -= speed * dt * 2.2;
      }
      const brkMat = braking ? TRAFFIC_LIGHT_MATS.brakeOn : TRAFFIC_LIGHT_MATS.brakeOff;
      for (const b of bus.mesh.brakeLights) b.material = brkMat;
      const indMat = leftInd ? TRAFFIC_LIGHT_MATS.indOn : TRAFFIC_LIGHT_MATS.indOff;
      for (const li of bus.mesh.leftIndicators) li.material = indMat;
      for (const cone of bus.mesh.headlightCones) {
        if (cone.visible !== headlightsOn) cone.visible = headlightsOn;
      }
    }
  }

  return { group, update };
}

/**
 * M. Chinnaswamy Cricket Stadium (-55, 0, -275) beside Cubbon Park NE Corner:
 * - Tiered concrete seating bowl, lush outfield turf & central pitch strip
 * - Cantilevered stadium roof canopy + Kannada/English LED scoreboard
 * - 4 iconic tall Bengaluru floodlight towers visible across the skyline
 */
export function buildChinnaswamyStadium(
  anisotropy: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(-55, 0, -275);

  const outerWallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.76 });
  const seatingMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 });
  const turfMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.92 });
  const pitchMat = new THREE.MeshStandardMaterial({ color: 0xd6c7a9, roughness: 0.88 });
  const towerSteelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.35 });
  const floodGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef9c3,
    emissiveIntensity: 1.5,
  });
  disposables.push(outerWallMat, seatingMat, canopyMat, turfMat, pitchMat, towerSteelMat, floodGlowMat);

  const bowlOuter = new THREE.Mesh(new THREE.CylinderGeometry(28, 29.5, 9.5, 24, 1, true), outerWallMat);
  bowlOuter.position.y = 4.75;
  const bowlStand = new THREE.Mesh(new THREE.TorusGeometry(23.5, 4.4, 8, 24), seatingMat);
  bowlStand.rotation.x = Math.PI / 2;
  bowlStand.position.y = 4.2;
  const canopy = new THREE.Mesh(new THREE.TorusGeometry(26.2, 2.2, 6, 24), canopyMat);
  canopy.rotation.x = Math.PI / 2;
  canopy.position.y = 10.2;
  const field = new THREE.Mesh(new THREE.CircleGeometry(21, 24), turfMat);
  field.rotation.x = -Math.PI / 2;
  field.position.y = 0.06;
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 11.5), pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0.08;
  group.add(bowlOuter, bowlStand, canopy, field, pitch);

  // 4 Floodlight Pylons
  for (const ang of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
    const px = Math.cos(ang) * 28.5;
    const pz = Math.sin(ang) * 28.5;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 29, 8), towerSteelMat);
    mast.position.set(px, 14.5, pz);
    const bank = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.6, 0.9), floodGlowMat);
    bank.position.set(px, 28.8, pz);
    bank.lookAt(0, 0, 0);
    group.add(mast, bank);
  }

  const stadTex = createSignboardTexture(
    'ಎಂ. ಚಿನ್ನಸ್ವಾಮಿ ಕ್ರೀಡಾಂಗಣ',
    'M. CHINNASWAMY STADIUM',
    '#14532d',
    '#facc15',
    anisotropy,
  );
  disposables.push(stadTex);
  const stadSign = new THREE.Mesh(
    new THREE.BoxGeometry(14, 2.2, 0.25),
    new THREE.MeshBasicMaterial({ map: stadTex }),
  );
  stadSign.position.set(0, 7.6, 29.2);
  group.add(stadSign);

  return group;
}

/**
 * Historic KR Market Terracotta Heritage Hall & Flower Bazaar (-380, 0, 277) (REF-09):
 * - Two-storey red sandstone arched arcade + cream limestone pilasters & colonnade bays
 * - Projecting arched entrance portico with circular clock dial & curved teal Kannada signboard
 * - Twin stepped corner domes + vibrant timber-posted flower, marigold & spice stalls
 */
export function buildKrMarketPlaza(
  anisotropy: number,
  disposables: Array<{ dispose: () => void }>,
  heritageTex?: BuildingFacadeTextureSet,
  concreteTex?: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture },
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(-380, 0, 277);

  const plazaMat = new THREE.MeshStandardMaterial({
    color: concreteTex ? 0xc7cdd6 : 0x9ca3af,
    map: concreteTex?.map,
    normalMap: concreteTex?.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.9,
  });
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: heritageTex ? 0xf5d6d0 : 0x9b4a42,
    map: heritageTex?.map,
    normalMap: heritageTex?.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.78,
  });
  const sandstoneTrimMat = new THREE.MeshStandardMaterial({ color: 0xd9cfc1, roughness: 0.76 });
  const recessArchMat = new THREE.MeshStandardMaterial({ color: 0x3b261e, roughness: 0.9 });
  const innerMarketGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xd97706,
    emissiveIntensity: 0.42,
    roughness: 0.65,
  });
  const clockTex = createClockDialTexture(anisotropy);
  const clockDialMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: clockTex,
    emissive: 0xfef3c7,
    emissiveMap: clockTex,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });
  const timberPostMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.88 });
  const counterWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.86 });
  const umbrellaMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  disposables.push(
    plazaMat,
    terracottaMat,
    sandstoneTrimMat,
    recessArchMat,
    innerMarketGlowMat,
    clockTex,
    clockDialMat,
    timberPostMat,
    counterWoodMat,
    umbrellaMat,
  );

  const pad = new THREE.Mesh(new THREE.BoxGeometry(72, 0.16, 66), plazaMat);
  pad.position.y = 0.08;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(40, 0.8, 28), sandstoneTrimMat);
  plinth.position.set(0, 0.48, -11);
  const hall = new THREE.Mesh(new THREE.BoxGeometry(38, 10.4, 24), terracottaMat);
  hall.position.set(0, 6.0, -11);
  const midBelt = new THREE.Mesh(new THREE.BoxGeometry(39.2, 0.65, 25.2), sandstoneTrimMat);
  midBelt.position.set(0, 6.2, -11);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(39.8, 0.95, 25.8), sandstoneTrimMat);
  cornice.position.set(0, 11.4, -11);
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(38.4, 1.4, 24.4), terracottaMat);
  parapet.position.set(0, 12.5, -11);
  group.add(pad, plinth, hall, midBelt, cornice, parapet);

  // Cream corner & bay pilasters + arched colonnade bays with sandstone arch headers & mullion grilles
  for (let px = -18; px <= 18; px += 7.2) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.95, 10.6, 0.7), sandstoneTrimMat);
    pilaster.position.set(px, 6.0, 1.15);
    group.add(pilaster);
  }
  for (let ax = -14.4; ax <= 14.4; ax += 7.2) {
    const lowerArch = new THREE.Mesh(new THREE.BoxGeometry(4.0, 4.0, 0.45), recessArchMat);
    lowerArch.position.set(ax, 2.8, 1.05);
    const lowerHeader = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 0.62), sandstoneTrimMat);
    lowerHeader.position.set(ax, 5.05, 1.12);
    const lowerGlow = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 0.14), innerMarketGlowMat);
    lowerGlow.position.set(ax, 2.5, 1.24);

    const upperArch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 0.45), recessArchMat);
    upperArch.position.set(ax, 8.45, 1.05);
    const upperMullion = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.0, 0.56), sandstoneTrimMat);
    upperMullion.position.set(ax, 8.45, 1.08);
    const upperTrim = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 0.65), sandstoneTrimMat);
    upperTrim.position.set(ax, 10.2, 1.12);
    group.add(lowerArch, lowerHeader, lowerGlow, upperArch, upperMullion, upperTrim);
  }

  // Projecting central entrance portico + circular textured clock dial + twin corner cupolas
  const portico = new THREE.Mesh(new THREE.BoxGeometry(12.4, 11.2, 4.4), terracottaMat);
  portico.position.set(0, 6.4, 2.2);
  const porticoPediment = new THREE.Mesh(new THREE.BoxGeometry(13.0, 1.2, 4.8), sandstoneTrimMat);
  porticoPediment.position.set(0, 12.3, 2.2);
  const porticoGate = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.4, 1.1), recessArchMat);
  porticoGate.position.set(0, 3.0, 4.1);
  const porticoInner = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.8, 0.2), innerMarketGlowMat);
  porticoInner.position.set(0, 2.6, 4.58);
  const clockBezel = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.45, 20), sandstoneTrimMat);
  clockBezel.rotation.x = Math.PI / 2;
  clockBezel.position.set(0, 11.1, 4.45);
  const clockFaceGeo = new THREE.CircleGeometry(1.24, 24);
  disposables.push(clockFaceGeo);
  const clockFace = new THREE.Mesh(clockFaceGeo, clockDialMat);
  clockFace.position.set(0, 11.1, 4.7);
  group.add(portico, porticoPediment, porticoGate, porticoInner, clockBezel, clockFace);

  // Central ribbed dome + flanking corner cupolas
  const centralDome = new THREE.Mesh(
    new THREE.SphereGeometry(5.6, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    sandstoneTrimMat,
  );
  centralDome.position.set(0, 13.0, -9);
  group.add(centralDome);
  for (const cx of [-15.5, 15.5]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 2.2, 12), terracottaMat);
    drum.position.set(cx, 14.0, -9);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      sandstoneTrimMat,
    );
    cap.position.set(cx, 15.1, -9);
    group.add(drum, cap);
  }

  // Iconic Teal Kannada/English Signboard + Heritage Bazaar Fascia (REF-09)
  const krArchTex = createSignboardTexture(
    'ಶ್ರೀ ಕೃಷ್ಣರಾಜೇಂದ್ರ ಮಾರುಕಟ್ಟೆ',
    'SRI KRISHNARAJENDRA MARKET',
    '#19b5a6',
    '#0f172a',
    anisotropy,
  );
  disposables.push(krArchTex);
  const krArchSign = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 1.5, 0.25),
    new THREE.MeshBasicMaterial({ map: krArchTex }),
  );
  krArchSign.position.set(0, 8.85, 4.56);
  group.add(krArchSign);

  const krTopTex = createSignboardTexture(
    'ಕೆ.ಆರ್. ಮಾರುಕಟ್ಟೆ · ಹೂವಿನ ಬಜಾರ್',
    'KR MARKET FLOWER & SPICE BAZAAR',
    '#7f1d1d',
    '#fde047',
    anisotropy,
  );
  disposables.push(krTopTex);
  const krSign = new THREE.Mesh(
    new THREE.BoxGeometry(11.6, 1.4, 0.24),
    new THREE.MeshBasicMaterial({ map: krTopTex }),
  );
  krSign.position.set(0, 6.2, 4.54);
  group.add(krSign);

  // Instanced flower & spice stalls with weathered timber counters, muted tarpaulins & marigold heaps
  const umbGeo = new THREE.ConeGeometry(2.35, 0.85, 8);
  const postGeo = new THREE.CylinderGeometry(0.07, 0.09, 2.4, 6);
  const crateGeo = new THREE.BoxGeometry(2.6, 0.82, 1.9);
  const moundGeo = new THREE.SphereGeometry(0.68, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const umbInst = new THREE.InstancedMesh(umbGeo, umbrellaMat, 18);
  const postInst = new THREE.InstancedMesh(postGeo, timberPostMat, 18);
  const crateInst = new THREE.InstancedMesh(crateGeo, counterWoodMat, 18);
  const moundInst = new THREE.InstancedMesh(moundGeo, umbrellaMat, 18);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const palette = [0xc2410c, 0x9f1239, 0xca8a04, 0x15803d, 0x0369a1, 0x6d28d9];

  let idx = 0;
  for (let row = 0; row < 3; row++) {
    for (let c = 0; c < 6; c++) {
      const sx = -25 + c * 10;
      const sz = 11.5 + row * 8.5;
      dummy.position.set(sx, 2.72, sz);
      dummy.rotation.set(0, ((row + c) % 4) * 0.18, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      umbInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(sx, 1.32, sz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);

      col.setHex(palette[(row * 6 + c) % palette.length]);
      umbInst.setColorAt(idx, col);

      dummy.position.set(sx, 0.52, sz);
      dummy.updateMatrix();
      crateInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(sx + 0.35, 0.94, sz);
      dummy.updateMatrix();
      moundInst.setMatrixAt(idx, dummy.matrix);
      col.setHex((row + c) % 2 === 0 ? 0xf97316 : 0xfacc15);
      moundInst.setColorAt(idx, col);
      idx++;
    }
  }
  umbInst.computeBoundingSphere();
  postInst.computeBoundingSphere();
  crateInst.computeBoundingSphere();
  moundInst.computeBoundingSphere();
  if (umbInst.instanceColor) umbInst.instanceColor.needsUpdate = true;
  if (moundInst.instanceColor) moundInst.instanceColor.needsUpdate = true;
  group.add(umbInst, postInst, crateInst, moundInst);
  disposables.push(umbGeo, postGeo, crateGeo, moundGeo);

  return group;
}

export interface LalbaghGlassHouseBuilt {
  group: THREE.Group;
  glassMat: THREE.MeshPhysicalMaterial;
  innerGlowMat: THREE.MeshStandardMaterial;
  lampMat: THREE.MeshStandardMaterial;
}

/**
 * Lalbagh Botanical Glass House (-330, 0, 110) (REF-14):
 * - Multi-stepped granite terrace plinth + grand entrance stairs
 * - Dark Victorian cast-iron ribbed nave, side transept vaults & central iron-glass cupola
 * - Warm golden-amber interior conservatory luminescence against twilight/sunset skies
 */
export function buildLalbaghGlassHouse(
  graniteTex: BuildingFacadeTextureSet,
  anisotropy: number,
  disposables: Array<{ dispose: () => void }>,
  isSoftwareGl: boolean,
): LalbaghGlassHouseBuilt {
  const group = new THREE.Group();
  group.position.set(-330, 0, 110);

  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0xd8cdbb,
    map: graniteTex.map,
    normalMap: graniteTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.78,
  });
  const ironRibMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.72,
  });
  const whiteMullionMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.42,
    metalness: 0.4,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.44,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.78,
    clearcoat: 0.95,
    envMapIntensity: 1.35,
  });
  const innerGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.62,
    roughness: 0.5,
  });
  const flowerBedMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.88 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfde68a,
    emissiveIntensity: 0.9,
  });
  disposables.push(
    plinthMat,
    ironRibMat,
    whiteMullionMat,
    glassMat,
    innerGlowMat,
    flowerBedMat,
    lampMat,
  );

  // Terraced plinth + wide entrance stair apron
  const base = new THREE.Mesh(new THREE.BoxGeometry(46, 1.35, 28), plinthMat);
  base.position.y = 0.68;
  base.receiveShadow = !isSoftwareGl;
  group.add(base);
  for (let s = 0; s < 4; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(14 - s * 0.4, 0.34, 2.2), plinthMat);
    step.position.set(0, 0.17 + s * 0.32, 16.5 - s * 0.9);
    group.add(step);
  }

  // Warm interior botanical glow bed & conservatory palms (creates lit interior depth from REF-14)
  const coreGlow = new THREE.Mesh(new THREE.BoxGeometry(34, 4.2, 12.2), innerGlowMat);
  coreGlow.position.y = 3.5;
  group.add(coreGlow);

  // Central crossing pavilion + vaulted glass roof + supported clerestory lantern & Victorian dome
  const centralHall = new THREE.Mesh(new THREE.BoxGeometry(19, 8.2, 19), glassMat);
  centralHall.position.y = 5.45;
  const centralVault = new THREE.Mesh(
    new THREE.CylinderGeometry(9.4, 9.4, 19, 16, 1, false, 0, Math.PI),
    glassMat,
  );
  centralVault.rotation.z = Math.PI / 2;
  centralVault.rotation.y = Math.PI / 2;
  centralVault.position.y = 9.5;
  const clerestory = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 2.4, 16), whiteMullionMat);
  clerestory.position.y = 14.2;
  const clerestoryRim = new THREE.Mesh(new THREE.CylinderGeometry(6.75, 6.75, 0.35, 16), ironRibMat);
  clerestoryRim.position.y = 13.05;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(6.3, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
    glassMat,
  );
  dome.position.y = 15.2;
  const domeSpire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.6, 8), ironRibMat);
  domeSpire.position.y = 22.6;
  group.add(centralHall, centralVault, clerestory, clerestoryRim, dome, domeSpire);

  // 4 Cast-iron crossing pier columns grounding the central lantern to the plinth
  for (const px of [-5.8, 5.8]) {
    for (const pz of [-5.8, 5.8]) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 12.6, 8), ironRibMat);
      pier.position.set(px, 7.6, pz);
      group.add(pier);
    }
  }

  // Symmetrical East & West glass-and-iron vaulted nave wings + gable arches
  for (const sx of [-15.5, 15.5]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(13.5, 6.4, 14.4), glassMat);
    wing.position.set(sx, 4.55, 0);
    const wingRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 13.5, 14, 1, false, 0, Math.PI),
      glassMat,
    );
    wingRoof.rotation.z = Math.PI / 2;
    wingRoof.position.set(sx, 7.75, 0);
    const gable = new THREE.Mesh(new THREE.TorusGeometry(7.25, 0.22, 6, 18, Math.PI), ironRibMat);
    gable.position.set(sx > 0 ? 22.25 : -22.25, 7.75, 0);
    gable.rotation.y = Math.PI / 2;
    group.add(wing, wingRoof, gable);
  }

  // Fine Victorian Cast-Iron Truss Ribs, Horizontal Purlin Mullions & Roof Vault Arches
  for (let x = -21; x <= 21; x += 3.0) {
    const isCenter = Math.abs(x) < 10;
    const h = isCenter ? 8.3 : 6.5;
    const d = isCenter ? 19.3 : 14.7;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.22, h, d), ironRibMat);
    rib.position.set(x, 1.35 + h * 0.5, 0);
    group.add(rib);

    if (!isCenter) {
      const wingArch = new THREE.Mesh(new THREE.TorusGeometry(7.25, 0.14, 6, 16, Math.PI), ironRibMat);
      wingArch.position.set(x, 7.75, 0);
      wingArch.rotation.y = Math.PI / 2;
      group.add(wingArch);
    } else {
      const centerArch = new THREE.Mesh(new THREE.TorusGeometry(9.45, 0.16, 6, 18, Math.PI), ironRibMat);
      centerArch.position.set(0, 9.5, x * 0.9);
      group.add(centerArch);
    }
  }
  // White horizontal conservatory mullions across front/back facades
  for (const my of [3.2, 5.4, 7.6]) {
    const wingBand = new THREE.Mesh(new THREE.BoxGeometry(44.6, 0.16, 14.8), whiteMullionMat);
    wingBand.position.y = my;
    group.add(wingBand);
  }
  for (const my of [3.5, 6.2, 8.9]) {
    const centerBand = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.18, 19.4), whiteMullionMat);
    centerBand.position.y = my;
    group.add(centerBand);
  }
  for (let r = 0; r < 8; r++) {
    const ang = (r / 8) * Math.PI * 2;
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(6.35, 0.14, 6, 16, Math.PI * 0.5),
      ironRibMat,
    );
    arc.position.y = 15.2;
    arc.rotation.y = ang;
    group.add(arc);
  }

  // Projecting front entrance vestibule keeping signboard completely clear of mullions
  const entryPorch = new THREE.Mesh(new THREE.BoxGeometry(12.2, 7.4, 2.2), whiteMullionMat);
  entryPorch.position.set(0, 5.0, 10.3);
  const lbTex = createSignboardTexture(
    'ಲಾಲ್‌ಬಾಗ್ ಗಾಜಿನ ಮನೆ',
    'LALBAGH BOTANICAL GLASS HOUSE',
    '#14532d',
    '#fde047',
    anisotropy,
  );
  disposables.push(lbTex);
  const lbSign = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 1.55, 0.24),
    new THREE.MeshBasicMaterial({ map: lbTex }),
  );
  lbSign.position.set(0, 7.45, 11.48);
  group.add(entryPorch, lbSign);

  // Stone-curbed botanical flowerbeds with sculpted shrub mounds + garden lamp globes
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x2f6d31, roughness: 0.85 });
  disposables.push(shrubMat);
  for (const fx of [-14.5, 14.5]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.42, 5.2), plinthMat);
    curb.position.set(fx, 0.21, 19.2);
    const soil = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.48, 4.4), flowerBedMat);
    soil.position.set(fx, 0.24, 19.2);
    group.add(curb, soil);
    for (let sx = -4.2; sx <= 4.2; sx += 2.8) {
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), shrubMat);
      bush.scale.set(1.2, 0.72, 1.1);
      bush.position.set(fx + sx, 0.62, 19.2);
      group.add(bush);
    }
  }
  for (const lx of [-8.5, 8.5]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 3.8, 8), ironRibMat);
    post.position.set(lx, 1.9, 18.5);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), lampMat);
    globe.position.set(lx, 3.95, 18.5);
    group.add(post, globe);
  }

  return { group, glassMat, innerGlowMat, lampMat };
}

export interface IskconTempleBuilt {
  group: THREE.Group;
  sanctumGoldMat: THREE.MeshStandardMaterial;
  cyanFloodMat: THREE.MeshStandardMaterial;
}

/**
 * ISKCON Sri Radha Krishna Temple Hill (-385, 0, -275) facing East toward Sampige Rd (REF-05):
 * - Stepped temple hill plinth & illuminated central ceremonial stair cascade
 * - Tall hammered burnished-gold Dwajasthamba flagstaff centered in front of the portico
 * - Multi-tiered Dravidian-Kalyana stepped Gopuram & twin flanking shrines
 * - Dual-temperature night floodlighting (cool cyan outer stone vs warm amber inner sanctum)
 */
export function buildIskconTempleComplex(
  graniteTex: BuildingFacadeTextureSet,
  anisotropy: number,
  disposables: Array<{ dispose: () => void }>,
  isSoftwareGl: boolean,
): IskconTempleBuilt {
  const group = new THREE.Group();
  group.position.set(-385, 0, -275);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd6cbb8,
    map: graniteTex.map,
    normalMap: graniteTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.8,
  });
  const darkSlateMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.25,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    emissive: 0xb45309,
    emissiveIntensity: 0.32,
    roughness: 0.22,
    metalness: 0.9,
  });
  const sanctumGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffe2b0,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  const cyanFloodMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    map: graniteTex.map,
    normalMap: graniteTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    emissive: 0x38bdf8,
    emissiveIntensity: 0.22,
    roughness: 0.65,
  });
  const floodBulbMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x7dd3fc,
    emissiveIntensity: 2.2,
  });
  disposables.push(stoneMat, darkSlateMat, goldMat, sanctumGoldMat, cyanFloodMat, floodBulbMat);

  // Elevated temple hill plinth + side pavilions + stepped East stair cascade
  const hillBase = new THREE.Mesh(new THREE.BoxGeometry(52, 2.4, 52), darkSlateMat);
  hillBase.position.y = 1.2;
  hillBase.receiveShadow = !isSoftwareGl;
  const upperTerrace = new THREE.Mesh(new THREE.BoxGeometry(36, 2.6, 42), stoneMat);
  upperTerrace.position.set(-6, 3.7, 0);
  group.add(hillBase, upperTerrace);

  for (let s = 0; s < 10; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.46, 12), stoneMat);
    step.position.set(19.5 - s * 1.15, 0.24 + s * 0.46, 0);
    group.add(step);
  }

  // Side Mandapa Pavilions framing the grand stairs
  for (const sz of [-14, 14]) {
    const pav = new THREE.Mesh(new THREE.BoxGeometry(18, 5.2, 12), stoneMat);
    pav.position.set(2, 5.0, sz);
    const pavRoof = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.8, 13.2), darkSlateMat);
    pavRoof.position.set(2, 7.9, sz);
    group.add(pav, pavRoof);
  }

  // Multi-tiered Stepped Rajagopuram & Shikhara Towers with carved pilaster reliefs (REF-05)
  const buildGopuram = (gx: number, gz: number, baseW: number, baseD: number, tiers: number, isMain: boolean) => {
    const g = new THREE.Group();
    g.position.set(gx, 5.0, gz);
    const baseWall = new THREE.Mesh(new THREE.BoxGeometry(baseW, 5.5, baseD), stoneMat);
    baseWall.position.y = 2.75;
    g.add(baseWall);

    // Warm recessed Garbhagriha sanctum flanked by carved granite pilasters (REF-05)
    const sanctumGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 4.0, baseD * 0.34),
      sanctumGoldMat,
    );
    sanctumGlow.position.set(baseW * 0.5 + 0.04, 2.5, 0);
    g.add(sanctumGlow);
    for (const pz of [-baseD * 0.24, -baseD * 0.12, baseD * 0.12, baseD * 0.24]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.0, 0.45), stoneMat);
      pilaster.position.set(baseW * 0.5 + 0.18, 2.7, pz);
      g.add(pilaster);
    }

    let yCur = 5.5;
    for (let t = 0; t < tiers; t++) {
      const shrink = 1 - t * 0.14;
      const tierH = isMain ? 2.55 : 1.85;
      const tw = baseW * shrink;
      const td = baseD * shrink;
      const tierMat = isMain ? cyanFloodMat : stoneMat;
      const tier = new THREE.Mesh(
        new THREE.BoxGeometry(tw, tierH, td),
        tierMat,
      );
      tier.position.y = yCur + tierH * 0.5;
      g.add(tier);

      // Carved Kuta/Shala pilaster projections across front face
      for (let kz = -td * 0.36; kz <= td * 0.36; kz += td * 0.24) {
        const relief = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, tierH * 0.85, td * 0.14),
          darkSlateMat,
        );
        relief.position.set(tw * 0.5 + 0.08, yCur + tierH * 0.48, kz);
        g.add(relief);
      }

      const eave = new THREE.Mesh(
        new THREE.BoxGeometry(tw + 0.9, 0.38, td + 0.9),
        darkSlateMat,
      );
      eave.position.y = yCur + tierH;
      g.add(eave);
      yCur += tierH + 0.15;
    }

    // Carved Shala barrel crest + row of hammered-gold Kalasha finials
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(baseW * 0.19, baseW * 0.24, baseD * 0.42, 12),
      cyanFloodMat,
    );
    crown.rotation.x = Math.PI / 2;
    crown.position.y = yCur + 1.05;
    g.add(crown);
    for (let k = -1; k <= 1; k++) {
      const kalasha = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.35, 8), goldMat);
      kalasha.position.set(0, yCur + 2.5, k * (baseD * 0.12));
      g.add(kalasha);
    }
    group.add(g);
  };

  buildGopuram(-11, 0, 14, 15, 5, true);
  buildGopuram(-8, -17, 9, 9, 3, false);
  buildGopuram(-8, 17, 9, 9, 3, false);

  // Foreground Pillared Entrance Mandapa + Cool Cyan Floodlight Pods + Golden Dwajasthamba Flagstaff (REF-05)
  const mandapaRoof = new THREE.Mesh(new THREE.BoxGeometry(11, 1.2, 16), darkSlateMat);
  mandapaRoof.position.set(4, 10.6, 0);
  group.add(mandapaRoof);
  for (const pz of [-6.2, -2.2, 2.2, 6.2]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.75, 5.4, 0.75), stoneMat);
    col.position.set(8.8, 7.6, pz);
    group.add(col);
  }
  for (const lz of [-4.2, -1.6, 1.6, 4.2]) {
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), floodBulbMat);
    pod.position.set(8.6, 11.45, lz);
    group.add(pod);
  }

  const dwajaPedestal = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 2.6), stoneMat);
  dwajaPedestal.position.set(14.5, 3.4, 0);
  const dwajaPole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 22.5, 14), goldMat);
  dwajaPole.position.set(14.5, 15.6, 0);
  group.add(dwajaPedestal, dwajaPole);
  for (let r = 0; r < 8; r++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36 - r * 0.015, 0.08, 6, 12), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(14.5, 6.8 + r * 2.4, 0);
    group.add(ring);
  }
  const dwajaFinial = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.8, 10), goldMat);
  dwajaFinial.position.set(14.5, 27.6, 0);
  group.add(dwajaFinial);

  const iskconTex = createSignboardTexture(
    'ಇಸ್ಕಾನ್ ಶ್ರೀ ರಾಧಾಕೃಷ್ಣ ದೇವಸ್ಥಾನ',
    'ISKCON SRI RADHA KRISHNA TEMPLE',
    '#1e293b',
    '#fde047',
    anisotropy,
  );
  disposables.push(iskconTex);
  const iskconSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 1.4, 10.6),
    new THREE.MeshBasicMaterial({ map: iskconTex }),
  );
  iskconSign.position.set(9.45, 10.6, 0);
  iskconSign.rotation.y = Math.PI / 2;
  group.add(iskconSign);

  return { group, sanctumGoldMat, cyanFloodMat };
}

export interface ChurchStreetBuilt {
  group: THREE.Group;
  fairyLightMat: THREE.MeshStandardMaterial;
}

/**
 * Church Street & Udupi Aaradhya Fairy-Light Promenade Corners (REF-08, REF-17):
 * - Warm 2700K golden string-light curtain strips on corner restaurant & bookstore facades
 * - Vibrant Kannada/English backlit shopfront signage blooming at dusk & night
 */
export function buildChurchStreetPromenade(
  anisotropy: number,
  disposables: Array<{ dispose: () => void }>,
): ChurchStreetBuilt {
  const group = new THREE.Group();
  const fairyLightMat = new THREE.MeshStandardMaterial({
    color: 0xffd24c,
    emissive: 0xffc107,
    emissiveIntensity: 0.42,
    roughness: 0.25,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.72,
    clearcoat: 0.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  disposables.push(fairyLightMat, glassMat, trimMat);

  // Corner 1: Udupi Aaradhya / Sindoora Gardenia corner along Brigade & Church St (-126, 0, 96)
  const udupi = new THREE.Group();
  udupi.position.set(-132, 0, 96);
  const uBody = new THREE.Mesh(new THREE.BoxGeometry(15, 12.5, 13), glassMat);
  uBody.position.y = 6.25;
  const uCanopy = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.5, 13.8), trimMat);
  uCanopy.position.y = 3.8;
  udupi.add(uBody, uCanopy);

  // Vertical fairy-light curtain strands across upper facade (REF-08)
  for (let fx = -6.6; fx <= 6.6; fx += 1.65) {
    const strand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 11.4, 0.14), fairyLightMat);
    strand.position.set(fx, 6.4, 6.6);
    udupi.add(strand);
  }
  const udupiTex = createSignboardTexture(
    'ಉಡುಪಿ ಆರಾಧ್ಯ · ಸಿಂಧೂರ ಗಾರ್ಡೇನಿಯಾ',
    'UDUPI AARADHYA · FILTER COFFEE',
    '#14532d',
    '#fde047',
    anisotropy,
  );
  disposables.push(udupiTex);
  const udupiSign = new THREE.Mesh(
    new THREE.BoxGeometry(12.2, 1.65, 0.24),
    new THREE.MeshBasicMaterial({ map: udupiTex }),
  );
  udupiSign.position.set(0, 4.15, 6.95);
  udupi.add(udupiSign);
  group.add(udupi);

  // Corner 2: Blossom Book House & Matteo Coffea Promenade along Church St (z = 110)
  const shops: Array<{ x: number; z: number; k: string; e: string; bg: string; fg: string }> = [
    {
      x: -72,
      z: 99,
      k: 'ಬ್ಲಾಸಮ್ ಬುಕ್ ಹೌಸ್',
      e: 'BLOSSOM BOOK HOUSE · CHURCH ST',
      bg: '#1d4ed8',
      fg: '#ffffff',
    },
    {
      x: -36,
      z: 99,
      k: 'ಮ್ಯಾಟಿಯೊ ಕಾಫಿಯಾ · ಟ್ರಫಲ್ಸ್',
      e: 'MATTEO COFFEA · TRUFFLES',
      bg: '#78350f',
      fg: '#fde68a',
    },
  ];
  for (const sh of shops) {
    const sg = new THREE.Group();
    sg.position.set(sh.x, 0, sh.z);
    const front = new THREE.Mesh(new THREE.BoxGeometry(12.5, 4.6, 5.2), trimMat);
    front.position.y = 2.3;
    const warmWindow = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.5, 0.2), fairyLightMat);
    warmWindow.position.set(0, 1.5, 2.62);
    const tex = createSignboardTexture(sh.k, sh.e, sh.bg, sh.fg, anisotropy);
    disposables.push(tex);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(10.6, 1.35, 0.22),
      new THREE.MeshBasicMaterial({ map: tex }),
    );
    board.position.set(0, 3.6, 2.66);
    sg.add(front, warmWindow, board);
    group.add(sg);
  }

  // Overhead string-light arches spanning Church Street promenade (z = 110, x = -90..-25)
  for (let ax = -88; ax <= -28; ax += 15) {
    const cable = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 13.8), fairyLightMat);
    cable.position.set(ax, 5.4, 110);
    group.add(cable);
  }

  return { group, fairyLightMat };
}


