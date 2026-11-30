# Hook a Duck

Rubber ducks float round a stream in a loop. Hook them as they pass.

## How to play

- Move the mouse to choose where the hook drops; the ring shows its reach.
- Click to cast: the hook drops to the water, catches the nearest duck within
  reach as it lands, and rises again. You can't cast while the hook is out.
- You have 10 casts. The round ends when the last cast is back up.
- Click again on the game over screen to play another round.

## Scoring

Each duck has a number on its base, and a hooked duck scores that number. The
ten ducks are numbered 10, 20, 10, 50, 10, 30, 20, 10, 40 and 20, in order round
the stream. A cast that misses scores nothing. A hooked duck goes back in the
stream once the hook is up, so it can be caught again.

Your final score is saved to the carnival's score board when the round ends.

## Files

- `game.ts`: the game logic (`createState`, `cast`, `step`, `duckAt`,
  `duckPosition`) and the `hookADuck` entry, the default export the midway finds.
- `game.test.ts`: tests for the game logic.
