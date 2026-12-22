import { describe, it, expect } from 'vitest';
import { buildDemoSystem } from './samples';
import { emptySystem } from './project';
import { componentCategoryShort, findNearestBusIdWithin, inlineDropAnchor, resolveAttachmentBus } from './component-utils';

describe('component placement helpers', () => {
  const system = buildDemoSystem();

  it('attaches to a bus inside the radius', () => {
    expect(findNearestBusIdWithin(system, { x: 2.1, y: -0.9 }, 0.5)).toBe('2');
  });

  it('leaves the component free when every bus is too far away', () => {
    expect(findNearestBusIdWithin(system, { x: 1, y: 5 }, 0.5)).toBeUndefined();
  });

  it('handles an empty system', () => {
    expect(findNearestBusIdWithin(emptySystem(), { x: 0, y: 0 }, 2)).toBeUndefined();
  });

  it('draws a device dropped on a branch at the junction, not at the cursor', () => {
    const demo = buildDemoSystem();
    const bus = demo.buses[0];
    // The junction sits on the wire; the cursor is only snapped to the grid.
    expect(inlineDropAnchor(demo, bus.id, { x: bus.x + 0.4, y: bus.y + 0.4 })).toEqual({ x: bus.x, y: bus.y });
  });

  it('falls back to the drop point when there is no junction bus', () => {
    const demo = buildDemoSystem();
    expect(inlineDropAnchor(demo, undefined, { x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
    expect(inlineDropAnchor(demo, 'missing', { x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
  });

  it('anchors an inline device to the junction created by a branch split', () => {
    // A breaker dropped on a line must land on the bus the split created, not float.
    expect(
      resolveAttachmentBus({ attach: 'branch', system, position: { x: 1, y: 5 }, junctionBusId: 'bus_9', radius: 1.5 })
    ).toBe('bus_9');
  });

  it('anchors branch and bus devices to the nearest bus at the drop point', () => {
    expect(
      resolveAttachmentBus({ attach: 'branch', system, position: { x: 2.1, y: -0.9 }, radius: 0.5 })
    ).toBe('2');
    expect(
      resolveAttachmentBus({ attach: 'bus', system, position: { x: 2.1, y: -0.9 }, radius: 0.5 })
    ).toBe('2');
  });

  it('falls back to the selected bus when the device is added without a drop point', () => {
    expect(
      resolveAttachmentBus({ attach: 'branch', system, selectedBusId: '1', radius: 1.5 })
    ).toBe('1');
  });

  it('leaves devices that do not attach to a bus free', () => {
    expect(
      resolveAttachmentBus({ attach: 'none', system, position: { x: 2.1, y: -0.9 }, selectedBusId: '1', radius: 1.5 })
    ).toBeUndefined();
    expect(
      resolveAttachmentBus({ attach: undefined, system, selectedBusId: '1', radius: 1.5 })
    ).toBeUndefined();
  });

  it('uses the same category labels as the canvas', () => {
    expect(componentCategoryShort('Instrument')).toBe('I');
    expect(componentCategoryShort('Control')).toBe('CS');
    expect(componentCategoryShort('DC')).toBe('DC');
    expect(componentCategoryShort('AC')).toBe('AC');
    expect(componentCategoryShort('Other')).toBe('Ot');
  });
});
