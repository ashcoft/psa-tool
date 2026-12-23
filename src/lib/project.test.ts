import { describe, it, expect } from 'vitest';
import {
  applyMoves,
  deserializeProject,
  emptySystem,
  findFreePosition,
  nextId,
  normalizeSystem,
  safeFileName,
  serializeProject,
  systemStats,
  validateSystem,
} from './project';
import type { PowerSystem } from '@/types';
import { buildDemoSystem } from './samples';

describe('project model', () => {
  it('creates an empty project with the expected defaults', () => {
    const system = emptySystem('Test');
    expect(system.name).toBe('Test');
    expect(system.baseMVA).toBe(100);
    expect(system.buses).toHaveLength(0);
    expect(system.areas).toHaveLength(1);
  });

  it('round-trips through serialization', () => {
    const system = buildDemoSystem();
    const text = serializeProject(system, 'Demo');
    const restored = deserializeProject(text);
    expect(restored.name).toBe('Demo');
    expect(restored.system.buses).toHaveLength(4);
    expect(restored.system.lines).toHaveLength(3);
    expect(restored.system.generators[0].pg).toBe(80);
  });

  it('accepts a raw system object without the project wrapper', () => {
    const system = buildDemoSystem();
    const restored = deserializeProject(JSON.stringify(system));
    expect(restored.system.buses).toHaveLength(4);
  });

  it('rejects malformed files', () => {
    expect(() => deserializeProject('{ not json')).toThrow(/valid JSON/);
    expect(() => deserializeProject('{"buses": 4}')).toThrow(/bus list/);
  });

  it('normalizes missing optional fields and drops dangling branches', () => {
    const system = normalizeSystem({
      name: 'Loose',
      buses: [{ id: 'a', name: 'A', type: 'slack' }, { id: 'b', name: 'B' }],
      lines: [
        { id: 'l1', fromBus: 'a', toBus: 'b' },
        { id: 'bad', fromBus: 'a', toBus: 'missing' },
      ],
      baseMVA: 50,
    });
    expect(system.lines).toHaveLength(1);
    expect(system.lines[0].resistance).toBeGreaterThan(0);
    expect(system.baseMVA).toBe(50);
    expect(system.buses[1].type).toBe('pq');
  });

  it('reports missing slack bus and dangling branches', () => {
    const system = buildDemoSystem();
    system.buses = system.buses.map(bus => ({ ...bus, type: 'pq' as const }));
    const issues = validateSystem(system);
    expect(issues.some(issue => issue.severity === 'error' && /slack/i.test(issue.message))).toBe(true);

    system.lines[0].toBus = 'missing';
    const issues2 = validateSystem(system);
    expect(issues2.some(issue => issue.message.includes('does not exist'))).toBe(true);
  });

  it('normalizes and round-trips specialty components', () => {
    const system = normalizeSystem({
      buses: [{ id: 'b1', name: 'Bus 1', type: 'slack' }],
      components: [
        {
          id: 'cmp_1',
          type: 'dc-bus',
          category: 'DC',
          name: 'DC Bus A',
          x: 2,
          y: 3,
          properties: { voltageV: 480, ratingKW: 100 },
          active: true,
        },
        {
          id: 'cmp_2',
          type: 'overcurrent-relay',
          category: 'Instrument',
          name: 'Relay 1',
          bus: 'missing',
          x: 1,
          y: 1,
          properties: {},
          active: true,
        },
      ],
    });

    expect(system.components).toHaveLength(2);
    expect(system.components?.[0].category).toBe('DC');
    expect(system.components?.[0].properties.voltageV).toBe(480);
    expect(system.components?.[1].bus).toBeUndefined();

    const restored = deserializeProject(serializeProject(system, 'Components'));
    expect(restored.system.components).toHaveLength(2);
    expect(restored.system.components?.[0].name).toBe('DC Bus A');

    const stats = systemStats(system);
    expect(stats.components).toBe(2);
    expect(stats.dcComponents).toBe(1);
    expect(stats.instruments).toBe(1);
  });

  it('computes system statistics', () => {
    const stats = systemStats(buildDemoSystem());
    expect(stats.buses).toBe(4);
    expect(stats.lines).toBe(3);
    expect(stats.generators).toBe(2);
    expect(stats.loads).toBe(2);
    expect(stats.totalLoadMW).toBeCloseTo(120, 6);
    expect(stats.totalGenerationMW).toBeCloseTo(140, 6);
  });

  it('generates unique ids', () => {
    expect(nextId([{ id: 'bus_1' }, { id: 'bus_2' }], 'bus_')).toBe('bus_3');
    expect(nextId([{ id: 'bus_3' }], 'bus_')).toBe('bus_2');
  });

  it('finds a free position to the right of the diagram', () => {
    const system = buildDemoSystem();
    const position = findFreePosition(system);
    expect(position.x).toBeGreaterThan(Math.max(...system.buses.map(bus => bus.x)));
  });

  it('builds safe file names', () => {
    expect(safeFileName('My Project / 2026', 'json')).toBe('My_Project_2026.json');
    expect(safeFileName('   ', 'csv')).toBe('project.csv');
  });
});

