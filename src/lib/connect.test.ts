import { describe, it, expect } from 'vitest';
import { BUS_CLICK_RADIUS, CONNECT_SNAP_RADIUS, decideConnectClick } from './connect';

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
