import type {
  BranchRouting,
  Bus,
  GenericComponent,
  Line,
  PowerSystem,
  RoutePoint,
  RoutingMode,
  Transformer,
} from '@/types';

/** New branches route orthogonally; files written before routing existed keep straight lines. */
export const DEFAULT_ROUTING_MODE: RoutingMode = 'orthogonal';

/** Half extent of a bus symbol in grid units, used to place anchor points on its edge. */
export const BUS_HALF_EXTENT = 0.5;

export interface BranchGeometry {
  routingMode: RoutingMode;
  waypoints: RoutePoint[];
  fromAnchor: number;
  toAnchor: number;
}

function clampAnchor(value: unknown, fallback = 0.5): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(1, Math.max(0, n));
}

function isPoint(value: unknown): value is RoutePoint {
  const p = value as RoutePoint | null;
  return !!p && typeof p === 'object' && Number.isFinite(p.x) && Number.isFinite(p.y);
}

/**
 * Normalise the routing fields of a branch.
 *
 * `legacy` marks a branch loaded from a file that predates routing: such a
 * branch keeps `straight` so opening an old project does not reshuffle the
 * drawing. New branches get {@link DEFAULT_ROUTING_MODE}.
 */
export function normalizeRouting(
  source: Partial<BranchRouting> | undefined,
  legacy: boolean,
): BranchGeometry {
  const mode: RoutingMode =
    source?.routingMode === 'orthogonal' || source?.routingMode === 'straight'
      ? source.routingMode
      : legacy
        ? 'straight'
        : DEFAULT_ROUTING_MODE;

  const waypoints = Array.isArray(source?.waypoints)
    ? source!.waypoints!.filter(isPoint).map((p) => ({ x: p.x, y: p.y }))
    : [];

  return {
    routingMode: mode,
    waypoints,
    fromAnchor: clampAnchor(source?.fromAnchor),
    toAnchor: clampAnchor(source?.toAnchor),
  };
}

/** Evenly spaced anchors so parallel branches do not stack on one point. */
export function distributeAnchors(count: number): number[] {
  if (!Number.isFinite(count) || count <= 0) return [];
  return Array.from({ length: Math.floor(count) }, (_, i) => (i + 1) / (count + 1));
}

/** Drop consecutive duplicate points so paths stay clean. */
function dedupe(points: RoutePoint[]): RoutePoint[] {
  const out: RoutePoint[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.abs(last.x - p.x) > 1e-9 || Math.abs(last.y - p.y) > 1e-9) out.push(p);
  }
  return out;
}

/**
 * Point on the bus edge where a branch attaches.
 *
 * A horizontal busbar takes branches off its top or bottom edge, a vertical one
 * off its left or right edge, so the first segment always leaves perpendicular
 * to the bar. `anchor` slides along the bar (0 = start, 1 = end).
 */
export function anchorPoint(bus: Bus, anchor: number, towards: RoutePoint): RoutePoint {
  const t = clampAnchor(anchor);
  const horizontal = (bus.orientation ?? 'horizontal') === 'horizontal';
  const offset = (t - 0.5) * 2 * BUS_HALF_EXTENT;
  if (horizontal) {
    return {
      x: bus.x + offset,
      y: bus.y + (towards.y >= bus.y ? BUS_HALF_EXTENT : -BUS_HALF_EXTENT),
    };
  }
  return {
    x: bus.x + (towards.x >= bus.x ? BUS_HALF_EXTENT : -BUS_HALF_EXTENT),
    y: bus.y + offset,
  };
}

/**
 * Manhattan polyline from `from` to `to`.
 *
 * Interior waypoints are honoured as corners: each leg moves horizontally then
 * vertically, which keeps every segment axis-aligned.
 */
