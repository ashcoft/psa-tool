import { describe, expect, it } from 'vitest';
import {
  assignBusbarAnchors,
  anchorPoint,
  buildBranchRoute,
  DEFAULT_ROUTING_MODE,
  distributeAnchors,
  normalizeRouting,
  orthogonalPath,
  straightPath,
  insertWaypoint,
  nearestSegment,
  removeWaypoint,
  RESET_ROUTING,
  vertexHandles,
  midpointHandles,
  hitTestHandles,
  insertWaypointAt,
  insertionIndexForRoute,
  findBranchAt,
  routeRatio,
  splitBranchAt,
} from './routing';
import { normalizeSystem } from './project';
import type { Bus } from '@/types';

function bus(id: string, x: number, y: number, orientation?: 'horizontal' | 'vertical'): Bus {
  return {
    id,
    name: id,
    type: 'pq',
    voltage: 1,
    angle: 0,
    vmin: 0.9,
    vmax: 1.1,
    area: 1,
    region: 1,
    x,
    y,
    orientation,
    active: true,
  };
}

const isAxisAligned = (points: { x: number; y: number }[]) =>
  points.every((p, i) => {
    if (i === 0) return true;
    const prev = points[i - 1];
    return Math.abs(prev.x - p.x) < 1e-9 || Math.abs(prev.y - p.y) < 1e-9;
  });

describe('normalizeRouting', () => {
  it('keeps legacy branches straight so old projects look unchanged', () => {
    const geometry = normalizeRouting(undefined, true);
    expect(geometry.routingMode).toBe('straight');
    expect(geometry.waypoints).toEqual([]);
    expect(geometry.fromAnchor).toBe(0.5);
  });

  it('defaults new branches to orthogonal', () => {
    expect(normalizeRouting(undefined, false).routingMode).toBe(DEFAULT_ROUTING_MODE);
    expect(DEFAULT_ROUTING_MODE).toBe('orthogonal');
  });

  it('honours an explicit mode', () => {
    expect(normalizeRouting({ routingMode: 'straight' }, false).routingMode).toBe('straight');
    expect(normalizeRouting({ routingMode: 'orthogonal' }, true).routingMode).toBe('orthogonal');
  });

  it('clamps anchors into 0..1 and drops malformed waypoints', () => {
    const geometry = normalizeRouting(
      { fromAnchor: -3, toAnchor: 9, waypoints: [{ x: 1, y: 2 }, { x: Number.NaN, y: 0 }] as never },
      false,
    );
    expect(geometry.fromAnchor).toBe(0);
    expect(geometry.toAnchor).toBe(1);
    expect(geometry.waypoints).toEqual([{ x: 1, y: 2 }]);
  });
});

describe('distributeAnchors', () => {
  it('spreads branches evenly along the bar', () => {
    expect(distributeAnchors(3)).toEqual([0.25, 0.5, 0.75]);
    expect(distributeAnchors(1)).toEqual([0.5]);
    expect(distributeAnchors(0)).toEqual([]);
  });
});

describe('anchorPoint', () => {
  it('leaves a horizontal busbar perpendicular to it', () => {
    const b = bus('b1', 10, 10);
    expect(anchorPoint(b, 0.5, { x: 10, y: 20 }).y).toBeGreaterThan(10);
    expect(anchorPoint(b, 0.5, { x: 10, y: 0 }).y).toBeLessThan(10);
  });

  it('leaves a vertical busbar on its side', () => {
    const b = bus('b1', 10, 10, 'vertical');
    expect(anchorPoint(b, 0.5, { x: 20, y: 10 }).x).toBeGreaterThan(10);
    expect(anchorPoint(b, 0.5, { x: 0, y: 10 }).x).toBeLessThan(10);
  });

  it('slides the anchor along the bar', () => {
    const b = bus('b1', 10, 10);
    const start = anchorPoint(b, 0, { x: 10, y: 20 });
    const end = anchorPoint(b, 1, { x: 10, y: 20 });
    expect(start.x).toBeLessThan(end.x);
    expect(start.y).toBe(end.y);
  });
});

describe('paths', () => {
  it('produces axis-aligned segments', () => {
    const points = orthogonalPath({ x: 0, y: 0 }, { x: 10, y: 6 });
    expect(isAxisAligned(points)).toBe(true);
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points[points.length - 1]).toEqual({ x: 10, y: 6 });
  });

  it('routes through interior waypoints without diagonal segments', () => {
    const points = orthogonalPath({ x: 0, y: 0 }, { x: 10, y: 10 }, [{ x: 5, y: 5 }]);
    expect(points).toContainEqual({ x: 5, y: 5 });
    expect(isAxisAligned(points)).toBe(true);
  });

  it('keeps a straight route through its waypoints', () => {
    const points = straightPath({ x: 0, y: 0 }, { x: 10, y: 10 }, [{ x: 5, y: 5 }]);
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 5, y: 5 },
      { x: 10, y: 10 },
    ]);
  });
});

