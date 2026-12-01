export const PRIMARY_AVENUES = [-440, -220, 0, 220, 440] as const;
export const SECONDARY_STREETS = [-330, -110, 110, 330] as const;
export const PRIMARY_ROAD_HALF_WIDTH = 10.5;
export const SECONDARY_ROAD_HALF_WIDTH = 5.8;
export const CITY_BOUND = 560;

export type BuildingTier = 'kiosk' | 'low' | 'mid' | 'high' | 'skyscraper';
export type BuildingStyle = 'darshini' | 'commercial' | 'apartment' | 'techpark' | 'heritage';

export interface CityBuildingSpec {
  id: number;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  tier: BuildingTier;
  style: BuildingStyle;
  colorHex: number;
  hasSintex: boolean;
  hasHvac: boolean;
  hasAwning: boolean;
  hasSpire: boolean;
  isHeroModel?: boolean;
}

export interface StreetLabelSpec {
  name: string;
  x: number;
  z: number;
  orientation: 'NS' | 'EW';
  tier: 'primary' | 'secondary';
}

export interface RoadNode {
  x: number;
  z: number;
}

/**
 * Checks whether (x, z) lies inside Bengaluru's protected parks, lake, or palace grounds
 * where secondary through-streets and generic buildings must NOT cut through.
 */
export function isSpecialParkZone(x: number, z: number): boolean {
  // Cubbon Park (x: -205..-20, z: -205..-20)
  if (x >= -205 && x <= -20 && z >= -205 && z <= -20) return true;
  // Ulsoor Lake (x: 20..205, z: -205..-20)
  if (x >= 20 && x <= 205 && z >= -205 && z <= -20) return true;
  // Lalbagh Botanical Garden (x: -420..-235, z: 20..205)
  if (x >= -420 && x <= -235 && z >= 20 && z <= 205) return true;
  // Vidhana Soudha Palace Grounds (x: -318..-235, z: -125..-20)
  if (x >= -318 && x <= -235 && z >= -125 && z <= -20) return true;
  // Kempegowda Bus Station (KBS / Majestic) Terminal & Bus Bays (x: -420..-324, z: -196..-24)
  if (x >= -420 && x <= -324 && z >= -196 && z <= -24) return true;
  // M. Chinnaswamy Cricket Stadium Grounds (x: -86..-24, z: -306..-244)
  if (x >= -86 && x <= -24 && z >= -306 && z <= -244) return true;
  // KR Market Terracotta Heritage Hall & Flower Bazaar (x: -418..-342, z: 242..312)
  if (x >= -418 && x <= -342 && z >= 242 && z <= 312) return true;
  // ISKCON Sri Radha Krishna Temple Hill (Rajajinagar NW block: x: -418..-352, z: -308..-242)
  if (x >= -418 && x <= -352 && z >= -308 && z <= -242) return true;
  return false;
}

/**
 * True if a secondary 12m neighborhood street segment at (x, z) is allowed (outside parks/lake/palace).
 */
export function isSecondarySegmentAllowed(axis: 'NS' | 'EW', coord: number, along: number): boolean {
  const x = axis === 'NS' ? coord : along;
  const z = axis === 'NS' ? along : coord;
  if (Math.abs(x) > 540 || Math.abs(z) > 540) return false;
  if (isSpecialParkZone(x, z)) return false;
  // Don't draw a secondary street across flyover ramps!
  if (Math.abs(x) < 18 && z >= 345 && z <= 535) return false;
  if (Math.abs(z + 440) < 18 && x >= -95 && x <= 95) return false;
  if (Math.abs(x - 440) < 18 && z >= 125 && z <= 315) return false;
  return true;
}

/**
 * Checks whether (x, z) is on any drivable primary avenue, secondary street, or roundabout.
 */
export function isOnStreetOrAvenue(x: number, z: number): boolean {
  if (Math.abs(x) > CITY_BOUND || Math.abs(z) > CITY_BOUND) return false;

  // Trinity Circle roundabout (0, 0) & Hebbal NE loop (440, -440)
  const r0 = Math.hypot(x, z);
  if (r0 < 9.5) return false;
  if (r0 <= 28) return true;
  const rNe = Math.hypot(x - 440, z + 440);
  if (rNe < 9.5) return false;
  if (rNe <= 28) return true;

  for (const ax of PRIMARY_AVENUES) {
    if (Math.abs(x - ax) <= PRIMARY_ROAD_HALF_WIDTH) return true;
  }
  for (const az of PRIMARY_AVENUES) {
    if (Math.abs(z - az) <= PRIMARY_ROAD_HALF_WIDTH) return true;
  }

  // Secondary neighborhood streets (12m wide) outside parks/lake/Vidhana Soudha/flyovers
  for (const sx of SECONDARY_STREETS) {
    if (Math.abs(x - sx) <= SECONDARY_ROAD_HALF_WIDTH && isSecondarySegmentAllowed('NS', sx, z)) {
      return true;
    }
  }
  for (const sz of SECONDARY_STREETS) {
    if (Math.abs(z - sz) <= SECONDARY_ROAD_HALF_WIDTH && isSecondarySegmentAllowed('EW', sz, x)) {
      return true;
    }
  }

  return false;
}