export function orthogonalPath(
  from: RoutePoint,
  to: RoutePoint,
  waypoints: RoutePoint[] = [],
): RoutePoint[] {
  const points: RoutePoint[] = [from];
  let current = from;
  for (const stop of [...waypoints, to]) {
    if (Math.abs(stop.x - current.x) > 1e-9 && Math.abs(stop.y - current.y) > 1e-9) {
      points.push({ x: stop.x, y: current.y });
    }
    points.push({ x: stop.x, y: stop.y });
    current = stop;
  }
  return dedupe(points);
}

/** Straight polyline through the waypoints, for the CAD-style direct route. */
export function straightPath(
  from: RoutePoint,
  to: RoutePoint,
  waypoints: RoutePoint[] = [],
): RoutePoint[] {
  return dedupe([from, ...waypoints, to]);
}

export type RoutableBranch = Pick<
  Line | Transformer | GenericComponent,
  'fromBus' | 'toBus' | 'routingMode' | 'waypoints' | 'fromAnchor' | 'toAnchor'
>;

/**
 * Resolve the polyline drawn for a branch.
 *
 * Only the terminal segments are recomputed from the bus positions, so dragging
 * a bus keeps every interior waypoint where the user put it.
 */
export function buildBranchRoute(
  system: Pick<PowerSystem, 'buses'>,
  branch: RoutableBranch,
): RoutePoint[] {
  if (!branch.fromBus || !branch.toBus) return [];
  const buses = new Map(system.buses.map((bus) => [bus.id, bus]));
  const fromBus = buses.get(branch.fromBus);
  const toBus = buses.get(branch.toBus);
  if (!fromBus || !toBus) return [];

  const geometry = normalizeRouting(branch, false);
  const from = anchorPoint(fromBus, geometry.fromAnchor, toBus);
  const to = anchorPoint(toBus, geometry.toAnchor, fromBus);

  return geometry.routingMode === 'orthogonal'
    ? orthogonalPath(from, to, geometry.waypoints)
    : straightPath(from, to, geometry.waypoints);
}

/**
 * Anchors for every branch leaving one busbar, in the order given.
 *
 * Explicit anchors win; the rest are spread evenly so parallel feeders stay
 * readable instead of converging on the bus centre.
 */
export function assignBusbarAnchors(branches: RoutableBranch[], side: 'from' | 'to'): number[] {
  const slots = distributeAnchors(branches.length);
  return branches.map((branch, index) => {
    const explicit = side === 'from' ? branch.fromAnchor : branch.toAnchor;
    return typeof explicit === 'number' && Number.isFinite(explicit) ? clampAnchor(explicit) : slots[index];
  });
}

/** Closest segment of a polyline to `point`, with the projected point on it. */
export function nearestSegment(
  points: RoutePoint[],
  point: RoutePoint,
): { index: number; distance: number; project: RoutePoint } | null {
  if (points.length < 2) return null;
  let best: { index: number; distance: number; project: RoutePoint } | null = null;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq));
    const project = { x: a.x + t * dx, y: a.y + t * dy };
    const distance = Math.hypot(point.x - project.x, point.y - project.y);
    if (!best || distance < best.distance) best = { index: i, distance, project };
  }
  return best;
}

/**
 * Insert a bend vertex at `point`.
 *
 * The new vertex is ordered along the existing waypoint path, so dragging a
 * midpoint handle inserts a corner where the user dropped it rather than at the
 * end of the list.
 */
export function insertWaypointAt(
  waypoints: RoutePoint[],
  point: RoutePoint,
  index?: number,
): { waypoints: RoutePoint[]; index: number } {
  const at = index ?? (waypoints.length === 0
    ? 0
    : (nearestSegment(waypoints, point)?.index ?? waypoints.length - 1) + 1);
  const bounded = Math.min(Math.max(at, 0), waypoints.length);
  return {
    waypoints: [...waypoints.slice(0, bounded), { x: point.x, y: point.y }, ...waypoints.slice(bounded)],
    index: bounded,
  };
}

