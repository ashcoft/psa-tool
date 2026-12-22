import { describe, it, expect } from 'vitest';
import { buildDemoSystem } from './samples';
import { validateSystem } from './project';
import { findBranchAt, splitBranchAt } from './routing';
import { buildGenericComponent, getComponentDefinition } from './component-catalog';

/**
 * Dropping a breaker (or any branch-attached device) onto a line splits the line and
 * anchors the device to the junction it creates. If the device keeps the raw drop
 * position instead, it is drawn beside the wire with a stub — the "floating" symptom.
 */
describe('inline device drop', () => {
  it('anchors the device on the junction and leaves the system valid', () => {
    const system = buildDemoSystem();
    const line = system.lines[0];
    const from = system.buses.find(bus => bus.id === line.fromBus)!;
    const to = system.buses.find(bus => bus.id === line.toBus)!;
    const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };

    const under = findBranchAt(system, middle, 0.4);
    expect(under).not.toBeNull();
    const split = splitBranchAt(system, under!.kind, under!.branch.id, middle)!;
    const junction = split.system.buses.find(bus => bus.id === split.busId)!;

    const definition = getComponentDefinition('hv-circuit-breaker')!;
    const component = buildGenericComponent(definition, { x: junction.x, y: junction.y }, junction.id);

    expect(component.bus).toBe(junction.id);
    expect({ x: component.x, y: component.y }).toEqual({ x: junction.x, y: junction.y });
    expect(validateSystem({ ...split.system, components: [{ ...component, id: 'cmp_1' }] })).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ severity: 'error' })])
    );
  });

  it('keeps the split halves on the device bus', () => {
    const system = buildDemoSystem();
    const line = system.lines[0];
    const from = system.buses.find(bus => bus.id === line.fromBus)!;
    const to = system.buses.find(bus => bus.id === line.toBus)!;
    const split = splitBranchAt(system, 'line', line.id, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 })!;
    const halves = split.system.lines.filter(item => item.fromBus === split.busId || item.toBus === split.busId);
    expect(halves).toHaveLength(2);
    expect(split.system.lines.some(item => item.id === line.id)).toBe(false);
  });
});
