import { bestScore, canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';
import sygiUrl from './sygi.png';

const { width: WIDTH, height: HEIGHT } = theme.canvas;
const TAU = Math.PI * 2;

/** The big wheel: its hub, the radius of its rim, and how far back the rear rim sits. */
export const WHEEL = { x: 400, y: 190, r: 140, depth: 16 } as const;
export const CARS = 8;
/** How far below its rim point a carriage's seat hangs. */
export const HANG = 24;
/** Where Sygi's feet and the barrow's wheel touch the boardwalk. */
export const GROUND_Y = 462;
/** The height of the wheelbarrow's tray: a rider crossing it over the tray is caught. */
export const CATCH_Y = 404;
/** Half the tray's width. The catch zone is the tray, and is drawn on the ground too. */
export const CATCH_HALF = 46;
/** How far the barrow can go, leaving room for Sygi behind it. */
export const BARROW_MIN_X = 130;
export const BARROW_MAX_X = WIDTH - 130;
/** Sygi's top speed and how quickly it gets there, in pixels per second (squared). */
export const SPEED = 440;
export const ACCEL = 3400;
export const GRAVITY = 260;
/** A tipped rider pops up a little before they fall, in pixels per second. */
export const HOP = -70;
export const LIVES = 3;
export const CATCH_POINTS = 10;
/** Each catch in a row adds this much, up to MAX_STREAK_STEPS times. */
export const STREAK_BONUS = 5;
export const MAX_STREAK_STEPS = 4;
/** Seconds before the first carriage wobbles. */
export const FIRST_DELAY = 1.4;
/** Seconds the game over screen shows before a click or Enter starts again. */
export const RESTART_DELAY = 0.6;
/** Only plan a fall that Sygi could reach at this share of its top speed. */
const REACH = 0.7;
/** How long a tipped carriage takes to swing back, and how long it stays empty. */
const TIP_TIME = 1;
const EMPTY_TIME = 3.2;

export interface Car {
  /** Seconds of wobbling left before the rider tumbles out, or 0 when calm. */
  warn: number;
  /** How long this wobble lasts in all, to draw it growing. */
  warnFor: number;
  /** Seconds since the carriage tipped its rider out, or -1 when it hasn't. */
  tip: number;
  /** Seconds until a new rider climbs in, or 0 when someone is aboard. */
  empty: number;
  /** Which rider look is aboard. */
  look: number;
  /** Where the planned fall will cross the tray, and when. */
  landX: number;
  landsAt: number;
}

export interface Rider {
  x: number;
  y: number;
  vy: number;
  /** Where the fall started, to grow the shadow as it nears the ground. */
  fromY: number;
  look: number;
  /** When the rider will cross the tray. */
  landsAt: number;
}

export interface Effect {
  /**
   * 'pop' is a score popup, 'spark' a scrap of confetti, 'ride' a caught rider
   * sitting in the barrow, and 'oops' a missed rider bouncing on the boards.
   */
  kind: 'pop' | 'spark' | 'ride' | 'oops';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  text: string;
  look: number;
}

export interface BigWheelState {
  phase: 'intro' | 'playing' | 'over';
  time: number;
  /** The wheel's turn, in radians. */
  angle: number;
  score: number;
  lives: number;
  caught: number;
  streak: number;
  /** The middle of the wheelbarrow's tray, and how fast it's moving. */
  x: number;
  vx: number;
  /** -1 for left, 1 for right: the way Sygi last pushed. */
  facing: -1 | 1;
  /** How far the barrow has rolled, to turn its wheel and bob Sygi. */
  roll: number;
  /** Keyboard direction, -1, 0 or 1. */
  input: number;
  /** Where the pointer wants the barrow, or null. */
  target: number | null;
  cars: Car[];
  falling: Rider[];
  effects: Effect[];
  /** Seconds until the next carriage may start wobbling. */
  untilNext: number;
  /** Seconds left of the crowd cheering and of Sygi's happy hop. */
  cheer: number;
  /** Seconds left of the crowd's "whoops". */
  gasp: number;
  /** When the round ended. */
  overAt: number;
}

export function createState(): BigWheelState {
  return {
    phase: 'intro',
    time: 0,
    angle: 0,
    score: 0,
    lives: LIVES,
    caught: 0,
    streak: 0,
    x: WIDTH / 2,
    vx: 0,
    facing: 1,
    roll: 0,
    input: 0,
    target: null,
    cars: Array.from({ length: CARS }, (_, i) => ({
      warn: 0,
      warnFor: 0,
      tip: -1,
      empty: 0,
      look: i,
      landX: 0,
      landsAt: 0,
    })),
    falling: [],
    effects: [],
    untilNext: FIRST_DELAY,
    cheer: 0,
    gasp: 0,
    overAt: 0,
  };
}

/** Leaves the instructions and starts the round. */
export function begin(state: BigWheelState): void {
  if (state.phase === 'intro') state.phase = 'playing';
}

/** Whether the game over screen has shown long enough to start again. */
export function canRestart(state: BigWheelState): boolean {
  return state.phase === 'over' && state.time - state.overAt >= RESTART_DELAY;
}

/** How hard the round is after `caught` catches. It ramps up for the first 25. */
export function difficulty(caught: number) {
  const level = Math.min(caught, 25);
  return {
    /** Radians per second. */
    wheelSpeed: 0.3 + level * 0.018,
    /** Seconds a carriage wobbles before it tips. */
    warnTime: Math.max(0.75, 1.5 - level * 0.03),
    /** Seconds between one carriage starting to wobble and the next. */
    interval: Math.max(0.6, 2.4 - level * 0.075),
    /** How many riders can be wobbling or falling at once. */
    maxFalling: caught < 5 ? 1 : caught < 14 ? 2 : 3,
    /** How far either side of the top, in radians, a carriage can tip. */
    arc: caught < 3 ? 0.4 : 0.95,
  };
}

/** Points for a catch that makes a streak of `streak` in a row. */
export function pointsFor(streak: number): number {
  return CATCH_POINTS + STREAK_BONUS * Math.min(Math.max(streak - 1, 0), MAX_STREAK_STEPS);
}

/** The angle of a carriage on the wheel; -PI/2 is the top. */
export function carAngle(state: BigWheelState, index: number): number {
  return state.angle + (index / CARS) * TAU;
}

/** The rim point a carriage hangs from at a given wheel angle. */
export function rimPoint(angle: number) {
  return { x: WHEEL.x + Math.cos(angle) * WHEEL.r, y: WHEEL.y + Math.sin(angle) * WHEEL.r };
}

/** Where a carriage's rider sits at a given wheel angle. */
export function seatAt(angle: number) {
  const rim = rimPoint(angle);
  return { x: rim.x, y: rim.y + HANG };
}

/** How far an angle is from the top of the wheel, in radians, between -PI and PI. */
export function fromTop(angle: number): number {
  const a = (((angle + Math.PI / 2) % TAU) + TAU) % TAU;
  return a > Math.PI ? a - TAU : a;
}

/** Seconds a rider tipped out at height `y` takes to reach the tray. */
export function fallTime(y: number): number {
  const drop = CATCH_Y - y;
  return (-HOP + Math.sqrt(HOP * HOP + 2 * GRAVITY * drop)) / GRAVITY;
}

/** The carriage's swing in radians: a growing wobble as it warns, then a tip that eases back. */
export function carTilt(car: Car, time: number): number {
  if (car.warn > 0) {
    const grow = 1 - car.warn / car.warnFor;
    return Math.sin(time * (14 + grow * 10)) * (0.1 + grow * 0.3);
  }
  if (car.tip >= 0 && car.tip < TIP_TIME) {
    const back = 1 - car.tip / TIP_TIME;
    return 1.1 * back * back * Math.cos(car.tip * 9);
  }
  return 0;
}

/** Holds the barrow to the keyboard: -1 for left, 1 for right, 0 to let go. */
export function setDirection(state: BigWheelState, direction: number): void {
  state.input = Math.sign(direction);
  if (direction !== 0) state.target = null;
}

/** Sends the barrow towards a canvas x, or stops following with null. */
export function setTarget(state: BigWheelState, x: number | null): void {
  state.target = x;
}

function moveBarrow(state: BigWheelState, dt: number) {
  let want = 0;
  if (state.input !== 0) want = state.input * SPEED;
  else if (state.target !== null) {
    want = Math.max(-SPEED, Math.min(SPEED, (state.target - state.x) * 9));
  }
  const change = ACCEL * dt;
  state.vx += Math.max(-change, Math.min(change, want - state.vx));
  const x = state.x + state.vx * dt;
  state.x = Math.max(BARROW_MIN_X, Math.min(BARROW_MAX_X, x));
  if (state.x !== x) state.vx = 0;
  state.roll += state.vx * dt;
  if (state.vx > 30) state.facing = 1;
  else if (state.vx < -30) state.facing = -1;
}

/** Every fall still to come: wobbling carriages and riders in the air. */
function plannedLandings(state: BigWheelState) {
  return [
    ...state.cars.filter((car) => car.warn > 0).map((car) => ({ x: car.landX, at: car.landsAt })),
    ...state.falling.map((rider) => ({ x: rider.x, at: rider.landsAt })),
  ];
}

/** Whether Sygi can get from one landing to another in time. */
function reachable(from: { x: number; at: number }, to: { x: number; at: number }) {
  return Math.abs(to.x - from.x) <= CATCH_HALF * 0.8 + SPEED * REACH * Math.abs(to.at - from.at);
}

/**
 * Starts a carriage wobbling: one that will be near the top when it tips,
 * calm, with a rider aboard, and whose rider Sygi can reach after every other
 * fall already planned. Returns the carriage's index, or -1 when none fits.
 */
export function scheduleFall(state: BigWheelState, random: () => number = Math.random): number {
  const d = difficulty(state.caught);
  const planned = plannedLandings(state);
  const here = { x: state.x, at: state.time };
  const fits: { index: number; x: number; at: number }[] = [];
  state.cars.forEach((car, index) => {
    if (car.warn > 0 || car.empty > 0) return;
    const angle = carAngle(state, index) + d.wheelSpeed * d.warnTime;
    if (Math.abs(fromTop(angle)) > d.arc) return;
    const seat = seatAt(angle);
    const landing = { x: seat.x, at: state.time + d.warnTime + fallTime(seat.y) };
    if (!reachable(here, landing)) return;
    if (!planned.every((other) => reachable(other, landing))) return;
    fits.push({ index, ...landing });
  });
  if (fits.length === 0) return -1;
  const pick = fits[Math.min(fits.length - 1, Math.floor(random() * fits.length))];
  const car = state.cars[pick.index];
  car.warn = d.warnTime;
  car.warnFor = d.warnTime;
  car.landX = pick.x;
  car.landsAt = pick.at;
  return pick.index;
}

function tipOut(state: BigWheelState, index: number) {
  const car = state.cars[index];
  const seat = seatAt(carAngle(state, index));
  state.falling.push({
    x: seat.x,
    y: seat.y,
    vy: HOP,
    fromY: seat.y,
    look: car.look,
    landsAt: state.time + fallTime(seat.y),
  });
  car.warn = 0;
  car.tip = 0;
  car.empty = EMPTY_TIME;
}

function addEffect(state: BigWheelState, effect: Partial<Effect> & Pick<Effect, 'kind' | 'life'>) {
  state.effects.push({ x: 0, y: 0, vx: 0, vy: 0, age: 0, text: '', look: 0, ...effect });
}

const CHEERS = ['Nice catch!', 'Safe!', 'Hooray!', 'Got you!', 'Wheee!'];

function catchRider(state: BigWheelState, rider: Rider, random: () => number) {
  state.caught += 1;
  state.streak += 1;
  const points = pointsFor(state.streak);
  state.score += points;
  state.cheer = 1.1;
  addEffect(state, { kind: 'ride', life: 1.4, look: rider.look });
  addEffect(state, {
    kind: 'pop',
    life: 1.1,
    x: state.x,
    y: CATCH_Y - 40,
    text: `+${points}`,
    look: state.caught,
  });
  for (let i = 0; i < 18; i++) {
    const angle = -Math.PI / 2 + (random() - 0.5) * 2.4;
    const speed = 160 + random() * 220;
    addEffect(state, {
      kind: 'spark',
      life: 0.9 + random() * 0.5,
      x: state.x,
      y: CATCH_Y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      look: i,
    });
  }
}

function missRider(state: BigWheelState, rider: Rider) {
  state.lives -= 1;
  state.streak = 0;
  state.gasp = 1.2;
  addEffect(state, { kind: 'oops', life: 1.8, x: rider.x, y: GROUND_Y, look: rider.look });
}

/** The words that pop up for the catch with this number. */
export function cheerFor(catchNumber: number): string {
  return CHEERS[catchNumber % CHEERS.length];
}

/** Moves the round on by `dt` seconds. */
export function step(state: BigWheelState, dt: number, random: () => number = Math.random): void {
  state.time += dt;
  const d = difficulty(state.caught);
  state.angle = (state.angle + d.wheelSpeed * dt) % TAU;
  state.cheer = Math.max(0, state.cheer - dt);
  state.gasp = Math.max(0, state.gasp - dt);

  for (const effect of state.effects) {
    effect.age += dt;
    if (effect.kind === 'spark') {
      effect.vy += 420 * dt;
      effect.x += effect.vx * dt;
      effect.y += effect.vy * dt;
    } else if (effect.kind === 'pop') {
      effect.y -= 40 * dt;
    }
  }
  state.effects = state.effects.filter((effect) => effect.age < effect.life);

  for (const car of state.cars) {
    if (car.tip >= 0) car.tip = car.tip + dt >= TIP_TIME ? -1 : car.tip + dt;
    if (car.empty > 0) {
      car.empty = Math.max(0, car.empty - dt);
      if (car.empty === 0) car.look += CARS;
    }
  }

  if (state.phase !== 'playing') return;
  moveBarrow(state, dt);

  state.cars.forEach((car, index) => {
    if (car.warn <= 0) return;
    car.warn -= dt;
    if (car.warn <= 0) tipOut(state, index);
  });

  const still: Rider[] = [];
  for (const rider of state.falling) {
    const wasAbove = rider.y < CATCH_Y;
    rider.vy += GRAVITY * dt;
    rider.y += rider.vy * dt;
    if (wasAbove && rider.y >= CATCH_Y && Math.abs(rider.x - state.x) <= CATCH_HALF) {
      catchRider(state, rider, random);
    } else if (rider.y >= GROUND_Y - 16) {
      missRider(state, rider);
    } else {
      still.push(rider);
    }
  }
  state.falling = still;

  if (state.lives <= 0) {
    state.phase = 'over';
    state.overAt = state.time;
    state.falling = [];
    for (const car of state.cars) car.warn = 0;
    return;
  }

  state.untilNext -= dt;
  if (state.untilNext <= 0 && plannedLandings(state).length < d.maxFalling) {
    if (scheduleFall(state, random) >= 0) state.untilNext = d.interval;
  }
}

/** Sygi's verdict on a finished round. */
export function verdict(caught: number): string {
  if (caught >= 25) return 'A legend of the big wheel! The whole carnival is cheering.';
  if (caught >= 10) return 'Brilliant rescuing! The riders want to go round again.';
  if (caught >= 1) return 'Good work! A few bumps, but everyone is all smiles.';
  return 'The riders landed on their bottoms, and they giggled all the way.';
}

// ── Drawing ───────────────────────────────────────────────────────────────

type Ctx = CanvasRenderingContext2D;
const { colors } = theme;
/** Shirt and carriage colours, picked by look. */
const BRIGHTS = [colors.stripeA, colors.water, colors.accent, colors.danger, colors.stripeB];
const SHIRTS = [colors.water, colors.accent, colors.stripeA, colors.muted, colors.danger];
const HORIZON_Y = 352;
const BOARDS_Y = 420;

function withAlpha(ctx: Ctx, alpha: number, draw: () => void) {
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * Math.max(0, Math.min(1, alpha));
  draw();
  ctx.globalAlpha = before;
}

function circle(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(rx, 0.1), Math.max(ry, 0.1), 0, 0, TAU);
  ctx.fill();
}

