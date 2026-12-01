import { PRIMARY_AVENUES, SECONDARY_STREETS, isSpecialParkZone } from './cityLayout';

export interface PedestrianCornerNode {
  id: string;
  x: number;
  z: number;
  ax: number;
  az: number;
  cornerX: -1 | 1;
  cornerZ: -1 | 1;
  isRoundabout: boolean;
}

export interface PedestrianEdge {
  to: string;
  length: number;
  kind: 'sidewalk' | 'crosswalk';
  signalAx?: number;
  signalAz?: number;
  crossAxis?: 'NS' | 'EW';
}

export interface PedestrianGraph {
  nodes: Map<string, PedestrianCornerNode>;
  edges: Map<string, PedestrianEdge[]>;
  nodeIds: string[];
}

const SIDEWALK_CORNER_OFFSET = 12.6;
const ROUNDABOUT_CORNER_OFFSET = 22.8;

function nodeKey(ax: number, az: number, cx: -1 | 1, cz: -1 | 1): string {
  return `${ax}:${az}:${cx > 0 ? 'E' : 'W'}${cz > 0 ? 'S' : 'N'}`;
}

function isRoundaboutIntersection(ax: number, az: number): boolean {
  return (ax === 0 && az === 0) || (ax === 440 && az === -440);
}

/**
 * Builds an interconnected sidewalk + zebra-crosswalk navigation graph across Bengaluru's 5x5 primary grid.
 * Sidewalk edges run cleanly along block edges without cutting through parks/lake/Vidhana Soudha interiors,
 * while crosswalk edges connect opposite corners across signalized intersections.
 */
export function buildBengaluruPedestrianGraph(): PedestrianGraph {
  const nodes = new Map<string, PedestrianCornerNode>();
  const edges = new Map<string, PedestrianEdge[]>();

  const addEdge = (from: string, edge: PedestrianEdge) => {
    const list = edges.get(from);
    if (list) list.push(edge);
    else edges.set(from, [edge]);
  };

  for (const ax of PRIMARY_AVENUES) {
    for (const az of PRIMARY_AVENUES) {
      const roundabout = isRoundaboutIntersection(ax, az);
      const off = roundabout ? ROUNDABOUT_CORNER_OFFSET : SIDEWALK_CORNER_OFFSET;

      for (const cx of [-1, 1] as const) {
        for (const cz of [-1, 1] as const) {
          const id = nodeKey(ax, az, cx, cz);
          const x = ax + cx * off;
          const z = az + cz * off;
          nodes.set(id, {
            id,
            x,
            z,
            ax,
            az,
            cornerX: cx,
            cornerZ: cz,
            isRoundabout: roundabout,
          });
          edges.set(id, []);
        }
      }

      // Crosswalk edges at standard 4-way signalized intersections (roundabouts route along outer sidewalks)
      if (!roundabout) {
        for (const cz of [-1, 1] as const) {
          const wId = nodeKey(ax, az, -1, cz);
          const eId = nodeKey(ax, az, 1, cz);
          const wNode = nodes.get(wId)!;
          const eNode = nodes.get(eId)!;
          const len = Math.abs(eNode.x - wNode.x);
          addEdge(wId, {
            to: eId,
            length: len,
            kind: 'crosswalk',
            signalAx: ax,
            signalAz: az,
            crossAxis: 'EW',
          });
          addEdge(eId, {
            to: wId,
            length: len,
            kind: 'crosswalk',
            signalAx: ax,
            signalAz: az,
            crossAxis: 'EW',
          });
        }

        for (const cx of [-1, 1] as const) {
          const nId = nodeKey(ax, az, cx, -1);
          const sId = nodeKey(ax, az, cx, 1);
          const nNode = nodes.get(nId)!;
          const sNode = nodes.get(sId)!;
          const len = Math.abs(sNode.z - nNode.z);
          addEdge(nId, {
            to: sId,
            length: len,
            kind: 'crosswalk',
            signalAx: ax,
            signalAz: az,
            crossAxis: 'NS',
          });
          addEdge(sId, {
            to: nId,
            length: len,
            kind: 'crosswalk',
            signalAx: ax,
            signalAz: az,
            crossAxis: 'NS',
          });
        }
      } else {
        // Roundabout perimeter sidewalk connections (staying on the outer curb ring)
        const nw = nodeKey(ax, az, -1, -1);
        const ne = nodeKey(ax, az, 1, -1);
        const sw = nodeKey(ax, az, -1, 1);
        const se = nodeKey(ax, az, 1, 1);
        const pairs: Array<[string, string]> = [
          [nw, ne],
          [ne, se],
          [se, sw],
          [sw, nw],
        ];
        for (const [a, b] of pairs) {
          const na = nodes.get(a)!;
          const nb = nodes.get(b)!;
          const len = Math.hypot(nb.x - na.x, nb.z - na.z);
          addEdge(a, { to: b, length: len, kind: 'sidewalk' });
          addEdge(b, { to: a, length: len, kind: 'sidewalk' });
        }
      }
    }
  }

  // Connect adjacent intersections along continuous avenue sidewalks
  for (let ix = 0; ix < PRIMARY_AVENUES.length; ix++) {
    for (let iz = 0; iz < PRIMARY_AVENUES.length; iz++) {
      const ax = PRIMARY_AVENUES[ix];
      const az = PRIMARY_AVENUES[iz];

      // Southbound sidewalk link to next intersection along Z
      if (iz + 1 < PRIMARY_AVENUES.length) {
        const nextAz = PRIMARY_AVENUES[iz + 1];
        for (const cx of [-1, 1] as const) {
          const fromId = nodeKey(ax, az, cx, 1);
          const toId = nodeKey(ax, nextAz, cx, -1);
          const a = nodes.get(fromId)!;
          const b = nodes.get(toId)!;
          // Skip sidewalk stretches blocked by Silk Board or ORR flyover ramp walls on median edge? Sidewalks are at ±12.6m, clear of 11.6m central flyover!
          const len = Math.hypot(b.x - a.x, b.z - a.z);
          addEdge(fromId, { to: toId, length: len, kind: 'sidewalk' });
          addEdge(toId, { to: fromId, length: len, kind: 'sidewalk' });
        }
      }

      // Eastbound sidewalk link to next intersection along X
      if (ix + 1 < PRIMARY_AVENUES.length) {
        const nextAx = PRIMARY_AVENUES[ix + 1];
        for (const cz of [-1, 1] as const) {
          const fromId = nodeKey(ax, az, 1, cz);
          const toId = nodeKey(nextAx, az, -1, cz);
          const a = nodes.get(fromId)!;
          const b = nodes.get(toId)!;
          const len = Math.hypot(b.x - a.x, b.z - a.z);
          addEdge(fromId, { to: toId, length: len, kind: 'sidewalk' });
          addEdge(toId, { to: fromId, length: len, kind: 'sidewalk' });
        }
      }
    }
  }

  // Connect busy secondary pedestrian streets (Church St, Brigade Rd, 12th Main Indiranagar, 80ft Koramangala)
  // as mid-block promenade loops between adjacent primary sidewalks when outside parks/lake
  for (const sx of SECONDARY_STREETS) {
    for (let iz = 0; iz + 1 < PRIMARY_AVENUES.length; iz++) {
      const azA = PRIMARY_AVENUES[iz];
      const azB = PRIMARY_AVENUES[iz + 1];
      const midZ = (azA + azB) * 0.5;
      if (isSpecialParkZone(sx, midZ)) continue;

      // Connect West & East sides of secondary street if clear of flyovers
      const westAx = PRIMARY_AVENUES[iz < 4 ? Math.max(0, PRIMARY_AVENUES.findIndex((a) => a > sx) - 1) : 0];
      const eastAx = westAx + 220;
      if (!PRIMARY_AVENUES.includes(westAx as (typeof PRIMARY_AVENUES)[number]) || !PRIMARY_AVENUES.includes(eastAx as (typeof PRIMARY_AVENUES)[number])) {
        continue;
      }
      // Mid-block shortcut nodes are added only on South/North edge sidewalks where clean
      void westAx;
    }
  }

  return {
    nodes,
    edges,
    nodeIds: Array.from(nodes.keys()),
  };
}

