import { describe, expect, it } from 'vitest';
import {
  BARROW_MAX_X,
  BARROW_MIN_X,
  CARS,
  CATCH_HALF,
  CATCH_POINTS,
  CATCH_Y,
  FIRST_DELAY,
  GROUND_Y,
  LIVES,
  RESTART_DELAY,
  SPEED,
  WHEEL,
  begin,
  canRestart,
  carAngle,
  carTilt,
  createState,
  difficulty,
  fallTime,
  fromTop,
  pointsFor,
  scheduleFall,
  seatAt,
  setDirection,
  setTarget,
  step,
  type BigWheelState,
  type Rider,
} from './game';

/** Steps the round in small frames, like the animation loop does. */
function run(state: BigWheelState, seconds: number, random = () => 0.5) {
  for (let t = 0; t < seconds; t += 1 / 60) step(state, 1 / 60, random);
}

function playing(): BigWheelState {
  const state = createState();
  begin(state);
  return state;
}

/** A rider just above the tray, falling at `x`. */
function riderAt(x: number): Rider {
  return { x, y: CATCH_Y - 2, vy: 200, fromY: 100, look: 0, landsAt: 0 };
}

describe("Sygi's big wheel rescue", () => {
  it('starts on the instructions with three lives and no score', () => {
    const state = createState();
    expect(state.phase).toBe('intro');
    expect(state.lives).toBe(LIVES);
    expect(LIVES).toBe(3);
    expect(state.score).toBe(0);
    expect(state.cars).toHaveLength(CARS);
  });

  it('turns the wheel on the intro but drops nobody until the round begins', () => {
    const state = createState();
    run(state, FIRST_DELAY + 3);
    expect(state.angle).not.toBe(0);
    expect(state.cars.every((car) => car.warn === 0)).toBe(true);
    expect(state.falling).toHaveLength(0);
  });

  it('wobbles a carriage near the top, then tips its rider out from that carriage', () => {
    const state = playing();
    run(state, FIRST_DELAY + 0.02);
    const index = state.cars.findIndex((car) => car.warn > 0);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(carTilt(state.cars[index], state.time)).not.toBe(0);

    const car = state.cars[index];
    const warnLeft = car.warn;
    run(state, warnLeft - 1 / 60);
    expect(state.falling).toHaveLength(0);
    step(state, 1 / 60);
    step(state, 1 / 60);
    expect(state.falling).toHaveLength(1);
    const rider = state.falling[0];
    const seat = seatAt(carAngle(state, index));
    expect(Math.abs(rider.x - seat.x)).toBeLessThan(3);
    expect(Math.abs(fromTop(carAngle(state, index)))).toBeLessThanOrEqual(difficulty(0).arc + 0.05);
    expect(state.cars[index].empty).toBeGreaterThan(0);
  });

  it('keeps calm carriages upright', () => {
    const state = createState();
    for (const car of state.cars) expect(carTilt(car, 1.23)).toBe(0);
  });

  it('measures angles from the top of the wheel', () => {
    expect(fromTop(-Math.PI / 2)).toBeCloseTo(0);
    expect(fromTop((3 * Math.PI) / 2)).toBeCloseTo(0);
    expect(fromTop(0)).toBeCloseTo(Math.PI / 2);
    expect(seatAt(-Math.PI / 2).x).toBeCloseTo(WHEEL.x);
  });

  it('catches a rider who falls into the tray, and scores the catch', () => {
    const state = playing();
    state.falling = [riderAt(state.x + CATCH_HALF - 1)];
    step(state, 1 / 60);
    expect(state.falling).toHaveLength(0);
    expect(state.caught).toBe(1);
    expect(state.score).toBe(CATCH_POINTS);
    expect(state.lives).toBe(LIVES);
    expect(state.effects.some((e) => e.kind === 'pop' && e.text === `+${CATCH_POINTS}`)).toBe(true);
  });

  it('costs a life when a rider lands beside the barrow', () => {
    const state = playing();
    state.falling = [riderAt(state.x + CATCH_HALF + 20)];
    run(state, 0.5);
    expect(state.caught).toBe(0);
    expect(state.score).toBe(0);
    expect(state.lives).toBe(LIVES - 1);
    expect(state.effects.some((e) => e.kind === 'oops')).toBe(true);
  });

  it('adds a bonus for catches in a row, and a miss resets it', () => {
    expect([1, 2, 3, 4, 5, 6].map(pointsFor)).toEqual([10, 15, 20, 25, 30, 30]);
    const state = playing();
    state.untilNext = 100;
    state.falling = [riderAt(state.x)];
    step(state, 1 / 60);
    state.falling = [riderAt(state.x)];
    step(state, 1 / 60);
    expect(state.score).toBe(25);
    state.falling = [riderAt(state.x + 200)];
    run(state, 0.5);
    expect(state.streak).toBe(0);
  });

  it('ends the round after three misses and lets the player go again', () => {
    const state = playing();
    state.untilNext = 100;
    for (let i = 0; i < LIVES; i++) {
      state.falling = [riderAt(state.x + 200)];
      run(state, 0.5);
    }
    expect(state.phase).toBe('over');
    expect(state.lives).toBe(0);
    expect(canRestart(state)).toBe(false);
    run(state, RESTART_DELAY);
    expect(canRestart(state)).toBe(true);
  });

  it('moves Sygi with the keys, easing up to top speed, and stops at the edges', () => {
    const state = playing();
    state.untilNext = 100;
    setDirection(state, 1);
    step(state, 1 / 60);
    expect(state.vx).toBeGreaterThan(0);
    expect(state.vx).toBeLessThan(SPEED);
    run(state, 0.3);
    expect(state.vx).toBeCloseTo(SPEED);
    expect(state.facing).toBe(1);
    run(state, 3);
    expect(state.x).toBe(BARROW_MAX_X);
    setDirection(state, -1);
    run(state, 3);
    expect(state.x).toBe(BARROW_MIN_X);
    expect(state.facing).toBe(-1);
  });

  it('follows the pointer, and a key press takes over from it', () => {
    const state = playing();
    state.untilNext = 100;
    setTarget(state, 250);
    run(state, 1.5);
    expect(state.x).toBeCloseTo(250, 0);
    setDirection(state, 1);
    expect(state.target).toBeNull();
  });

  it('gets harder as the catches go up, but is gentle to begin with', () => {
    const easy = difficulty(0);
    const hard = difficulty(25);
    expect(hard.wheelSpeed).toBeGreaterThan(easy.wheelSpeed);
    expect(hard.warnTime).toBeLessThan(easy.warnTime);
    expect(hard.interval).toBeLessThan(easy.interval);
    expect(easy.maxFalling).toBe(1);
    expect(hard.maxFalling).toBeGreaterThan(1);
    expect(difficulty(100)).toEqual(hard);
  });

  it('only plans falls that Sygi can reach from every other planned fall', () => {
    for (let seed = 0; seed < 40; seed++) {
      const state = playing();
      state.caught = 20;
      state.time = 0;
      state.angle = seed * 0.37;
      const random = () => ((seed * 7919) % 101) / 101;
      const planned: { x: number; at: number }[] = [];
      for (let i = 0; i < 3; i++) {
        const index = scheduleFall(state, random);
        if (index < 0) continue;
        const car = state.cars[index];
        for (const other of planned) {
          const gap = Math.abs(car.landX - other.x) - CATCH_HALF * 0.8;
          expect(gap).toBeLessThanOrEqual(SPEED * Math.abs(car.landsAt - other.at));
        }
        planned.push({ x: car.landX, at: car.landsAt });
      }
    }
  });

  it('gives a falling rider time to reach the tray', () => {
    const top = seatAt(-Math.PI / 2);
    expect(fallTime(top.y)).toBeGreaterThan(1.5);
    expect(GROUND_Y).toBeGreaterThan(CATCH_Y);
  });

  it('lets a player who chases every rider keep catching as it speeds up', () => {
    const state = playing();
    for (let t = 0; t < 90; t += 1 / 60) {
      const next = [
        ...state.falling.map((rider) => ({ x: rider.x, at: rider.landsAt })),
        ...state.cars
          .filter((car) => car.warn > 0)
          .map((car) => ({ x: car.landX, at: car.landsAt })),
      ].sort((a, b) => a.at - b.at)[0];
      setTarget(state, next ? next.x : null);
      step(state, 1 / 60);
    }
    expect(state.phase).toBe('playing');
    expect(state.caught).toBeGreaterThan(30);
    expect(state.lives).toBe(LIVES);
  });

  it('keeps a whole round going until the lives run out, with a pointer that never moves', () => {
    const state = playing();
    run(state, 120, Math.random);
    expect(state.phase).toBe('over');
    expect(state.lives).toBe(0);
  });
});