function line(ctx: Ctx, points: [number, number][], color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
}

function poly(ctx: Ctx, points: [number, number][], color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** Text with a dark outline, so it reads over the busy scene. */
function label(ctx: Ctx, text: string, x: number, y: number, color: string) {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colors.background;
  ctx.lineWidth = 5;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawSky(ctx: Ctx, t: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
  sky.addColorStop(0, colors.background);
  sky.addColorStop(1, colors.surface);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HORIZON_Y + 10);

  // A warm glow where the sun has just set behind the tents.
  const glow = ctx.createRadialGradient(WIDTH / 2, HORIZON_Y, 20, WIDTH / 2, HORIZON_Y, 420);
  glow.addColorStop(0, colors.accent);
  glow.addColorStop(1, colors.surface);
  withAlpha(ctx, 0.28, () => {
    ctx.fillStyle = glow;
    ctx.fillRect(0, 80, WIDTH, HORIZON_Y - 70);
  });

  for (let i = 0; i < 46; i++) {
    const x = (i * 173) % WIDTH;
    const y = 12 + ((i * 89) % 220);
    const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.3 + i * 1.7));
    withAlpha(ctx, twinkle * (1 - y / 260), () =>
      circle(ctx, x, y, i % 5 === 0 ? 1.8 : 1, colors.text),
    );
  }

  for (let i = 0; i < 4; i++) {
    const x = ((i * 260 + t * (10 + i * 4)) % (WIDTH + 240)) - 120;
    const y = 70 + i * 38;
    withAlpha(ctx, 0.16, () => {
      ellipse(ctx, x, y, 60, 16, colors.muted);
      ellipse(ctx, x - 30, y - 8, 30, 14, colors.muted);
      ellipse(ctx, x + 22, y - 12, 34, 18, colors.muted);
    });
  }
}