export function insertWaypoint(waypoints: RoutePoint[], point: RoutePoint): RoutePoint[] {
  return insertWaypointAt(waypoints, point).waypoints;
}

/**
 * Where a new bend belongs when the user grabs the midpoint of routed segment
 * `segmentIndex`.
 *
 * Counting the waypoints that already appear at or before that segment in the
 * route keeps the new bend in drawing order; ordering by the waypoint-only
 * polyline gets it wrong as soon as the router adds corners of its own.
 */
export function insertionIndexForRoute(
  route: RoutePoint[],
  waypoints: RoutePoint[],
  segmentIndex: number,
): number {
  let before = 0;
  for (const waypoint of waypoints) {
    const at = route.findIndex(
      point => Math.abs(point.x - waypoint.x) < 1e-9 && Math.abs(point.y - waypoint.y) < 1e-9,
    );
    if (at >= 0 && at <= segmentIndex) before += 1;
  }
  return before;
}

/** Remove one bend vertex by index. */
export function removeWaypoint(waypoints: RoutePoint[], index: number): RoutePoint[] {
  if (index < 0 || index >= waypoints.length) return waypoints;
  return waypoints.filter((_, i) => i !== index);
}

/** Routing state after "Reset Route": orthogonal, no bends, centred anchors. */
export const RESET_ROUTING = {
  routingMode: 'orthogonal',
  waypoints: [],
  fromAnchor: 0.5,
  toAnchor: 0.5,
} as const satisfies BranchGeometry;

export interface RouteHandle {
  kind: 'vertex' | 'midpoint';
  /** Waypoint index for a vertex, segment index for a midpoint. */
  index: number;
  point: RoutePoint;
}

/** Draggable bend vertices, one per user waypoint. */
export function vertexHandles(waypoints: RoutePoint[]): RouteHandle[] {
  return waypoints.map((point, index) => ({ kind: 'vertex' as const, index, point }));
}

/** Handles at the middle of every routed segment; dragging one inserts a bend there. */
export function midpointHandles(route: RoutePoint[]): RouteHandle[] {
  const handles: RouteHandle[] = [];
  for (let i = 0; i < route.length - 1; i += 1) {
    const a = route[i];
    const b = route[i + 1];
    handles.push({ kind: 'midpoint', index: i, point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } });
  }
  return handles;
}

/** Closest handle within `tolerance`, vertices winning ties so bends stay grabbable. */
export function hitTestHandles(
  handles: RouteHandle[],
  point: RoutePoint,
  tolerance: number,
): RouteHandle | null {
  let best: { handle: RouteHandle; distance: number } | null = null;
  for (const handle of handles) {
    const distance = Math.hypot(handle.point.x - point.x, handle.point.y - point.y);
    if (distance > tolerance) continue;
    if (!best || distance < best.distance
        || (distance === best.distance && handle.kind === 'vertex')) {
      best = { handle, distance };
    }
  }
  return best?.handle ?? null;
}

/** Where a branch runs closest to `point`, if it is within `tolerance`. */
export function findBranchAt(
  system: Pick<PowerSystem, 'buses' | 'lines' | 'transformers'>,
  point: RoutePoint,
  tolerance = 0.4,
): { kind: 'line' | 'transformer'; branch: Line | Transformer } | null {
  const candidates: { kind: 'line' | 'transformer'; branch: Line | Transformer; distance: number }[] = [];
  const consider = (kind: 'line' | 'transformer', branch: Line | Transformer) => {
    const hit = nearestSegment(buildBranchRoute(system as PowerSystem, branch), point);
    if (!hit || hit.distance > tolerance) return;
    candidates.push({ kind, branch, distance: hit.distance });
  };
  system.lines.forEach(branch => consider('line', branch));
  system.transformers.forEach(branch => consider('transformer', branch));
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.distance - b.distance);
  return { kind: candidates[0].kind, branch: candidates[0].branch };
}