describe('applyMoves', () => {
  const system = (): PowerSystem => ({
    ...emptySystem(),
    buses: [
      { id: 'b1', name: 'B1', type: 'slack' as const, voltage: 1, angle: 0, vmin: 0.9, vmax: 1.1, area: 1, region: 1, x: 0, y: 0, active: true },
      { id: 'b2', name: 'B2', type: 'pq' as const, voltage: 1, angle: 0, vmin: 0.9, vmax: 1.1, area: 1, region: 1, x: 4, y: 0, active: true },
    ],
    components: [
      { id: 'c1', type: 'current-transformer', category: 'Instrument' as const, name: 'CT', bus: 'b1', x: 0.7, y: 0.7, properties: {}, active: true },
      { id: 'c2', type: 'fuse', category: 'AC' as const, name: 'Fuse', bus: 'b2', x: 4.7, y: 0.7, properties: {}, active: true },
      { id: 'c3', type: 'node', category: 'AC' as const, name: 'Free', x: 9, y: 9, properties: {}, active: true },
    ],
  });

  it('carries a bus device along with the bus', () => {
    const next = applyMoves(system(), [{ kind: 'bus', id: 'b1', x: 1, y: 2 }]);
    const moved = next.components!.find(item => item.id === 'c1')!;
    expect({ x: moved.x, y: moved.y }).toEqual({ x: 1.7, y: 2.7 });
    // A device on another bus, and a free one, stay put.
    expect(next.components!.find(item => item.id === 'c2')!.x).toBe(4.7);
    expect(next.components!.find(item => item.id === 'c3')!.x).toBe(9);
  });

  it('keeps an explicitly moved device at its own target', () => {
    const next = applyMoves(system(), [
      { kind: 'bus', id: 'b1', x: 1, y: 1 },
      { kind: 'component', id: 'c1', x: 5, y: 5 },
    ]);
    expect(next.components!.find(item => item.id === 'c1')).toMatchObject({ x: 5, y: 5 });
  });

  it('leaves a component wired between two buses alone', () => {
    const base = system();
    base.components = [
      ...base.components!,
      { id: 'c4', type: 'fuse', category: 'AC' as const, name: 'Inline', bus: 'b1', fromBus: 'b1', toBus: 'b2', x: 2, y: 0, properties: {}, active: true },
    ];
    const next = applyMoves(base, [{ kind: 'bus', id: 'b1', x: 1, y: 1 }]);
    expect(next.components!.find(item => item.id === 'c4')).toMatchObject({ x: 2, y: 0 });
  });

  it('moves the bus itself', () => {
    const next = applyMoves(system(), [{ kind: 'bus', id: 'b2', x: -1, y: 3 }]);
    expect(next.buses.find(bus => bus.id === 'b2')).toMatchObject({ x: -1, y: 3 });
    const moved = next.components!.find(item => item.id === 'c2')!;
    expect(moved.x).toBeCloseTo(-0.3);
    expect(moved.y).toBeCloseTo(3.7);
  });
});