function tent(ctx: Ctx, x: number, w: number, h: number, t: number, scheme: number) {
  const top = HORIZON_Y - h;
  const eave = HORIZON_Y - h * 0.45;
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const a = x - w / 2 + (i / stripes) * w;
    const b = x - w / 2 + ((i + 1) / stripes) * w;
    const color = (i + scheme) % 2 === 0 ? colors.stripeA : colors.stripeB;
    poly(
      ctx,
      [
        [x, top],
        [b, eave],
        [a, eave],
      ],
      color,
    );
    ctx.fillStyle = color;
    ctx.fillRect(a, eave, b - a + 0.5, HORIZON_Y - eave);
  }
  // Shade the right side so the tent looks round.
  withAlpha(ctx, 0.3, () =>
    poly(
      ctx,
      [
        [x, top],
        [x + w / 2, eave],
        [x + w / 2, HORIZON_Y],
        [x + w * 0.15, HORIZON_Y],
      ],
      colors.background,
    ),
  );
  roundRect(ctx, x - w * 0.12, HORIZON_Y - h * 0.28, w * 0.24, h * 0.28, 4, colors.background);
  // A pennant on the pole, fluttering.
  line(
    ctx,
    [
      [x, top],
      [x, top - 16],
    ],
    colors.wood,
    2,
  );
  const flap = Math.sin(t * 6 + x) * 3;
  poly(
    ctx,
    [
      [x, top - 16],
      [x + 16, top - 12 + flap],
      [x, top - 8],
    ],
    BRIGHTS[(scheme + 1) % BRIGHTS.length],
  );
}

