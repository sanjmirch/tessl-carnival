# Sygi's Big Wheel Rescue

The big wheel's carriages have started to wobble, and riders are tumbling out
at the top. Sygi runs along the boardwalk pushing a wheelbarrow to catch them.
Nobody gets hurt: a missed rider lands on their bottom, bounces, and giggles.

## How to play

- The first screen explains the game. Click it or press Enter to start.
- Move Sygi and the barrow with the left and right arrow keys, or A and D.
  With a mouse, the barrow follows the pointer. On a touch screen, touch or drag
  where you want it to go.
- A carriage about to tip wobbles harder and harder with a red **!** over it,
  and a dashed red ring on the boardwalk shows where its rider will come down.
- Get the barrow's tray under the falling rider. The teal patch on the boards is
  the tray's width: a rider inside it is caught.
- You have three lives, shown as hearts. Each rider who lands beside the barrow
  costs one.
- When the last life goes, the wheel stops and you see your score and your best.
  Click or press Enter to play again.

## Scoring

- A catch scores 10 points.
- Each catch in a row adds 5 more, up to 30 points a catch from the fifth in a
  row. A miss starts the streak again.
- Your score is saved to the carnival's score board when the round ends, so the
  best one shows on the midway with the other booths.

## Getting harder

Over the first 25 catches the wheel turns faster, carriages wobble for less
time before they tip, and the gaps between falls get shorter. Until your third
catch, riders only fall from close to the top of the wheel. After 5 catches two riders can be
in the air at once, and after 14, three. A fall is only planned if Sygi could
get there in time from every other fall already on the way.

## Files

- `game.ts`: the game logic (`createState`, `begin`, `step`, `setDirection`,
  `setTarget`, `scheduleFall`, `difficulty`, `pointsFor`, `carTilt`), the
  drawing, and the `sygisBigWheelRescue` entry, the default export the midway
  finds.
- `game.test.ts`: tests for the game logic.
- `sygi.png`: Sygi's avatar, the same image as in Sygi's Chaos Coaster, drawn at
  its own square proportions. Everything else is drawn on the canvas, and there
  is no sound.
