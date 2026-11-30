import { canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';
import sygiUrl from './sygi.png';

const { width: WIDTH, height: HEIGHT } = theme.canvas;

export interface Choice {
  label: string;
  /** What happens after the player picks this, shown before the next scenario. */
  consequence: string;
  points: number;
}

export interface Scenario {
  problem: string;
  choices: readonly Choice[];
}

/** The three problems Sygi needs help with, in the order they come up. */
export const SCENARIOS: readonly Scenario[] = [
  {
    problem: 'The Loop-the-Loop opens in five minutes, and its safety check is not done!',
    choices: [
      {
        label: 'Pause the queue and run the full safety check',
        consequence:
          'Every bolt gets checked and a high five. The first riders scream for the fun reasons only.',
        points: 100,
      },
      {
        label: 'Do half the check now and half after lunch',
        consequence:
          'Half the bolts feel very appreciated. The other half are writing a strongly worded letter.',
        points: 40,
      },
      {
        label: 'Ask the riders to hold on extra tight',
        consequence: "Sygi's clipboard faints. The ride stays shut until the check is done anyway.",
        points: 0,
      },
    ],
  },
  {
    problem: 'An ice cream van has parked right across the main entrance.',
    choices: [
      {
        label: 'Kindly ask the driver to park by the bandstand',
        consequence:
          'The van moves over, and the driver hands out free sprinkles to everyone in the queue.',
        points: 100,
      },
      {
        label: 'Make the van the new entrance',
        consequence: 'Guests walk in through a wall of mint choc chip. Sticky, but very popular.',
        points: 50,
      },
      {
        label: 'Send the strongest clown to push it',
        consequence:
          'The clown pushes, the van stays put, and now the clown needs an ice cream too.',
        points: 0,
      },
    ],
  },
  {
    problem: "A delivery of 500 rubber ducks has landed in the fortune teller's tent.",
    choices: [
      {
        label: 'Check the label and wheel them to Hook a Duck',
        consequence: 'The ducks reach their stream just in time and bob about very proudly.',
        points: 100,
      },
      {
        label: 'Let the fortune teller keep them',
        consequence: 'She predicts a future full of quacking. She is, it turns out, correct.',
        points: 30,
      },
      {
        label: 'Open the boxes and let the ducks find their own way',
        consequence:
          'The ducks waddle off in 500 directions. One of them is now running the coaster.',
        points: 0,
      },
    ],
  },
];

/** The best score a round can reach: the top choice in every scenario. */
export const MAX_SCORE = SCENARIOS.reduce(
  (total, scenario) => total + Math.max(...scenario.choices.map((c) => c.points)),
  0,
);

export interface ChaosCoasterState {
  /**
   * 'intro' shows the instructions, 'choosing' a problem and its choices,
   * 'result' the consequence of the last choice, and 'over' the final score.
   */
  phase: 'intro' | 'choosing' | 'result' | 'over';
  /** Index into SCENARIOS of the problem being shown. */
  scenario: number;
  /** The highlighted choice, moved with the arrow keys or the mouse. */
  selected: number;
  /** The choice picked in the current scenario, once there is one. */
  picked: Choice | null;
  score: number;
}

export function createState(): ChaosCoasterState {
  return { phase: 'intro', scenario: 0, selected: 0, picked: null, score: 0 };
}

/** Leaves the instructions and shows the first problem. */
export function begin(state: ChaosCoasterState): void {
  if (state.phase === 'intro') state.phase = 'choosing';
}

/** Moves the highlight by `delta` choices, wrapping round at either end. */
export function moveSelection(state: ChaosCoasterState, delta: number): void {
  if (state.phase !== 'choosing') return;
  const count = SCENARIOS[state.scenario].choices.length;
  state.selected = (((state.selected + delta) % count) + count) % count;
}

/** Picks a choice in the current scenario and scores it. Returns false if nothing was picked. */
export function choose(state: ChaosCoasterState, index: number): boolean {
  if (state.phase !== 'choosing') return false;
  const choice = SCENARIOS[state.scenario].choices[index];
  if (!choice) return false;
  state.selected = index;
  state.picked = choice;
  state.score += choice.points;
  state.phase = 'result';
  return true;
}

/** Moves on from a consequence to the next problem, or to the final score after the last. */
export function next(state: ChaosCoasterState): void {
  if (state.phase !== 'result') return;
  state.picked = null;
  state.selected = 0;
  if (state.scenario + 1 < SCENARIOS.length) {
    state.scenario += 1;
    state.phase = 'choosing';
  } else {
    state.phase = 'over';
  }
}

/** Sygi's verdict on a final score. */
export function verdict(score: number): string {
  if (score >= MAX_SCORE) return 'Perfect! The carnival opens without a hitch. Sygi is glowing.';
  if (score >= MAX_SCORE / 2) return 'Not bad! A little chaos, but the gates open on time.';
  return 'Pure chaos! Still, everyone agrees it was the most exciting opening yet.';
}

const SYGI = { x: 24, y: 64, size: 160 } as const;
const BUBBLE = { x: 204, y: 64, width: 572, height: 120 } as const;
const CHOICE_BOX = { x: 204, y: 204, width: 572, height: 52, gap: 12 } as const;
/** The coaster track along the bottom, which the cart rides as the round goes on. */
const TRACK = { left: 60, right: WIDTH - 60, y: 440, dip: 22 } as const;

/** Where each choice button sits on the canvas, in order. */
export function choiceBoxes(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    x: CHOICE_BOX.x,
    y: CHOICE_BOX.y + i * (CHOICE_BOX.height + CHOICE_BOX.gap),
    width: CHOICE_BOX.width,
    height: CHOICE_BOX.height,
  }));
}