/**
 * Full Bengaluru street network intersection nodes for GPS routing across primary & secondary streets.
 */
export function getDrivableRoadNodes(): RoadNode[] {
  const allCoords = [-440, -330, -220, -110, 0, 110, 220, 330, 440];
  const nodes: RoadNode[] = [];
  for (const x of allCoords) {
    for (const z of allCoords) {
      const xIsSec = (SECONDARY_STREETS as readonly number[]).includes(x);
      const zIsSec = (SECONDARY_STREETS as readonly number[]).includes(z);
      if ((xIsSec || zIsSec) && isSpecialParkZone(x, z)) continue;
      // Skip secondary cross-streets right inside flyover elevated centerlines
      if (zIsSec && x === 0 && z >= 350 && z <= 530) continue;
      if (xIsSec && z === -440 && Math.abs(x) <= 90) continue;
      if (zIsSec && x === 440 && z >= 130 && z <= 310) continue;
      nodes.push({ x, z });
    }
  }
  return nodes;
}

// Deterministic pseudo-random helper
function hash2d(ix: number, iz: number, slot: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + slot * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function getZoneProfile(cx: number, cz: number): {
  minH: number;
  maxH: number;
  styles: BuildingStyle[];
  tints: number[];
} {
  // Electronic City / Silk Board / ORR Bellandur / Hebbal Tech Corridors -> Tall Glass Skyscrapers + Mid Offices
  if (cz >= 320 || cx >= 320 || cz <= -340) {
    return {
      minH: 14,
      maxH: 64,
      styles: ['techpark', 'commercial', 'techpark', 'apartment'],
      tints: [0xe2e8f0, 0xcbd5e1, 0xdbeafe, 0xf1f5f9],
    };
  }
  // MG Road / Trinity / UB City CBD -> Mix of tall corporate towers, retail & heritage
  if (cx >= -210 && cx <= 110 && cz >= -10 && cz <= 210) {
    return {
      minH: 10,
      maxH: 54,
      styles: ['commercial', 'techpark', 'darshini', 'apartment'],
      tints: [0xfef3c7, 0xe2e8f0, 0xf5f5f4, 0xdbeafe],
    };
  }
  // Indiranagar & Koramangala -> Cozy Darshinis, boutiques, cafes & 4-7 story residential blocks
  if (cx >= 110 && cx <= 330 && cz >= -210 && cz <= 320) {
    return {
      minH: 5.5,
      maxH: 28,
      styles: ['darshini', 'apartment', 'commercial', 'apartment'],
      tints: [0xfef3c7, 0xfde68a, 0xe7e5e4, 0xfecdd3, 0xd1fae5],
    };
  }
  // Majestic / KR Market / Basavanagudi / Malleswaram -> Dense low-to-mid traditional market blocks & heritage
  return {
    minH: 5.0,
    maxH: 24,
    styles: ['commercial', 'darshini', 'apartment', 'heritage'],
    tints: [0xfde68a, 0xfed7aa, 0xe7e5e4, 0xfecaca, 0xf5f5f4],
  };
}

function isFootprintClear(x: number, z: number, w: number, d: number): boolean {
  const hw = w * 0.5 + 1.8;
  const hd = d * 0.5 + 1.8;

  // Check primary avenues (10.5m road + 3.4m sidewalk = 13.9m)
  for (const ax of PRIMARY_AVENUES) {
    if (Math.abs(x - ax) < 15.2 + hw) return false;
  }
  for (const az of PRIMARY_AVENUES) {
    if (Math.abs(z - az) < 15.2 + hd) return false;
  }
  // Check secondary streets (5.8m road + 2.0m sidewalk = 7.8m)
  for (const sx of SECONDARY_STREETS) {
    if (Math.abs(x - sx) < 9.0 + hw) return false;
  }
  for (const sz of SECONDARY_STREETS) {
    if (Math.abs(z - sz) < 9.0 + hd) return false;
  }

  // Roundabouts & Namma Metro viaduct clearance
  if (Math.hypot(x, z) < 34 + Math.max(hw, hd)) return false;
  if (Math.hypot(x - 440, z + 440) < 34 + Math.max(hw, hd)) return false;
  if (x > -170 && z - hd < -6 && z + hd > -26) return false;

  // Special parks, lake, Vidhana Soudha & Majestic Clock Tower
  const corners = [
    [x - hw, z - hd],
    [x + hw, z - hd],
    [x - hw, z + hd],
    [x + hw, z + hd],
    [x, z],
  ];
  for (const [cx, cz] of corners) {
    if (isSpecialParkZone(cx, cz)) return false;
  }

  return true;
}

function generateCityBuildings(): CityBuildingSpec[] {
  const list: CityBuildingSpec[] = [];
  let id = 1;

  // Sub-block centers between the 9x9 grid lines (-550..+550)
  const blockCenters = [-495, -385, -275, -165, -55, 55, 165, 275, 385, 495];

  // Explicit Hero Bengaluru Skyscrapers (UB City, WTC, Manyata, Bellandur)
  const heroTowers: Array<Omit<CityBuildingSpec, 'id'>> = [
    // UB City Luxury Skyscrapers (South of Cubbon Park on Kasturba/Vittal Mallya)
    {
      x: -162,
      z: 48,
      w: 22,
      d: 22,
      h: 64,
      tier: 'skyscraper',
      style: 'techpark',
      colorHex: 0xdbeafe,
      hasSintex: false,
      hasHvac: true,
      hasAwning: false,
      hasSpire: true,
      isHeroModel: true,
    },
    {
      x: -162,
      z: 78,
      w: 18,
      d: 18,
      h: 48,
      tier: 'skyscraper',
      style: 'techpark',
      colorHex: 0xe2e8f0,
      hasSintex: false,
      hasHvac: true,
      hasAwning: false,
      hasSpire: false,
      isHeroModel: true,
    },
    // World Trade Center North (West / Malleswaram-Hebbal corridor)
    {
      x: -385,
      z: -385,
      w: 24,
      d: 24,
      h: 68,
      tier: 'skyscraper',
      style: 'techpark',
      colorHex: 0xe0f2fe,
      hasSintex: false,
      hasHvac: true,
      hasAwning: false,
      hasSpire: true,
    },
    // MG Road Utility Building / Barton Centre tall landmark
    {
      x: -55,
      z: 44,
      w: 18,
      d: 20,
      h: 52,
      tier: 'skyscraper',
      style: 'commercial',
      colorHex: 0xf1f5f9,
      hasSintex: false,
      hasHvac: true,
      hasAwning: true,
      hasSpire: true,
      isHeroModel: true,
    },
    // EcoSpace & Bellandur ORR Signature Towers
    {
      x: 492,
      z: 165,
      w: 24,
      d: 24,
      h: 62,
      tier: 'skyscraper',
      style: 'techpark',
      colorHex: 0xdbeafe,
      hasSintex: false,
      hasHvac: true,
      hasAwning: false,
      hasSpire: true,
    },
    {
      x: 492,
      z: -60,
      w: 22,
      d: 24,
      h: 56,
      tier: 'skyscraper',
      style: 'techpark',
      colorHex: 0xe2e8f0,
      hasSintex: false,
      hasHvac: true,
      hasAwning: false,
      hasSpire: true,
    },
  ];

  for (const ht of heroTowers) {
    if (isFootprintClear(ht.x, ht.z, ht.w, ht.d)) {
      list.push({ id: id++, ...ht });
    }
  }

  // Populate every 110x110 urban sub-block with 3-4 varied small-to-tall buildings
  const slotOffsets = [
    { dx: -22, dz: -22 },
    { dx: 22, dz: -22 },
    { dx: -22, dz: 22 },
    { dx: 22, dz: 22 },
  ];

  for (let ix = 0; ix < blockCenters.length; ix++) {
    for (let iz = 0; iz < blockCenters.length; iz++) {
      const bx = blockCenters[ix];
      const bz = blockCenters[iz];
      if (isSpecialParkZone(bx, bz)) continue;

      const profile = getZoneProfile(bx, bz);

      for (let s = 0; s < slotOffsets.length; s++) {
        const r1 = hash2d(ix, iz, s * 3 + 1);
        const r2 = hash2d(ix, iz, s * 3 + 2);
        const r3 = hash2d(ix, iz, s * 3 + 3);

        // Leave occasional pocket parks / parking courtyards (~14%) for breathing room
        if (r1 < 0.14) continue;

        const px = bx + slotOffsets[s].dx + (r2 - 0.5) * 4;
        const pz = bz + slotOffsets[s].dz + (r3 - 0.5) * 4;

        // Height distribution biased realistically: many small/mid buildings + occasional tall towers
        const hCurve = Math.pow(r1, 1.35);
        const h = Number((profile.minH + (profile.maxH - profile.minH) * hCurve).toFixed(1));
        const tier: BuildingTier =
          h < 7.5
            ? 'kiosk'
            : h < 13.5
              ? 'low'
              : h < 25
                ? 'mid'
                : h < 40
                  ? 'high'
                  : 'skyscraper';

        const w =
          tier === 'kiosk'
            ? 8 + r2 * 4
            : tier === 'low'
              ? 11 + r2 * 6
              : tier === 'mid'
                ? 13 + r2 * 7
                : 16 + r2 * 8;
        const d =
          tier === 'kiosk'
            ? 8 + r3 * 4
            : tier === 'low'
              ? 11 + r3 * 6
              : tier === 'mid'
                ? 13 + r3 * 7
                : 16 + r3 * 8;

        if (!isFootprintClear(px, pz, w, d)) continue;
        // Skip overlaps with hero towers
        if (list.some((b) => Math.abs(b.x - px) < (b.w + w) * 0.52 && Math.abs(b.z - pz) < (b.d + d) * 0.52)) {
          continue;
        }

        const style =
          tier === 'kiosk'
            ? 'darshini'
            : profile.styles[Math.floor(r2 * profile.styles.length) % profile.styles.length];
        const colorHex = profile.tints[Math.floor(r3 * profile.tints.length) % profile.tints.length];

        list.push({
          id: id++,
          x: Number(px.toFixed(1)),
          z: Number(pz.toFixed(1)),
          w: Number(w.toFixed(1)),
          d: Number(d.toFixed(1)),
          h,
          tier,
          style,
          colorHex,
          hasSintex: style === 'apartment' || (tier === 'low' && r2 > 0.45),
          hasHvac: tier === 'high' || tier === 'skyscraper' || style === 'techpark',
          hasAwning: style === 'darshini' || (style === 'commercial' && r3 > 0.35),
          hasSpire: tier === 'skyscraper' && r2 > 0.4,
        });
      }
    }
  }

  return list;
}

export const CITY_BUILDINGS: CityBuildingSpec[] = generateCityBuildings();

export const STREET_LABELS: StreetLabelSpec[] = [
  // Primary Arterials
  { name: 'MG Road', x: -75, z: 0, orientation: 'EW', tier: 'primary' },
  { name: 'CMH Road', x: 280, z: 0, orientation: 'EW', tier: 'primary' },
  { name: 'Ambedkar Veedhi', x: -220, z: -65, orientation: 'NS', tier: 'primary' },
  { name: 'Hosur Rd · Silk Board', x: 0, z: 330, orientation: 'NS', tier: 'primary' },
  { name: '100ft Rd Indiranagar', x: 220, z: -80, orientation: 'NS', tier: 'primary' },
  { name: 'Outer Ring Rd (ORR)', x: 440, z: 40, orientation: 'NS', tier: 'primary' },
  { name: 'Bellary Rd · Hebbal', x: 0, z: -440, orientation: 'EW', tier: 'primary' },
  { name: 'Majestic · KG Rd', x: -440, z: -55, orientation: 'NS', tier: 'primary' },
  { name: 'Electronic City Expy', x: 220, z: 440, orientation: 'EW', tier: 'primary' },
  // Secondary Neighborhood Streets
  { name: 'Brigade Road', x: -110, z: 165, orientation: 'NS', tier: 'secondary' },
  { name: 'Church Street', x: -55, z: 110, orientation: 'EW', tier: 'secondary' },
  { name: '12th Main Indiranagar', x: 330, z: -55, orientation: 'NS', tier: 'secondary' },
  { name: '80ft Rd Koramangala', x: 110, z: 275, orientation: 'NS', tier: 'secondary' },
  { name: 'Ulsoor Promenade', x: 110, z: -265, orientation: 'NS', tier: 'secondary' },
  { name: 'Sampige Rd', x: -330, z: -275, orientation: 'NS', tier: 'secondary' },
  { name: 'HSR 27th Main', x: 165, z: 330, orientation: 'EW', tier: 'secondary' },
];

export function isCollidingCityBuilding(x: number, z: number, radius = 0.55): boolean {
  for (const b of CITY_BUILDINGS) {
    if (
      Math.abs(x - b.x) < b.w * 0.5 + radius &&
      Math.abs(z - b.z) < b.d * 0.5 + radius
    ) {
      return true;
    }
  }
  // Keep clear of Ulsoor Lake water basin (x: 42..178, z: -178..-42)
  if (x >= 42 && x <= 178 && z >= -178 && z <= -42) return true;
  // Keep clear of Vidhana Soudha solid palace footprint (x: -312..-258, z: -118..-26)
  if (x >= -312 && x <= -258 && z >= -118 && z <= -26) return true;
  return false;
}