/** Fraction of the polyline length that comes before segment `index`'s projection. */
export function routeRatio(route: RoutePoint[], index: number, project: RoutePoint): number {
  let total = 0;
  let before = 0;
  for (let i = 0; i < route.length - 1; i += 1) {
    const length = Math.hypot(route[i + 1].x - route[i].x, route[i + 1].y - route[i].y);
    total += length;
    if (i < index) before += length;
    else if (i === index) before += Math.hypot(project.x - route[i].x, project.y - route[i].y);
  }
  if (total === 0) return 0.5;
  return Math.min(1, Math.max(0, before / total));
}

function uniqueId(taken: Set<string>, base: string): string {
  let id = base;
  let n = 2;
  while (taken.has(id)) id = `${base}_${n++}`;
  return id;
}

/**
 * Split a branch at `point` by inserting a bus there.
 *
 * Impedance is apportioned by where the point falls along the routed polyline, so
 * the two halves add up to the original. Waypoints are dropped: each half is a
 * fresh route between its end bus and the new one.
 */
export function splitBranchAt(
  system: PowerSystem,
  kind: 'line' | 'transformer',
  branchId: string,
  point: RoutePoint,
): { system: PowerSystem; busId: string } | null {
  const branch = kind === 'line'
    ? system.lines.find(item => item.id === branchId)
    : system.transformers.find(item => item.id === branchId);
  if (!branch) return null;

  const hit = nearestSegment(buildBranchRoute(system, branch), point);
  if (!hit) return null;
  const ratio = routeRatio(buildBranchRoute(system, branch), hit.index, hit.project);

  const taken = new Set(system.buses.map(bus => bus.id));
  const busId = uniqueId(taken, `${branch.id}_s`);
  const takenBranches = new Set([
    ...system.lines.map(item => item.id),
    ...system.transformers.map(item => item.id),
  ]);
  const firstId = uniqueId(takenBranches, `${branch.id}_a`);
  const secondId = uniqueId(takenBranches, `${branch.id}_b`);

  const newBus: Bus = {
    id: busId,
    name: `Bus ${busId}`,
    type: 'pq',
    voltage: 1,
    angle: 0,
    vmin: 0.9,
    vmax: 1.1,
    area: 1,
    region: 1,
    x: hit.project.x,
    y: hit.project.y,
    active: true,
  };

  const label = branch.name ?? branch.id;
  const shared = { waypoints: [] as RoutePoint[] };
  const first = kind === 'line'
    ? {
        ...(branch as Line),
        ...shared,
        id: firstId,
        name: `${label} (1)`,
        toBus: busId,
        resistance: branch.resistance * ratio,
        reactance: branch.reactance * ratio,
        susceptance: (branch as Line).susceptance * ratio,
      }
    : {
        ...(branch as Transformer),
        ...shared,
        id: firstId,
        name: `${label} (1)`,
        toBus: busId,
        resistance: branch.resistance * ratio,
        reactance: branch.reactance * ratio,
      };
  const second = kind === 'line'
    ? {
        ...(branch as Line),
        ...shared,
        id: secondId,
        name: `${label} (2)`,
        fromBus: busId,
        resistance: branch.resistance * (1 - ratio),
        reactance: branch.reactance * (1 - ratio),
        susceptance: (branch as Line).susceptance * (1 - ratio),
      }
    : {
        ...(branch as Transformer),
        ...shared,
        id: secondId,
        name: `${label} (2)`,
        fromBus: busId,
        resistance: branch.resistance * (1 - ratio),
        reactance: branch.reactance * (1 - ratio),
      };

  const next: PowerSystem = { ...system, buses: [...system.buses, newBus] };
  if (kind === 'line') {
    next.lines = [...system.lines.filter(item => item.id !== branchId), first as Line, second as Line];
  } else {
    next.transformers = [
      ...system.transformers.filter(item => item.id !== branchId),
      first as Transformer,
      second as Transformer,
    ];
  }
  return { system: next, busId };
}