describe('buildBranchRoute', () => {
  const system = { buses: [bus('a', 0, 0), bus('b', 10, 0)] };

  it('returns nothing when a terminal bus is missing', () => {
    expect(buildBranchRoute(system, { fromBus: 'a', toBus: 'ghost' })).toEqual([]);
  });

  it('routes orthogonally by default and straight when asked', () => {
    const ortho = buildBranchRoute(system, { fromBus: 'a', toBus: 'b', routingMode: 'orthogonal' });
    const straight = buildBranchRoute(system, { fromBus: 'a', toBus: 'b', routingMode: 'straight' });
    expect(isAxisAligned(ortho)).toBe(true);
    expect(straight.length).toBe(2);
  });

  it('preserves interior waypoints, recomputing only the terminal segments', () => {
    const branch = {
      fromBus: 'a',
      toBus: 'b',
      routingMode: 'orthogonal' as const,
      waypoints: [{ x: 5, y: 4 }],
    };
    const before = buildBranchRoute(system, branch);
    expect(before).toContainEqual({ x: 5, y: 4 });

    const moved = { buses: [bus('a', 0, 6), bus('b', 10, 0)] };
    const after = buildBranchRoute(moved, branch);
    expect(after).toContainEqual({ x: 5, y: 4 });
    expect(isAxisAligned(after)).toBe(true);
  });
});

describe('assignBusbarAnchors', () => {
  it('keeps explicit anchors and spreads the rest', () => {
    const anchors = assignBusbarAnchors(
      [{ fromBus: 'a', toBus: 'b' }, { fromBus: 'a', toBus: 'c', fromAnchor: 0.9 }, { fromBus: 'a', toBus: 'd' }],
      'from',
    );
    expect(anchors[1]).toBe(0.9);
    expect(anchors[0]).toBeCloseTo(0.25);
    expect(anchors[2]).toBeCloseTo(0.75);
  });
});

describe('project migration', () => {
  const base = {
    name: 'legacy',
    baseMVA: 100,
    baseFreq: 50,
    buses: [
      { id: 'a', name: 'A', type: 'slack', x: 0, y: 0 },
      { id: 'b', name: 'B', type: 'pq', x: 5, y: 0 },
    ],
    lines: [{ id: 'l1', fromBus: 'a', toBus: 'b' }],
    transformers: [{ id: 't1', fromBus: 'a', toBus: 'b' }],
    generators: [],
    loads: [],
  };

  it('loads a pre-routing file as straight lines', () => {
    const system = normalizeSystem(base);
    expect(system.lines[0].routingMode).toBe('straight');
    expect(system.transformers[0].routingMode).toBe('straight');
    expect(system.lines[0].waypoints).toEqual([]);
  });

  it('keeps orthogonal routing and waypoints when present', () => {
    const system = normalizeSystem({
      ...base,
      lines: [
        {
          id: 'l1',
          fromBus: 'a',
          toBus: 'b',
          routingMode: 'orthogonal',
          waypoints: [{ x: 2, y: 3 }],
          fromAnchor: 0.25,
        },
      ],
    });
    expect(system.lines[0].routingMode).toBe('orthogonal');
    expect(system.lines[0].waypoints).toEqual([{ x: 2, y: 3 }]);
    expect(system.lines[0].fromAnchor).toBe(0.25);
  });
});

describe('vertex editing helpers', () => {
  it('finds the nearest segment and projects onto it', () => {
    const hit = nearestSegment([{ x: 0, y: 0 }, { x: 10, y: 0 }], { x: 4, y: 3 });
    expect(hit?.index).toBe(0);
    expect(hit?.distance).toBeCloseTo(3);
    expect(hit?.project).toEqual({ x: 4, y: 0 });
    expect(nearestSegment([{ x: 0, y: 0 }], { x: 1, y: 1 })).toBeNull();
  });

  it('inserts a bend in path order', () => {
    const existing = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }];
    expect(insertWaypoint(existing, { x: 15, y: 0 })).toEqual([
      { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 15, y: 0 }, { x: 20, y: 0 },
    ]);
    expect(insertWaypoint([], { x: 3, y: 4 })).toEqual([{ x: 3, y: 4 }]);
  });

  it('removes a bend by index and ignores out-of-range', () => {
    const bends = [{ x: 1, y: 1 }, { x: 2, y: 2 }];
    expect(removeWaypoint(bends, 0)).toEqual([{ x: 2, y: 2 }]);
    expect(removeWaypoint(bends, 9)).toBe(bends);
  });

  it('reset returns the default routing', () => {
    expect(RESET_ROUTING).toEqual({
      routingMode: 'orthogonal',
      waypoints: [],
      fromAnchor: 0.5,
      toAnchor: 0.5,
    });
  });
});

