/**
 * What a click on the canvas should do while the line or transformer tool is armed.
 *
 * The connect gesture has to own the click: the canvas used to fall through to the
 * element drag, so clicking a line, a device or empty space mid-connection started
 * dragging that element and left the half-made connection armed for the next click.
 */
/** Pixel radius a click may land from a bus centre and still select it. */
export const BUS_CLICK_RADIUS = 34;

/**
 * Pixel radius inside which the rubber band rings a bus as the connection target.
 * The connect gesture uses the same value: a bus that is not ringed must not accept
 * the click, otherwise a device drawn next to the bus silently turns into a branch.
 */
export const CONNECT_SNAP_RADIUS = 22;

export type ConnectTool = 'select' | 'pan' | 'line' | 'transformer';

export interface ConnectTarget {
  type: string | null;
  id: string | null;
}

/**
 * Nearest bus inside `radius`, matching what the rubber band rings: it also picks the
 * closest bus, and the boundary is inclusive.
 */
export function nearestBusInRadius(
  buses: { id: string; x: number; y: number }[],
  point: { x: number; y: number },
  radius: number,
  gridUnit = 1,
  excludeId?: string
): { type: 'bus'; id: string } | null {
  let best: { type: 'bus'; id: string } | null = null;
  let bestDistance = radius;
  for (const bus of buses) {
    if (bus.id === excludeId) continue;
    const distance = Math.hypot(bus.x * gridUnit - point.x, bus.y * gridUnit - point.y);
    if (distance <= bestDistance) {
      bestDistance = distance;
      best = { type: 'bus', id: bus.id };
    }
  }
  return best;
}

/**
 * Picks the target for a connect click.
 *
 * `busInRadius` is the bus found inside the radius the gesture accepts (the ring once a
 * source is armed, the visible bus bar before that). `general` is the full hit test,
 * which finds a bus out to the wider selection radius — that wider hit is not a
 * connection target, so it is dropped rather than silently starting a branch.
 */
export function pickConnectTarget<T extends ConnectTarget>(busInRadius: T, general: T, empty: T): T {
  if (busInRadius.type === 'bus') return busInRadius;
  if (general.type === 'bus') return empty;
  return general;
}

export type ConnectClickDecision =
  | { action: 'start'; from: string }
  | { action: 'finish'; from: string; to: string }
  | { action: 'cancel'; message: string }
  | { action: 'reject'; message: string }
  | { action: 'ignore' };

const label = (tool: ConnectTool) => (tool === 'transformer' ? 'transformer' : 'line');

/** Decides what a canvas click means for the pending bus-to-bus connection. */
export function decideConnectClick(
  tool: ConnectTool,
  connectFrom: string | null,
  hit: ConnectTarget
): ConnectClickDecision {
  if (tool !== 'line' && tool !== 'transformer') return { action: 'ignore' };
  const name = label(tool);

  if (hit.type === 'bus' && hit.id) {
    if (!connectFrom) return { action: 'start', from: hit.id };
    if (connectFrom === hit.id) {
      return { action: 'cancel', message: `A ${name} needs two different buses.` };
    }
    return { action: 'finish', from: connectFrom, to: hit.id };
  }

  if (connectFrom) {
    return {
      action: 'cancel',
      message: `Connection cancelled: pick a bus to finish the ${name}.`,
    };
  }

  // The hit type is not repeated back: hit testing follows the straight bus-to-bus
  // segment while the route may be orthogonal, so naming it can be wrong.
  return {
    action: 'reject',
    message: `Pick a bus to start a ${name}; a ${name} connects two buses.`,
  };
}
