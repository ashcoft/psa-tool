import { describe, it, expect } from 'vitest';
import type { ConnectTarget } from './connect';
import { BUS_CLICK_RADIUS, CONNECT_SNAP_RADIUS, decideConnectClick, nearestBusInRadius, pickConnectTarget } from './connect';

describe('nearest bus in radius', () => {
  const buses = [
    { id: 'far', x: 0, y: 0 },
    { id: 'near', x: 0.3, y: 0 },
  ];

  it('picks the closest bus, not the first in the list', () => {
    expect(nearestBusInRadius(buses, { x: 35, y: 0 }, 40, 100)).toEqual({ type: 'bus', id: 'near' });
  });

  it('treats the boundary as inclusive, like the preview', () => {
    expect(nearestBusInRadius([{ id: 'b', x: 0, y: 0 }], { x: 22, y: 0 }, 22, 1)).toEqual({ type: 'bus', id: 'b' });
  });

  it('skips the source bus, like the preview', () => {
    expect(nearestBusInRadius(buses, { x: 5, y: 0 }, 40, 100, 'far')).toEqual({ type: 'bus', id: 'near' });
    expect(nearestBusInRadius([{ id: 'only', x: 0, y: 0 }], { x: 0, y: 0 }, 22, 1, 'only')).toBeNull();
  });

  it('returns null when every bus is outside the radius', () => {
    expect(nearestBusInRadius([{ id: 'b', x: 0, y: 0 }], { x: 23, y: 0 }, 22, 1)).toBeNull();
    expect(nearestBusInRadius([], { x: 0, y: 0 }, 22, 1)).toBeNull();
  });
});

describe('connect target picking', () => {
  const empty: ConnectTarget = { type: null, id: null };
  const bus = (id: string): ConnectTarget => ({ type: 'bus', id });

  it('keeps the bus found inside the accepted radius', () => {
    expect(pickConnectTarget(bus('1'), bus('1'), empty)).toEqual(bus('1'));
    expect(pickConnectTarget(bus('1'), { type: 'line', id: 'l1' }, empty)).toEqual(bus('1'));
  });

  it('drops a bus that only the wider selection radius found', () => {
    // Outside the ring a bus is not a connection target, so the click must not start
    // or finish a branch on it.
    expect(pickConnectTarget(empty, bus('1'), empty)).toEqual(empty);
  });

  it('passes non-bus hits through so the click can cancel or reject', () => {
    expect(pickConnectTarget(empty, { type: 'line', id: 'l1' }, empty)).toEqual({ type: 'line', id: 'l1' });
    expect(pickConnectTarget(empty, empty, empty)).toEqual(empty);
  });
});

describe('connect radii', () => {
  it('accepts a bus only inside the radius the rubber band rings', () => {
    // The ring is what tells the user the bus will take the click; selecting a bus
    // further out turns a click on a nearby device into a branch.
    expect(CONNECT_SNAP_RADIUS).toBeLessThanOrEqual(BUS_CLICK_RADIUS);
  });
});

describe('connect click routing', () => {
  const bus = (id: string) => ({ type: 'bus', id });

  it('ignores clicks when no connect tool is armed', () => {
    expect(decideConnectClick('select', null, bus('1'))).toEqual({ action: 'ignore' });
    expect(decideConnectClick('pan', '1', bus('2'))).toEqual({ action: 'ignore' });
  });

  it('starts a connection on the first bus', () => {
    expect(decideConnectClick('line', null, bus('1'))).toEqual({ action: 'start', from: '1' });
    expect(decideConnectClick('transformer', null, bus('1'))).toEqual({ action: 'start', from: '1' });
  });

  it('finishes the connection on a second bus', () => {
    expect(decideConnectClick('line', '1', bus('2'))).toEqual({ action: 'finish', from: '1', to: '2' });
  });

  it('cancels when the same bus is clicked twice', () => {
    const decision = decideConnectClick('transformer', '1', bus('1'));
    expect(decision.action).toBe('cancel');
    expect(decision.action === 'cancel' && decision.message).toMatch(/two different buses/);
  });

  it('cancels a pending connection when the click misses a bus', () => {
    for (const hit of [{ type: 'line', id: 'l1' }, { type: 'component', id: 'c1' }, { type: null, id: null }]) {
      const decision = decideConnectClick('line', '1', hit);
      expect(decision.action).toBe('cancel');
      expect(decision.action === 'cancel' && decision.message).toMatch(/pick a bus to finish/);
    }
  });

  it('rejects a first click that does not land on a bus', () => {
    const decision = decideConnectClick('line', null, { type: 'line', id: 'l1' });
    expect(decision.action).toBe('reject');
    expect(decision.action === 'reject' && decision.message).toMatch(/a line connects two buses/);

    const empty = decideConnectClick('transformer', null, { type: null, id: null });
    expect(empty.action === 'reject' && empty.message).toMatch(/a transformer connects two buses/);
  });
});
