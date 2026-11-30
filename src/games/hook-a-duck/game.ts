import { canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';

const { width: WIDTH, height: HEIGHT } = theme.canvas;

export const CASTS = 10;
/** Seconds for a duck to float once round the stream. */
export const LAP_TIME = 14;
/** Seconds for the hook to drop to the water, and the same again to come back up. */
export const HOOK_TIME = 0.35;
/** How close, in pixels, a duck must be to the hook as it lands. */
export const CATCH_RADIUS = 30;
export const STREAM = { x: WIDTH / 2, y: 270, rx: 320, ry: 140 } as const;
/** The number on the base of each duck, in order round the stream. */
export const DUCK_POINTS = [10, 20, 10, 50, 10, 30, 20, 10, 40, 20] as const;
const DUCK_SIZE = 22;

export interface Duck {
  /** Position round the stream, from 0 up to 1. */
  pos: number;
  points: number;
  /** True while the duck is on the hook, out of the water. */
  hooked: boolean;
}

export interface Hook {
  x: number;
  y: number;
  /** 'dropping' towards the water, then 'rising' back up to the rod. */
  motion: 'dropping' | 'rising';
  /** Seconds into the current motion. */
  time: number;
  duck: Duck | null;
}

export interface HookADuckState {
  ducks: Duck[];
  hook: Hook | null;
  casts: number;
  score: number;
  phase: 'playing' | 'over';
}

export function createState(): HookADuckState {
  const ducks = DUCK_POINTS.map((points, i) => ({
    pos: i / DUCK_POINTS.length,
    points,
    hooked: false,
  }));
  return { ducks, hook: null, casts: CASTS, score: 0, phase: 'playing' };
}

/** Where a duck floats on the canvas: the stream is an oval loop. */
export function duckPosition(duck: Duck): { x: number; y: number } {
  const angle = duck.pos * Math.PI * 2;
  return {
    x: STREAM.x + Math.cos(angle) * STREAM.rx,
    y: STREAM.y + Math.sin(angle) * STREAM.ry,
  };
}

/** The floating duck nearest the point, if it is within reach of the hook. */
export function duckAt(state: HookADuckState, x: number, y: number): Duck | undefined {
  let nearest: Duck | undefined;
  let nearestDistance = CATCH_RADIUS;
  for (const duck of state.ducks) {
    if (duck.hooked) continue;
    const at = duckPosition(duck);
    const distance = Math.hypot(at.x - x, at.y - y);
    if (distance <= nearestDistance) {
      nearest = duck;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/** Lowers the hook towards a point. Returns false if nothing was cast. */
export function cast(state: HookADuckState, x: number, y: number): boolean {
  if (state.phase !== 'playing' || state.hook || state.casts === 0) return false;
  state.hook = { x, y, motion: 'dropping', time: 0, duck: null };
  state.casts -= 1;
  return true;
}

/** Advances the game by `dt` seconds. */
export function step(state: HookADuckState, dt: number): void {
  for (const duck of state.ducks) {
    duck.pos = (duck.pos + dt / LAP_TIME) % 1;
  }

  const hook = state.hook;
  if (hook) {
    hook.time += dt;
    if (hook.motion === 'dropping' && hook.time >= HOOK_TIME) {
      const duck = duckAt(state, hook.x, hook.y);
      if (duck) {
        duck.hooked = true;
        hook.duck = duck;
        state.score += duck.points;
      }
      hook.motion = 'rising';
      hook.time = 0;
    } else if (hook.motion === 'rising' && hook.time >= HOOK_TIME) {
      // The caught duck goes back in the stream where it was.
      if (hook.duck) hook.duck.hooked = false;
      state.hook = null;
    }
  }

  if (state.casts === 0 && !state.hook) state.phase = 'over';
}

/** How far down the hook hangs, from 0 at the rod to 1 at the water. */
function hookDepth(hook: Hook): number {
  const t = Math.min(hook.time / HOOK_TIME, 1);
  return hook.motion === 'dropping' ? t : 1 - t;
}

function drawDuck(ctx: CanvasRenderingContext2D, x: number, y: number, points: number) {
  const { colors } = theme;
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.ellipse(x, y, DUCK_SIZE, DUCK_SIZE * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + DUCK_SIZE * 0.6, y - DUCK_SIZE * 0.7, DUCK_SIZE * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colors.stripeA;
  ctx.beginPath();
  ctx.moveTo(x + DUCK_SIZE, y - DUCK_SIZE * 0.8);
  ctx.lineTo(x + DUCK_SIZE * 1.4, y - DUCK_SIZE * 0.65);
  ctx.lineTo(x + DUCK_SIZE, y - DUCK_SIZE * 0.5);
  ctx.fill();
  ctx.fillStyle = colors.background;
  ctx.font = canvasFont('small', 'bold');
  ctx.textAlign = 'center';
  ctx.fillText(String(points), x - 2, y + 5);
}

function draw(ctx: CanvasRenderingContext2D, state: HookADuckState, aim: { x: number; y: number }) {
  const { colors } = theme;

  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Booth awning.
  const stripe = WIDTH / 16;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? colors.stripeA : colors.stripeB;
    ctx.fillRect(i * stripe, 0, stripe, 40);
  }

  // The stream: a ring of water round a wooden island.
  ctx.fillStyle = colors.water;
  ctx.beginPath();
  ctx.ellipse(STREAM.x, STREAM.y, STREAM.rx + 40, STREAM.ry + 40, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colors.wood;
  ctx.beginPath();
  ctx.ellipse(STREAM.x, STREAM.y, STREAM.rx - 40, STREAM.ry - 40, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const duck of state.ducks) {
    if (duck.hooked) continue;
    const at = duckPosition(duck);
    drawDuck(ctx, at.x, at.y, duck.points);
  }

  // The rod hangs over wherever the hook is going, or the aim between casts.
  const hook = state.hook;
  const target = hook ?? aim;
  const depth = hook ? hookDepth(hook) : 0;
  const rodTip = { x: target.x, y: 50 };
  const hookY = rodTip.y + (target.y - rodTip.y) * depth;
  ctx.strokeStyle = colors.wood;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(WIDTH - 20, 40);
  ctx.lineTo(rodTip.x, rodTip.y);
  ctx.stroke();
  ctx.strokeStyle = colors.text;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rodTip.x, rodTip.y);
  ctx.lineTo(target.x, hookY);
  ctx.stroke();
  ctx.strokeStyle = colors.muted;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(target.x, hookY + 6, 6, 0, Math.PI);
  ctx.stroke();
  if (hook?.duck) drawDuck(ctx, target.x, hookY + 20, hook.duck.points);

  if (!hook && state.phase === 'playing') {
    ctx.strokeStyle = colors.text;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, CATCH_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.textAlign = 'left';
  ctx.fillText(`Score ${state.score}`, 16, HEIGHT - 20);
  ctx.textAlign = 'right';
  ctx.fillText(`Casts ${state.casts}/${CASTS}`, WIDTH - 16, HEIGHT - 20);

  if (state.phase === 'over') {
    ctx.fillStyle = colors.background;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.font = canvasFont('title', 'bold');
    ctx.fillText(`Out of casts! You scored ${state.score}`, WIDTH / 2, HEIGHT / 2);
    ctx.fillStyle = colors.text;
    ctx.font = canvasFont('body');
    ctx.fillText('Click to play again', WIDTH / 2, HEIGHT / 2 + 40);
  }
}

export const hookADuck: CarnivalGame = {
  id: 'hook-a-duck',
  name: 'Hook a Duck',
  description: 'Hook the rubber ducks as they float round the stream. Each scores its number.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    let state = createState();
    let scoreRecorded = false;
    const aim = { x: WIDTH / 2, y: STREAM.y + STREAM.ry };

    const toCanvas = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * WIDTH,
        y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
      };
    };
    const onMove = (event: PointerEvent) => Object.assign(aim, toCanvas(event));
    const onDown = (event: PointerEvent) => {
      Object.assign(aim, toCanvas(event));
      if (state.phase === 'over') {
        state = createState();
        scoreRecorded = false;
      } else {
        cast(state, aim.x, aim.y);
      }
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);

    let frame = 0;
    let last = performance.now();
    const loop = (time: number) => {
      // Cap the step so a background tab doesn't teleport everything.
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      step(state, dt);
      if (state.phase === 'over' && !scoreRecorded) {
        recordScore(hookADuck.id, state.score);
        scoreRecorded = true;
      }
      draw(ctx, state, aim);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
    };
  },
};

export default hookADuck;