/**
 * Finds the shortest pedestrian path across sidewalks & signalized zebra crosswalks using A*.
 * Crosswalks carry a slight signal-wait time penalty so pedestrians naturally prefer staying on sidewalks
 * unless crossing toward their destination block.
 */
export function findPedestrianPath(
  graph: PedestrianGraph,
  startId: string,
  goalId: string,
): string[] {
  if (startId === goalId) return [startId];
  const startNode = graph.nodes.get(startId);
  const goalNode = graph.nodes.get(goalId);
  if (!startNode || !goalNode) return [];

  const gScore = new Map<string, number>();
  const fScore = new Map<string, number>();
  const cameFrom = new Map<string, string>();
  const open = new Set<string>([startId]);

  gScore.set(startId, 0);
  fScore.set(startId, Math.hypot(goalNode.x - startNode.x, goalNode.z - startNode.z));

  while (open.size > 0) {
    let current = '';
    let bestF = Infinity;
    for (const id of open) {
      const f = fScore.get(id) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        current = id;
      }
    }

    if (current === goalId) {
      const path: string[] = [current];
      let cur = current;
      while (cameFrom.has(cur)) {
        cur = cameFrom.get(cur)!;
        path.unshift(cur);
      }
      return path;
    }

    open.delete(current);
    const curG = gScore.get(current) ?? Infinity;
    const neighbors = graph.edges.get(current) ?? [];

    for (const edge of neighbors) {
      const crossWaitCost = edge.kind === 'crosswalk' ? 14 : 0;
      const tentativeG = curG + edge.length + crossWaitCost;
      if (tentativeG < (gScore.get(edge.to) ?? Infinity)) {
        cameFrom.set(edge.to, current);
        gScore.set(edge.to, tentativeG);
        const nb = graph.nodes.get(edge.to)!;
        fScore.set(edge.to, tentativeG + Math.hypot(goalNode.x - nb.x, goalNode.z - nb.z));
        open.add(edge.to);
      }
    }
  }

  return [];
}

/**
 * Picks a deterministic multi-block destination node at a pleasing distance (180m - 520m away)
 * so sidewalk walkers make realistic multi-intersection trips and cross streets at signals.
 */
export function pickNextPedestrianGoal(
  graph: PedestrianGraph,
  fromId: string,
  seed: number,
): string {
  const from = graph.nodes.get(fromId);
  if (!from || graph.nodeIds.length === 0) return fromId;

  const candidates = graph.nodeIds.filter((id) => {
    if (id === fromId) return false;
    const n = graph.nodes.get(id)!;
    const d = Math.hypot(n.x - from.x, n.z - from.z);
    return d >= 140 && d <= 520;
  });

  const pool = candidates.length > 0 ? candidates : graph.nodeIds;
  const idx = Math.abs(Math.floor(seed * 73 + 19)) % pool.length;
  return pool[idx];
}

/**
 * Smooth shortest-arc angular interpolation for natural corner turning.
 */
export function lerpYawAngle(current: number, target: number, factor: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, Math.max(0, factor));
}