function drawMidway(ctx: Ctx, t: number) {
  tent(ctx, 70, 120, 110, t, 0);
  tent(ctx, 190, 90, 84, t, 1);
  tent(ctx, 620, 100, 92, t, 1);
  tent(ctx, 735, 130, 120, t, 0);
  // Distance haze over the far tents.
  withAlpha(ctx, 0.28, () => {
    ctx.fillStyle = colors.surface;
    ctx.fillRect(0, 200, WIDTH, HORIZON_Y - 200);
  });

  // The midway path between the tents and the boardwalk.
  ctx.fillStyle = colors.surface;
  ctx.fillRect(0, HORIZON_Y, WIDTH, BOARDS_Y - HORIZON_Y);
  withAlpha(ctx, 0.18, () => {
    ctx.fillStyle = colors.accent;
    ctx.fillRect(0, HORIZON_Y, WIDTH, 6);
  });

  // Strings of bunting across the top, swaying.
  for (const [y, sag, offset] of [
    [18, 26, 0],
    [30, 34, 1],
  ]) {
    const flags = 18;
    const points: [number, number][] = [];
    for (let i = 0; i <= flags; i++) {
      const u = i / flags;
      points.push([u * WIDTH, y + Math.sin(u * Math.PI) * sag]);
    }
    line(ctx, points, colors.muted, 1.5);
    for (let i = 0; i < flags; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      const sway = Math.sin(t * 3 + i + offset) * 3;
      const color = BRIGHTS[(i + offset) % 4];
      poly(
        ctx,
        [
          [ax + 4, ay],
          [bx - 4, by],
          [(ax + bx) / 2 + sway, (ay + by) / 2 + 18],
        ],
        color,
      );
      withAlpha(ctx, 0.25, () =>
        poly(
          ctx,
          [
            [(ax + bx) / 2, (ay + by) / 2],
            [bx - 4, by],
            [(ax + bx) / 2 + sway, (ay + by) / 2 + 18],
          ],
          colors.background,
        ),
      );
    }
  }
}

