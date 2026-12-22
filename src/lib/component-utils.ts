import { ComponentCategory, GenericComponent, PowerSystem } from '@/types';
import { getComponentDefinition } from './component-catalog';

const GRID_UNIT = 100;

export interface Anchor {
  x: number;
  y: number;
}

export function componentAnchor(system: PowerSystem, component: GenericComponent): Anchor {
  const from = system.buses.find(bus => bus.id === component.fromBus);
  const to = system.buses.find(bus => bus.id === component.toBus);
  if (from && to) {
    return {
      x: ((from.x + to.x) / 2) * GRID_UNIT,
      y: ((from.y + to.y) / 2) * GRID_UNIT,
    };
  }
  return { x: component.x * GRID_UNIT, y: component.y * GRID_UNIT };
}

export function findNearestBusId(system: PowerSystem, position: { x: number; y: number }): string | undefined {
  if (system.buses.length === 0) return undefined;
  return system.buses.reduce(
    (best, bus) => {
      const distance = Math.hypot(bus.x - position.x, bus.y - position.y);
      return distance < best.distance ? { id: bus.id, distance } : best;
    },
    { id: system.buses[0].id, distance: Number.POSITIVE_INFINITY }
  ).id;
}

/** Returns the closest bus only when it is within `maxDistance` grid units. */
/**
 * Resolves the bus a palette element should be anchored to.
 *
 * A junction passed in wins: it is the bus created when a branch was split under the
 * drop point, and it is where an inline device (breaker, switch, fuse, CT) belongs.
 * Bus- and branch-attached elements otherwise snap to the nearest bus, or to the
 * selected one when there is no drop position. Everything else stays free.
 */
export function resolveAttachmentBus(options: {
  attach: 'bus' | 'branch' | 'none' | undefined;
  system: PowerSystem;
  position?: { x: number; y: number };
  selectedBusId?: string;
  junctionBusId?: string;
  radius: number;
}): string | undefined {
  const { attach, system, position, selectedBusId, junctionBusId, radius } = options;
  if (junctionBusId) return junctionBusId;
  if (attach !== 'bus' && attach !== 'branch') return undefined;
  if (position) return findNearestBusIdWithin(system, position, radius);
  return selectedBusId;
}

/**
 * Where a device dropped on a branch is drawn.
 *
 * splitBranchAt() puts the junction on the wire (the projection of the drop point) while the
 * cursor is only snapped to the grid, so anchoring the device to the cursor leaves it drawn
 * beside the line with a stub. Follow the junction instead.
 */
export function inlineDropAnchor(
  system: PowerSystem,
  busId: string | undefined,
  fallback: { x: number; y: number }
): { x: number; y: number } {
  if (!busId) return fallback;
  const bus = system.buses.find(item => item.id === busId);
  return bus ? { x: bus.x, y: bus.y } : fallback;
}

export function findNearestBusIdWithin(
  system: PowerSystem,
  position: { x: number; y: number },
  maxDistance: number
): string | undefined {
  let bestId: string | undefined;
  let bestDistance = maxDistance;
  system.buses.forEach(bus => {
    const distance = Math.hypot(bus.x - position.x, bus.y - position.y);
    if (distance <= bestDistance) {
      bestId = bus.id;
      bestDistance = distance;
    }
  });
  return bestId;
}

export function componentCategoryLabel(component: GenericComponent): string {
  return getComponentDefinition(component.type)?.label ?? component.name;
}

export function componentCategoryShort(category: ComponentCategory): string {
  if (category === 'Instrument') return 'I';
  if (category === 'Control') return 'CS';
  if (category === 'DC') return 'DC';
  return category.slice(0, 2);
}
