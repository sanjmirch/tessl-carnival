import { describe, expect, it } from 'vitest';
import {
  CASTS,
  CATCH_RADIUS,
  DUCK_POINTS,
  HOOK_TIME,
  LAP_TIME,
  STREAM,
  cast,
  createState,
  duckAt,
  duckPosition,
  step,
  type Duck,
} from './game';

/** A state with one duck, so a cast can only catch that one. */
function oneDuck(points = 30): { state: ReturnType<typeof createState>; duck: Duck } {
  const state = createState();
  const duck: Duck = { pos: 0.25, points, hooked: false };
  state.ducks = [duck];
  return { state, duck };
}

/** Where the duck will be once the hook reaches the water. */
function whereItWillBe(duck: Duck) {
  return duckPosition({ ...duck, pos: duck.pos + HOOK_TIME / LAP_TIME });
}

describe('hook a duck', () => {
  it('starts with every cast left and no score', () => {
    const state = createState();
    expect(state.casts).toBe(CASTS);
    expect(state.score).toBe(0);
    expect(state.hook).toBeNull();
    expect(state.phase).toBe('playing');
    expect(state.ducks.map((d) => d.points)).toEqual([...DUCK_POINTS]);
  });

  it('floats the ducks round the stream in a loop', () => {
    const { state, duck } = oneDuck();
    step(state, LAP_TIME / 2);
    expect(duck.pos).toBeCloseTo(0.75);
    step(state, LAP_TIME / 2);
    expect(duck.pos).toBeCloseTo(0.25);
  });

  it('places the ducks on the stream', () => {
    expect(duckPosition({ pos: 0, points: 10, hooked: false })).toEqual({
      x: STREAM.x + STREAM.rx,
      y: STREAM.y,
    });
  });

  it('uses one cast each time the hook drops', () => {
    const state = createState();
    expect(cast(state, 400, 400)).toBe(true);
    expect(state.casts).toBe(CASTS - 1);
    expect(state.hook?.motion).toBe('dropping');
  });

  it('cannot cast again while the hook is out', () => {
    const state = createState();
    cast(state, 400, 400);
    expect(cast(state, 400, 400)).toBe(false);
    expect(state.casts).toBe(CASTS - 1);
  });

  it('cannot cast with no casts left', () => {
    const state = createState();
    state.casts = 0;
    expect(cast(state, 400, 400)).toBe(false);
    expect(state.hook).toBeNull();
  });

  it('scores the number on the duck it hooks', () => {
    const { state, duck } = oneDuck(40);
    const at = whereItWillBe(duck);
    cast(state, at.x, at.y);
    step(state, HOOK_TIME);
    expect(state.score).toBe(40);
    expect(duck.hooked).toBe(true);
    expect(state.hook?.motion).toBe('rising');
  });

  it('scores nothing when the hook misses', () => {
    const { state, duck } = oneDuck();
    const at = whereItWillBe(duck);
    cast(state, at.x, at.y - CATCH_RADIUS * 2);
    step(state, HOOK_TIME);
    expect(state.score).toBe(0);
    expect(state.hook?.duck).toBeNull();
  });

  it('puts the duck back in the stream once the hook is up', () => {
    const { state, duck } = oneDuck();
    const at = whereItWillBe(duck);
    cast(state, at.x, at.y);
    step(state, HOOK_TIME);
    step(state, HOOK_TIME);
    expect(state.hook).toBeNull();
    expect(duck.hooked).toBe(false);
  });

  it('only hooks a duck within reach, and the nearest one', () => {
    const state = createState();
    const near: Duck = { pos: 0, points: 10, hooked: false };
    const far: Duck = { pos: 0.01, points: 50, hooked: false };
    state.ducks = [far, near];
    const at = duckPosition(near);
    expect(duckAt(state, at.x, at.y)).toBe(near);
    expect(duckAt(state, at.x, at.y - CATCH_RADIUS - 1)).toBeUndefined();
  });

  it('ends the round when the last cast is back up', () => {
    const state = createState();
    state.casts = 1;
    cast(state, 400, 30);
    step(state, HOOK_TIME);
    expect(state.phase).toBe('playing');
    step(state, HOOK_TIME);
    expect(state.phase).toBe('over');
  });

  it('cannot cast once the round is over', () => {
    const state = createState();
    state.phase = 'over';
    expect(cast(state, 400, 400)).toBe(false);
  });
});