function drawCrowd(ctx: Ctx, state: BigWheelState) {
  const t = state.time;
  const spots = [40, 92, 150, 205, 595, 650, 706, 760];
  spots.forEach((x, i) => {
    const cheer = state.cheer > 0 ? Math.abs(Math.sin((t + i * 0.13) * 12)) * 10 * state.cheer : 0;
    const bob = Math.sin(t * 2 + i) * 1.5;
    const y = BOARDS_Y - 6 - cheer + bob;
    const shirt = SHIRTS[i % SHIRTS.length];
    ellipse(ctx, x, BOARDS_Y - 2, 12, 4, colors.background);
    const armsUp = state.cheer > 0;
    const gasp = state.gasp > 0;
    const arm = armsUp ? -22 : gasp ? -14 : -4;
    line(
      ctx,
      [
        [x - 8, y - 22],
        [x - 14, y - 22 + arm],
      ],
      shirt,
      4,
    );
    line(
      ctx,
      [
        [x + 8, y - 22],
        [x + 14, y - 22 + arm],
      ],
      shirt,
      4,
    );
    roundRect(ctx, x - 9, y - 28, 18, 26, 6, shirt);
    withAlpha(ctx, 0.25, () => roundRect(ctx, x + 1, y - 28, 8, 26, 4, colors.background));
    circle(ctx, x, y - 36, 9, colors.stripeB);
    circle(ctx, x - 3, y - 37, 1.4, colors.background);
    circle(ctx, x + 3, y - 37, 1.4, colors.background);
    if (gasp) circle(ctx, x, y - 32, 2.4, colors.background);
    else {
      ctx.strokeStyle = colors.background;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y - 34, 3, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  });
}

function drawWheelFrame(ctx: Ctx, state: BigWheelState) {
  const { x, y, r, depth } = WHEEL;
  const back = { x: x + depth, y: y - depth * 0.6 };

  // The platform the wheel stands on, with a lit top and a shaded front.
  poly(
    ctx,
    [
      [x - 170, BOARDS_Y - 2],
      [x + 170, BOARDS_Y - 2],
      [x + 186, BOARDS_Y - 14],
      [x - 154, BOARDS_Y - 14],
    ],
    colors.wood,
  );
  withAlpha(ctx, 0.3, () =>
    poly(
      ctx,
      [
        [x - 154, BOARDS_Y - 14],
        [x + 186, BOARDS_Y - 14],
        [x + 180, BOARDS_Y - 10],
        [x - 160, BOARDS_Y - 10],
      ],
      colors.text,
    ),
  );

  // Rear legs, rear rim and rear spokes, dimmed by distance.
  withAlpha(ctx, 0.55, () => {
    line(
      ctx,
      [
        [back.x - 110, BOARDS_Y - 12],
        [back.x, back.y],
        [back.x + 110, BOARDS_Y - 12],
      ],
      colors.wood,
      9,
    );
    for (let i = 0; i < CARS * 2; i++) {
      const a = state.angle + (i / (CARS * 2)) * TAU;
      line(
        ctx,
        [
          [back.x, back.y],
          [back.x + Math.cos(a) * r, back.y + Math.sin(a) * r],
        ],
        colors.muted,
        2,
      );
    }
    ctx.strokeStyle = colors.water;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(back.x, back.y, r, 0, TAU);
    ctx.stroke();
  });

  // Cross braces between the two rims.
  for (let i = 0; i < CARS; i++) {
    const a = carAngle(state, i);
    const front = rimPoint(a);
    line(
      ctx,
      [
        [front.x, front.y],
        [front.x + depth, front.y - depth * 0.6],
      ],
      colors.muted,
      3,
    );
  }

  // Front spokes and rims.
  for (let i = 0; i < CARS * 2; i++) {
    const a = state.angle + (i / (CARS * 2)) * TAU;
    line(
      ctx,
      [
        [x, y],
        [x + Math.cos(a) * r, y + Math.sin(a) * r],
      ],
      colors.stripeB,
      2.2,
    );
  }
  ctx.strokeStyle = colors.water;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.58, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  // A highlight along the top left of the rim, where the light catches it.
  withAlpha(ctx, 0.55, () => {
    ctx.strokeStyle = colors.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r - 2, Math.PI * 1.05, Math.PI * 1.6);
    ctx.stroke();
  });

  // Light bulbs round the rim, chasing each other.
  for (let i = 0; i < 32; i++) {
    const a = state.angle + (i / 32) * TAU;
    const bx = x + Math.cos(a) * r;
    const by = y + Math.sin(a) * r;
    const on = 0.35 + 0.65 * Math.max(0, Math.sin(state.time * 5 - i * 0.8));
    const color = i % 2 === 0 ? colors.accent : colors.stripeB;
    withAlpha(ctx, on * 0.35, () => circle(ctx, bx, by, 7, color));
    withAlpha(ctx, 0.5 + on * 0.5, () => circle(ctx, bx, by, 2.6, color));
  }

  // Front legs, drawn over the wheel, and the hub with Sygi's teal badge.
  line(
    ctx,
    [
      [x - 120, BOARDS_Y - 8],
      [x, y],
      [x + 120, BOARDS_Y - 8],
    ],
    colors.wood,
    10,
  );
  withAlpha(ctx, 0.3, () =>
    line(
      ctx,
      [
        [x - 118, BOARDS_Y - 8],
        [x - 2, y],
      ],
      colors.text,
      3,
    ),
  );
  line(
    ctx,
    [
      [x - 72, 330],
      [x + 72, 330],
    ],
    colors.wood,
    6,
  );
  circle(ctx, x, y, 20, colors.surface);
  circle(ctx, x, y, 15, colors.water);
  withAlpha(ctx, 0.4, () => circle(ctx, x - 4, y - 5, 6, colors.text));
  ctx.textAlign = 'center';
  ctx.fillStyle = colors.background;
  ctx.font = canvasFont('body', 'bold');
  ctx.fillText('S', x, y + 6);
}