describe('route handles', () => {
  it('gives one vertex handle per waypoint', () => {
    const handles = vertexHandles([{ x: 1, y: 2 }, { x: 3, y: 4 }]);
    expect(handles.map(h => h.index)).toEqual([0, 1]);
    expect(handles[1]).toMatchObject({ kind: 'vertex', point: { x: 3, y: 4 } });
  });

  it('puts a midpoint handle on every segment', () => {
    const handles = midpointHandles([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]);
    expect(handles).toHaveLength(2);
    expect(handles[0].point).toEqual({ x: 5, y: 0 });
    expect(handles[1].point).toEqual({ x: 10, y: 5 });
  });

  it('hit-tests within the tolerance and prefers a vertex', () => {
    const handles = [
      ...vertexHandles([{ x: 10, y: 0 }]),
      ...midpointHandles([{ x: 0, y: 0 }, { x: 10, y: 0 }]),
    ];
    expect(hitTestHandles(handles, { x: 10.4, y: 0.2 }, 1)?.kind).toBe('vertex');
    expect(hitTestHandles(handles, { x: 4.9, y: 0.1 }, 1)?.kind).toBe('midpoint');
    expect(hitTestHandles(handles, { x: 50, y: 50 }, 1)).toBeNull();
  });
});

describe('index-aware insertion', () => {
  it('inserts at an explicit index and reports it', () => {
    const result = insertWaypointAt([{ x: 0, y: 0 }, { x: 10, y: 0 }], { x: 5, y: 0 }, 1);
    expect(result.index).toBe(1);
    expect(result.waypoints[1]).toEqual({ x: 5, y: 0 });
    expect(result.waypoints).toHaveLength(3);
  });

  it('clamps an out-of-range index', () => {
    const result = insertWaypointAt([{ x: 0, y: 0 }], { x: 9, y: 9 }, 99);
    expect(result.index).toBe(1);
  });

  it('maps a routed segment back to a waypoint index', () => {
    const waypoints = [{ x: 5, y: 5 }];
    // The router adds its own corner at (5,0) before the user bend.
    const route = [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }, { x: 10, y: 5 }];
    expect(insertionIndexForRoute(route, waypoints, 1)).toBe(0);
    expect(insertionIndexForRoute(route, waypoints, 2)).toBe(1);
    expect(insertionIndexForRoute(route, waypoints, 0)).toBe(0);
  });
});

describe('mid-line splitting', () => {
  const system = {
    buses: [bus('a', 0, 0), bus('b', 10, 0)],
    lines: [{
      id: 'L1', name: 'L1', fromBus: 'a', toBus: 'b',
      resistance: 0.02, reactance: 0.04, susceptance: 0.1, rating: 100, active: true,
      routingMode: 'straight' as const,
    }],
    transformers: [],
  };

  it('finds the branch under the cursor', () => {
    expect(findBranchAt(system as never, { x: 5, y: 0.1 })?.branch.id).toBe('L1');
    expect(findBranchAt(system as never, { x: 5, y: 5 })).toBeNull();
  });

  it('reports the position along the route', () => {
    const route = [{ x: 0, y: 0 }, { x: 10, y: 0 }];
    expect(routeRatio(route, 0, { x: 5, y: 0 })).toBeCloseTo(0.5);
  });

  it('splits a line into two halves through a new bus', () => {
    const result = splitBranchAt(system as never, 'line', 'L1', { x: 5, y: 0 });
    expect(result).not.toBeNull();
    const next = result!.system;
    expect(next.buses).toHaveLength(3);
    expect(next.lines).toHaveLength(2);
    const [first, second] = next.lines;
    expect(first.toBus).toBe(result!.busId);
    expect(second.fromBus).toBe(result!.busId);
    expect(first.resistance + second.resistance).toBeCloseTo(0.02);
    expect(first.reactance + second.reactance).toBeCloseTo(0.04);
    expect(next.buses.find(b => b.id === result!.busId)?.x).toBeCloseTo(5);
  });

  it('returns null for an unknown branch', () => {
    expect(splitBranchAt(system as never, 'line', 'nope', { x: 5, y: 0 })).toBeNull();
  });
});
