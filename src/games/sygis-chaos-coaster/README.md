# Sygi's Chaos Coaster

The carnival opens in a few minutes and everything is going wrong. Help Sygi
sort out three problems before the gates open.

## How to play

- The first screen explains the game. Click it or press Enter to start.
- Each problem has three choices. Click one, or press 1, 2 or 3. You can also
  move the highlight with the arrow keys and press Enter or Space to pick it.
- After each choice you see what happened and the points it scored. Click or
  press Enter to move on.
- The three problems, in order: a ride missing its safety check, an ice cream
  van blocking the entrance, and a delivery sent to the wrong tent.
- After the third problem you see your final score. Click or press Enter to
  play again.

## Scoring

Every choice is worth a set number of points:

| Problem                    | Choices, in order |
| -------------------------- | ----------------- |
| Missing safety check       | 100, 40, 0        |
| Ice cream van              | 100, 50, 0        |
| Delivery to the wrong tent | 100, 30, 0        |

The best possible score is 300. Your final score is saved to the carnival's
score board when the third consequence is done and the final score shows.

## Files

- `game.ts`: the scenarios (`SCENARIOS`), the game logic (`createState`,
  `begin`, `choose`, `next`, `moveSelection`, `choiceAt`, `verdict`) and the
  `sygisChaosCoaster` entry, the default export the midway finds.
- `game.test.ts`: tests for the game logic.
- `sygi.png`: Sygi's avatar, drawn at its own square proportions.