/** A rider's head and shoulders, used in the carriages, the barrow and the air. */
function drawRiderTop(ctx: Ctx, look: number, x: number, y: number, surprised: boolean) {
  const shirt = SHIRTS[look % SHIRTS.length];
  roundRect(ctx, x - 7, y + 4, 14, 10, 4, shirt);
  circle(ctx, x, y, 7, colors.stripeB);
  // A hat or a bow, so the riders look different from each other.
  const hat = BRIGHTS[(look + 2) % BRIGHTS.length];
  if (look % 2 === 0) roundRect(ctx, x - 6, y - 10, 12, 5, 2, hat);
  else circle(ctx, x + 5, y - 6, 3, hat);
  circle(ctx, x - 2.5, y - 1, surprised ? 1.6 : 1.1, colors.background);
  circle(ctx, x + 2.5, y - 1, surprised ? 1.6 : 1.1, colors.background);
  if (surprised) circle(ctx, x, y + 3, 1.8, colors.background);
  else {
    ctx.strokeStyle = colors.background;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y + 1.5, 2.4, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
}

function drawCars(ctx: Ctx, state: BigWheelState) {
  const t = state.time;
  state.cars.forEach((car, index) => {
    const rim = rimPoint(carAngle(state, index));
    const tilt = carTilt(car, t);
    const color = BRIGHTS[index % 4];

    ctx.save();
    ctx.translate(rim.x, rim.y);
    ctx.rotate(tilt);
    line(
      ctx,
      [
        [0, 0],
        [0, 8],
      ],
      colors.muted,
      2.5,
    );
    circle(ctx, 0, 0, 3.5, colors.wood);
    if (car.empty === 0) drawRiderTop(ctx, car.look, 0, HANG - 6, car.warn > 0);
    // The carriage: a striped canopy, a body with a lit edge, and a shaded base.
    poly(
      ctx,
      [
        [-17, 12],
        [17, 12],
        [11, 6],
        [-11, 6],
      ],
      colors.stripeB,
    );
    poly(
      ctx,
      [
        [-6, 12],
        [6, 12],
        [4, 6],
        [-4, 6],
      ],
      color,
    );
    roundRect(ctx, -16, HANG - 2, 32, 18, 6, color);
    withAlpha(ctx, 0.3, () => roundRect(ctx, -16, HANG + 7, 32, 9, 5, colors.background));
    withAlpha(ctx, 0.45, () => roundRect(ctx, -13, HANG - 1, 26, 3, 2, colors.text));
    ctx.restore();

    if (car.warn > 0) {
      // A warning over the carriage, pulsing faster as the tip comes.
      const grow = 1 - car.warn / car.warnFor;
      const pulse = 1 + Math.sin(t * (10 + grow * 12)) * 0.15;
      ctx.save();
      ctx.translate(rim.x, rim.y - 18);
      ctx.scale(pulse, pulse);
      circle(ctx, 0, 0, 11, colors.danger);
      ctx.textAlign = 'center';
      ctx.fillStyle = colors.text;
      ctx.font = canvasFont('body', 'bold');
      ctx.fillText('!', 0, 6);
      ctx.restore();
    }
  });
}

/** Where the barrow can catch, and where a wobbling carriage's rider will come down. */
function drawGroundMarks(ctx: Ctx, state: BigWheelState) {
  const t = state.time;
  if (state.phase === 'playing') {
    withAlpha(ctx, 0.22 + Math.sin(t * 4) * 0.06, () =>
      ellipse(ctx, state.x, GROUND_Y - 2, CATCH_HALF + 6, 11, colors.water),
    );
  }
  for (const car of state.cars) {
    if (car.warn <= 0) continue;
    const grow = 1 - car.warn / car.warnFor;
    withAlpha(ctx, 0.25 + grow * 0.45, () => {
      ctx.strokeStyle = colors.danger;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(car.landX, GROUND_Y - 2, 20 + grow * 8, 6 + grow * 2, 0, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    });
  }
  for (const rider of state.falling) {
    const near = Math.max(0, Math.min(1, (rider.y - rider.fromY) / (GROUND_Y - rider.fromY)));
    withAlpha(ctx, 0.25 + near * 0.35, () =>
      ellipse(ctx, rider.x, GROUND_Y - 2, 8 + near * 16, 3 + near * 5, colors.background),
    );
  }
}

function drawBoards(ctx: Ctx) {
  ctx.fillStyle = colors.wood;
  ctx.fillRect(0, BOARDS_Y, WIDTH, HEIGHT - BOARDS_Y);
  withAlpha(ctx, 0.35, () => {
    for (let y = BOARDS_Y + 8; y < HEIGHT; y += 16) {
      ctx.fillStyle = colors.background;
      ctx.fillRect(0, y, WIDTH, 2);
    }
    for (let i = 0; i < 24; i++) {
      const y = BOARDS_Y + 8 + (i % 5) * 16;
      ctx.fillRect(((i * 137) % WIDTH) + 10, y - 14, 2, 14);
    }
  });
  withAlpha(ctx, 0.3, () => {
    ctx.fillStyle = colors.text;
    ctx.fillRect(0, BOARDS_Y, WIDTH, 2);
  });
}

function drawFaller(ctx: Ctx, rider: Rider, t: number) {
  const shirt = SHIRTS[rider.look % SHIRTS.length];
  const spin = (rider.y - rider.fromY) * 0.018 * (rider.look % 2 === 0 ? 1 : -1);
  const flail = Math.sin(t * 16 + rider.look) * 0.6;
  ctx.save();
  ctx.translate(rider.x, rider.y);
  ctx.rotate(spin);
  line(
    ctx,
    [
      [-6, 2],
      [-16, -8 + flail * 8],
    ],
    shirt,
    4,
  );
  line(
    ctx,
    [
      [6, 2],
      [16, -8 - flail * 8],
    ],
    shirt,
    4,
  );
  line(
    ctx,
    [
      [-4, 12],
      [-8, 22 - flail * 4],
    ],
    colors.surface,
    4,
  );
  line(
    ctx,
    [
      [4, 12],
      [8, 22 + flail * 4],
    ],
    colors.surface,
    4,
  );
  drawRiderTop(ctx, rider.look, 0, -6, true);
  ctx.restore();
}

function drawBarrow(ctx: Ctx, state: BigWheelState, sygi: HTMLImageElement) {
  const { x, facing } = state;
  const speed = Math.abs(state.vx) / SPEED;
  const rock = Math.sin(state.roll * 0.08) * 0.04 * speed + (state.vx / SPEED) * 0.03;
  const hop = state.cheer > 0 ? Math.sin((1 - state.cheer / 1.1) * Math.PI) * 14 : 0;
  const trayTop = CATCH_Y + 6;

  ellipse(ctx, x - facing * 44, GROUND_Y, 100, 10, colors.background);

  // Sygi, behind the barrow, bobbing as it runs and hopping on a catch.
  const size = 92;
  const sygiX = x - facing * 100;
  const bob = Math.abs(Math.sin(state.roll * 0.06)) * 5 * speed;
  const feet = GROUND_Y - bob - hop;
  ctx.save();
  ctx.translate(sygiX, feet);
  ctx.rotate(facing * 0.14 * speed);
  if (sygi.complete && sygi.naturalWidth > 0) {
    // Keep the avatar's own proportions. Its feet sit 80% of the way down the image.
    const scale = Math.min(size / sygi.naturalWidth, size / sygi.naturalHeight);
    const w = sygi.naturalWidth * scale;
    const h = sygi.naturalHeight * scale;
    ctx.scale(-facing, 1);
    ctx.drawImage(sygi, -w / 2, -h * 0.8, w, h);
  } else {
    circle(ctx, 0, -40, 30, colors.water);
  }
  ctx.restore();

  // The barrow, rocking as it rolls, with arms reaching back to Sygi.
  ctx.save();
  ctx.translate(x, GROUND_Y - 14);
  ctx.rotate(rock);
  ctx.scale(facing, 1);
  const top = trayTop - (GROUND_Y - 14);
  line(
    ctx,
    [
      [-30, top + 26],
      [-48, 12],
    ],
    colors.wood,
    4,
  );
  line(
    ctx,
    [
      [-CATCH_HALF + 4, top + 14],
      [-66, top + 20],
    ],
    colors.wood,
    5,
  );
  poly(
    ctx,
    [
      [-CATCH_HALF, top],
      [CATCH_HALF, top],
      [CATCH_HALF - 12, top + 30],
      [-CATCH_HALF + 16, top + 30],
    ],
    colors.water,
  );
  withAlpha(ctx, 0.3, () =>
    poly(
      ctx,
      [
        [-CATCH_HALF + 6, top + 14],
        [CATCH_HALF - 4, top + 14],
        [CATCH_HALF - 12, top + 30],
        [-CATCH_HALF + 16, top + 30],
      ],
      colors.background,
    ),
  );
  roundRect(ctx, -CATCH_HALF - 2, top - 3, CATCH_HALF * 2 + 4, 6, 3, colors.accent);
  withAlpha(ctx, 0.6, () =>
    roundRect(ctx, -CATCH_HALF + 2, top - 2, CATCH_HALF * 2 - 4, 2, 1, colors.text),
  );
  // The wheel turns with the distance rolled.
  const spin = (state.roll / 13) * facing;
  circle(ctx, 34, 0, 14, colors.background);
  circle(ctx, 34, 0, 10, colors.muted);
  for (let i = 0; i < 4; i++) {
    const a = spin + (i / 4) * Math.PI;
    line(
      ctx,
      [
        [34 - Math.cos(a) * 9, -Math.sin(a) * 9],
        [34 + Math.cos(a) * 9, Math.sin(a) * 9],
      ],
      colors.wood,
      2,
    );
  }
  circle(ctx, 34, 0, 3, colors.accent);
  ctx.restore();

  // Sygi's hands on the handles.
  const grip = x - facing * 66;
  line(
    ctx,
    [
      [sygiX + facing * 24, feet - 40],
      [grip, trayTop + 22 - rock * 20],
    ],
    colors.water,
    6,
  );
  circle(ctx, grip, trayTop + 22 - rock * 20, 5, colors.water);
}

function drawEffects(ctx: Ctx, state: BigWheelState) {
  const t = state.time;
  for (const effect of state.effects) {
    const left = 1 - effect.age / effect.life;
    if (effect.kind === 'spark') {
      ctx.save();
      ctx.translate(effect.x, effect.y);
      ctx.rotate(effect.age * 10 + effect.look);
      withAlpha(ctx, left * 1.5, () =>
        roundRect(ctx, -4, -2, 8, 4, 1, BRIGHTS[effect.look % BRIGHTS.length]),
      );
      ctx.restore();
    } else if (effect.kind === 'pop') {
      ctx.textAlign = 'center';
      ctx.font = canvasFont('title', 'bold');
      const grow = Math.min(1, effect.age * 6);
      ctx.save();
      ctx.translate(effect.x, effect.y);
      ctx.scale(0.6 + grow * 0.4, 0.6 + grow * 0.4);
      withAlpha(ctx, left * 2, () => {
        label(ctx, effect.text, 0, 0, colors.accent);
        ctx.font = canvasFont('body', 'bold');
        label(ctx, cheerFor(effect.look), 0, -34, colors.text);
      });
      ctx.restore();
    } else if (effect.kind === 'ride') {
      // The caught rider bounces into the tray, waves, then hops off to the crowd.
      const bounce = Math.abs(Math.sin(effect.age * 9)) * 12 * Math.max(0, 1 - effect.age * 2);
      const leave = Math.max(0, effect.age - 1) / 0.4;
      const x = state.x + leave * 60 * state.facing;
      const y = CATCH_Y - 4 - bounce - Math.sin(leave * Math.PI) * 30;
      withAlpha(ctx, 1 - leave, () => {
        const wave = Math.sin(t * 14) * 6;
        line(
          ctx,
          [
            [x - 6, y + 6],
            [x - 14, y - 8 + wave],
          ],
          SHIRTS[effect.look % SHIRTS.length],
          4,
        );
        line(
          ctx,
          [
            [x + 6, y + 6],
            [x + 14, y - 8 - wave],
          ],
          SHIRTS[effect.look % SHIRTS.length],
          4,
        );
        drawRiderTop(ctx, effect.look, x, y, false);
      });
    } else {
      // A missed rider lands on their bottom with a bounce and some dizzy stars.
      const bounce = Math.abs(Math.sin(effect.age * 7)) * 22 * Math.max(0, 1 - effect.age);
      const y = GROUND_Y - 14 - bounce;
      withAlpha(ctx, Math.min(1, left * 3), () => {
        ellipse(ctx, effect.x, GROUND_Y - 2, 16, 4, colors.background);
        line(
          ctx,
          [
            [effect.x - 4, y + 6],
            [effect.x - 16, y + 10],
          ],
          colors.surface,
          4,
        );
        line(
          ctx,
          [
            [effect.x + 4, y + 6],
            [effect.x + 16, y + 10],
          ],
          colors.surface,
          4,
        );
        drawRiderTop(ctx, effect.look, effect.x, y - 8, true);
        for (let i = 0; i < 3; i++) {
          const a = t * 5 + (i / 3) * TAU;
          circle(ctx, effect.x + Math.cos(a) * 14, y - 22 + Math.sin(a) * 4, 2.5, colors.accent);
        }
        ctx.textAlign = 'center';
        ctx.font = canvasFont('body', 'bold');
        label(ctx, 'Whoops!', effect.x, y - 36 - effect.age * 10, colors.text);
      });
    }
  }
}

function heart(ctx: Ctx, x: number, y: number, size: number, full: boolean) {
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.9);
  ctx.bezierCurveTo(
    x - size * 1.2,
    y + size * 0.1,
    x - size * 0.6,
    y - size * 0.8,
    x,
    y - size * 0.2,
  );
  ctx.bezierCurveTo(
    x + size * 0.6,
    y - size * 0.8,
    x + size * 1.2,
    y + size * 0.1,
    x,
    y + size * 0.9,
  );
  if (full) {
    ctx.fillStyle = colors.danger;
    ctx.fill();
  } else {
    ctx.strokeStyle = colors.muted;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawHud(ctx: Ctx, state: BigWheelState, best: number | undefined) {
  withAlpha(ctx, 0.85, () => roundRect(ctx, 12, 58, 180, 64, theme.radius, colors.background));
  ctx.textAlign = 'left';
  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.fillText(`Score ${state.score}`, 26, 84);
  for (let i = 0; i < LIVES; i++) heart(ctx, 34 + i * 28, 104, 10, i < state.lives);

  withAlpha(ctx, 0.85, () =>
    roundRect(ctx, WIDTH - 172, 58, 160, 64, theme.radius, colors.background),
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = colors.accent;
  ctx.fillText(`Best ${best ?? 0}`, WIDTH - 26, 84);
  ctx.fillStyle = colors.muted;
  ctx.font = canvasFont('small');
  ctx.fillText(
    state.streak > 1 ? `${state.streak} in a row!` : `Caught ${state.caught}`,
    WIDTH - 26,
    108,
  );
}

function drawCard(
  ctx: Ctx,
  lines: [string, 'title' | 'body' | 'small', string][],
  prompt: string,
  t: number,
) {
  const height = 100 + lines.length * 34;
  const top = (HEIGHT - height) / 2 + 20;
  withAlpha(ctx, 0.92, () =>
    roundRect(ctx, 150, top, 500, height, theme.radius, colors.background),
  );
  ctx.strokeStyle = colors.water;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(150, top, 500, height, theme.radius);
  ctx.stroke();
  ctx.textAlign = 'center';
  lines.forEach(([text, size, color], i) => {
    ctx.font = canvasFont(size, size === 'small' ? 'normal' : 'bold');
    ctx.fillStyle = color;
    ctx.fillText(text, WIDTH / 2, top + 46 + i * 34);
  });
  const pulse = 0.7 + Math.sin(t * 4) * 0.3;
  withAlpha(ctx, pulse, () => {
    roundRect(ctx, WIDTH / 2 - 150, top + height - 58, 300, 40, 20, colors.accent);
    ctx.fillStyle = colors.background;
    ctx.font = canvasFont('body', 'bold');
    ctx.fillText(prompt, WIDTH / 2, top + height - 32);
  });
}

function draw(ctx: Ctx, state: BigWheelState, sygi: HTMLImageElement, best: number | undefined) {
  const t = state.time;
  drawSky(ctx, t);
  drawMidway(ctx, t);
  drawCrowd(ctx, state);
  drawWheelFrame(ctx, state);
  drawCars(ctx, state);
  drawBoards(ctx);
  drawGroundMarks(ctx, state);
  drawBarrow(ctx, state, sygi);
  for (const rider of state.falling) drawFaller(ctx, rider, t);
  drawEffects(ctx, state);
  drawHud(ctx, state, best);

  if (state.phase === 'intro') {
    drawCard(
      ctx,
      [
        ["Sygi's Big Wheel Rescue", 'title', colors.accent],
        ['The carriages are wobbling! When one flashes !,', 'body', colors.text],
        ['its rider tumbles out. Catch them in the barrow.', 'body', colors.text],
        ['Move: ← → or A D. Mouse and touch work too.', 'small', colors.muted],
        [`Each catch scores. Miss ${LIVES} and the ride stops.`, 'small', colors.muted],
      ],
      'Click or press Enter to start',
      t,
    );
  } else if (state.phase === 'over') {
    drawCard(
      ctx,
      [
        ['The wheel stops!', 'title', colors.accent],
        [`Score ${state.score}  ·  Best ${best ?? state.score}`, 'body', colors.text],
        [`You caught ${state.caught} rider${state.caught === 1 ? '' : 's'}.`, 'body', colors.water],
        [verdict(state.caught), 'small', colors.muted],
      ],
      'Play again: click or Enter',
      t,
    );
  }
}

export const sygisBigWheelRescue: CarnivalGame = {
  id: 'sygis-big-wheel-rescue',
  name: "Sygi's Big Wheel Rescue",
  description: 'Riders are tumbling off the big wheel! Push the wheelbarrow and catch them.',
  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    // Fit short windows too: never taller than the space under the header.
    const style = { maxWidth: canvas.style.maxWidth, margin: canvas.style.margin };
    canvas.style.maxWidth = `calc((100vh - 120px) * ${WIDTH / HEIGHT})`;
    canvas.style.margin = '0 auto';

    const sygi = new Image();
    sygi.src = sygiUrl;

    let state = createState();
    let scoreRecorded = false;
    let best = bestScore(sygisBigWheelRescue.id);
    const held = { left: false, right: false };

    const advance = () => {
      if (state.phase === 'intro') begin(state);
      else if (canRestart(state)) {
        state = createState();
        begin(state);
        scoreRecorded = false;
      }
    };

    const toCanvasX = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return ((event.clientX - rect.left) / rect.width) * WIDTH;
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || event.buttons > 0) setTarget(state, toCanvasX(event));
    };
    const onDown = (event: PointerEvent) => {
      if (state.phase === 'playing') setTarget(state, toCanvasX(event));
      else advance();
    };
    const onLeave = () => setTarget(state, null);
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      // Leave keys alone while a link or button on the page has focus.
      if (event.target instanceof Element && event.target.closest('a, button, input')) return;
      const down = event.type === 'keydown';
      const key = event.key.toLowerCase();
      if (key === 'arrowleft' || key === 'a') held.left = down;
      else if (key === 'arrowright' || key === 'd') held.right = down;
      else if ((key === 'enter' || key === ' ') && down) advance();
      else return;
      setDirection(state, Number(held.right) - Number(held.left));
      event.preventDefault();
    };
    const onBlur = () => {
      held.left = held.right = false;
      setDirection(state, 0);
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerleave', onLeave);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('blur', onBlur);

    let frame = 0;
    let last = performance.now();
    const loop = (time: number) => {
      // Cap the step so a background tab doesn't drop everyone at once.
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      step(state, Math.max(0, dt));
      if (state.phase === 'over' && !scoreRecorded) {
        recordScore(sygisBigWheelRescue.id, state.score);
        best = bestScore(sygisBigWheelRescue.id);
        scoreRecorded = true;
      }
      draw(ctx, state, sygi, best);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      canvas.style.maxWidth = style.maxWidth;
      canvas.style.margin = style.margin;
    };
  },
};

export default sygisBigWheelRescue;