/** The index of the choice button under a canvas point, or -1 when there is none. */
export function choiceAt(state: ChaosCoasterState, x: number, y: number): number {
  if (state.phase !== 'choosing') return -1;
  const boxes = choiceBoxes(SCENARIOS[state.scenario].choices.length);
  return boxes.findIndex(
    (box) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height,
  );
}

/** Splits text into lines that fit `maxWidth` in the context's current font. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const attempt = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(attempt).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = attempt;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, theme.radius);
}

function trackY(x: number): number {
  const t = (x - TRACK.left) / (TRACK.right - TRACK.left);
  return TRACK.y - Math.sin(t * Math.PI * 3) * TRACK.dip;
}

function drawTrack(ctx: CanvasRenderingContext2D, progress: number) {
  const { colors } = theme;
  ctx.strokeStyle = colors.wood;
  ctx.lineWidth = 3;
  for (let x = TRACK.left; x <= TRACK.right; x += 30) {
    ctx.beginPath();
    ctx.moveTo(x, trackY(x));
    ctx.lineTo(x, HEIGHT);
    ctx.stroke();
  }
  ctx.strokeStyle = colors.water;
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let x = TRACK.left; x <= TRACK.right; x += 4) {
    if (x === TRACK.left) ctx.moveTo(x, trackY(x));
    else ctx.lineTo(x, trackY(x));
  }
  ctx.stroke();

  // The cart, which moves one stop along for each scenario done.
  const cartX = TRACK.left + progress * (TRACK.right - TRACK.left);
  const cartY = trackY(cartX);
  ctx.fillStyle = colors.stripeA;
  roundedRect(ctx, cartX - 24, cartY - 30, 48, 24);
  ctx.fill();
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.arc(cartX - 12, cartY - 4, 6, 0, Math.PI * 2);
  ctx.arc(cartX + 12, cartY - 4, 6, 0, Math.PI * 2);
  ctx.fill();
}

function drawSygi(ctx: CanvasRenderingContext2D, sygi: HTMLImageElement) {
  ctx.fillStyle = theme.colors.surface;
  roundedRect(ctx, SYGI.x, SYGI.y, SYGI.size, SYGI.size);
  ctx.fill();
  if (!sygi.complete || sygi.naturalWidth === 0) return;
  // Keep the avatar's own proportions, fitted inside the square.
  const scale = Math.min(SYGI.size / sygi.naturalWidth, SYGI.size / sygi.naturalHeight);
  const w = sygi.naturalWidth * scale;
  const h = sygi.naturalHeight * scale;
  ctx.save();
  roundedRect(ctx, SYGI.x, SYGI.y, SYGI.size, SYGI.size);
  ctx.clip();
  ctx.drawImage(sygi, SYGI.x + (SYGI.size - w) / 2, SYGI.y + (SYGI.size - h) / 2, w, h);
  ctx.restore();
  ctx.strokeStyle = theme.colors.water;
  ctx.lineWidth = 3;
  roundedRect(ctx, SYGI.x, SYGI.y, SYGI.size, SYGI.size);
  ctx.stroke();
}

/** Sygi's speech bubble, with a heading in the accent colour and wrapped text below. */
function drawBubble(ctx: CanvasRenderingContext2D, heading: string, text: string) {
  const { colors } = theme;
  ctx.fillStyle = colors.surface;
  roundedRect(ctx, BUBBLE.x, BUBBLE.y, BUBBLE.width, BUBBLE.height);
  ctx.fill();
  ctx.strokeStyle = colors.water;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = colors.water;
  ctx.font = canvasFont('small', 'bold');
  ctx.fillText(heading, BUBBLE.x + 20, BUBBLE.y + 28);
  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body');
  wrap(ctx, text, BUBBLE.width - 40).forEach((line, i) => {
    ctx.fillText(line, BUBBLE.x + 20, BUBBLE.y + 56 + i * 24);
  });
}

function drawPrompt(ctx: CanvasRenderingContext2D, text: string) {
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.colors.accent;
  ctx.font = canvasFont('body', 'bold');
  ctx.fillText(text, WIDTH / 2, 380);
}

