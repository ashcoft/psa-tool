/**
 * What a click on the canvas should do while the line or transformer tool is armed.
 *
 * The connect gesture has to own the click: the canvas used to fall through to the
 * element drag, so clicking a line, a device or empty space mid-connection started
 * dragging that element and left the half-made connection armed for the next click.
 */
export type ConnectTool = 'select' | 'pan' | 'line' | 'transformer';

export interface ConnectTarget {
  type: string | null;
  id: string | null;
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