function draw(ctx: CanvasRenderingContext2D, state: ChaosCoasterState, sygi: HTMLImageElement) {
  const { colors } = theme;

  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Booth awning, with teal-ish stripes for Sygi.
  const stripe = WIDTH / 16;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? colors.water : colors.stripeB;
    ctx.fillRect(i * stripe, 0, stripe, 40);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.fillText(`Score: ${state.score}`, WIDTH - 24, 32 + 26);

  const done = state.scenario + (state.phase === 'result' || state.phase === 'over' ? 1 : 0);
  drawTrack(ctx, done / SCENARIOS.length);
  drawSygi(ctx, sygi);

  if (state.phase === 'intro') {
    drawBubble(
      ctx,
      "SYGI'S CHAOS COASTER",
      'The carnival opens soon and things keep going wrong! Help me sort out three problems. Pick the best fix each time to score points.',
    );
    ctx.textAlign = 'left';
    ctx.fillStyle = colors.muted;
    ctx.font = canvasFont('body');
    const help = [
      'Mouse: click a choice.',
      'Keyboard: press 1, 2 or 3, or use the arrow keys and Enter.',
    ];
    help.forEach((line, i) => ctx.fillText(line, CHOICE_BOX.x, CHOICE_BOX.y + 24 + i * 28));
    drawPrompt(ctx, 'Click or press Enter to start');
    return;
  }

  if (state.phase === 'over') {
    drawBubble(ctx, 'THE GATES ARE OPEN', verdict(state.score));
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.text;
    ctx.font = canvasFont('title', 'bold');
    ctx.fillText(`Final score: ${state.score} / ${MAX_SCORE}`, WIDTH / 2, 280);
    drawPrompt(ctx, 'Click or press Enter to play again');
    return;
  }

  const scenario = SCENARIOS[state.scenario];
  const heading = `PROBLEM ${state.scenario + 1} OF ${SCENARIOS.length}`;

  if (state.phase === 'result' && state.picked) {
    drawBubble(ctx, heading, state.picked.consequence);
    ctx.textAlign = 'center';
    ctx.fillStyle = state.picked.points > 0 ? colors.water : colors.danger;
    ctx.font = canvasFont('title', 'bold');
    ctx.fillText(`+${state.picked.points} points`, WIDTH / 2, 280);
    const last = state.scenario + 1 === SCENARIOS.length;
    drawPrompt(ctx, `Click or press Enter for ${last ? 'your final score' : 'the next problem'}`);
    return;
  }

  drawBubble(ctx, heading, scenario.problem);
  choiceBoxes(scenario.choices.length).forEach((box, i) => {
    const selected = i === state.selected;
    ctx.fillStyle = selected ? colors.water : colors.surface;
    roundedRect(ctx, box.x, box.y, box.width, box.height);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = selected ? colors.background : colors.text;
    ctx.font = canvasFont('body', selected ? 'bold' : 'normal');
    ctx.fillText(`${i + 1}. ${scenario.choices[i].label}`, box.x + 20, box.y + box.height / 2 + 6);
  });
}

export const sygisChaosCoaster: CarnivalGame = {
  id: 'sygis-chaos-coaster',
  name: "Sygi's Chaos Coaster",
  description: 'Help Sygi fix three opening-day disasters before the carnival gates open.',
  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    const sygi = new Image();
    sygi.src = sygiUrl;

    let state = createState();
    let scoreRecorded = false;

    // One action for a click or Enter: start, continue, or play again.
    const advance = () => {
      if (state.phase === 'intro') begin(state);
      else if (state.phase === 'choosing') choose(state, state.selected);
      else if (state.phase === 'result') next(state);
      else {
        state = createState();
        begin(state);
        scoreRecorded = false;
      }
    };

    const toCanvas = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * WIDTH,
        y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
      };
    };
    const onMove = (event: PointerEvent) => {
      const { x, y } = toCanvas(event);
      const index = choiceAt(state, x, y);
      if (index >= 0) state.selected = index;
      canvas.style.cursor = index >= 0 || state.phase !== 'choosing' ? 'pointer' : 'default';
    };
    const onDown = (event: PointerEvent) => {
      const { x, y } = toCanvas(event);
      if (state.phase === 'choosing') {
        const index = choiceAt(state, x, y);
        if (index >= 0) choose(state, index);
      } else {
        advance();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      // Leave keys alone while a link or button on the page has focus.
      if (event.target instanceof Element && event.target.closest('a, button, input')) return;
      const number = Number(event.key);
      if (state.phase === 'choosing' && number >= 1 && number <= 9) {
        choose(state, number - 1);
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        moveSelection(state, -1);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
        moveSelection(state, 1);
      } else if (event.key === 'Enter' || event.key === ' ') {
        advance();
      } else {
        return;
      }
      event.preventDefault();
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);

    let frame = 0;
    const loop = () => {
      if (state.phase === 'over' && !scoreRecorded) {
        recordScore(sygisChaosCoaster.id, state.score);
        scoreRecorded = true;
      }
      draw(ctx, state, sygi);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
      canvas.style.cursor = '';
    };
  },
};

export default sygisChaosCoaster;
