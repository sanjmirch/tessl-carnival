import { describe, expect, it } from 'vitest';
import {
  MAX_SCORE,
  SCENARIOS,
  begin,
  choiceAt,
  choiceBoxes,
  choose,
  createState,
  moveSelection,
  next,
  verdict,
} from './game';

/** A state on the first problem, past the instructions. */
function playing() {
  const state = createState();
  begin(state);
  return state;
}

describe("sygi's chaos coaster", () => {
  it('starts on the instructions with no score', () => {
    const state = createState();
    expect(state.phase).toBe('intro');
    expect(state.scenario).toBe(0);
    expect(state.score).toBe(0);
  });

  it('has three scenarios, each with two or three choices', () => {
    expect(SCENARIOS).toHaveLength(3);
    for (const scenario of SCENARIOS) {
      expect(scenario.choices.length).toBeGreaterThanOrEqual(2);
      expect(scenario.choices.length).toBeLessThanOrEqual(3);
    }
  });

  it('shows the first problem once the player begins', () => {
    const state = playing();
    expect(state.phase).toBe('choosing');
    expect(state.scenario).toBe(0);
  });

  it('scores a choice and shows its consequence', () => {
    const state = playing();
    const choice = SCENARIOS[0].choices[1];
    expect(choose(state, 1)).toBe(true);
    expect(state.phase).toBe('result');
    expect(state.picked).toBe(choice);
    expect(state.score).toBe(choice.points);
  });

  it('ignores a choice that does not exist, or one made while not choosing', () => {
    const state = playing();
    expect(choose(state, 5)).toBe(false);
    expect(state.score).toBe(0);
    choose(state, 0);
    expect(choose(state, 0)).toBe(false);
    expect(state.score).toBe(SCENARIOS[0].choices[0].points);
  });

  it('moves on to the next problem after a consequence', () => {
    const state = playing();
    choose(state, 2);
    next(state);
    expect(state.phase).toBe('choosing');
    expect(state.scenario).toBe(1);
    expect(state.picked).toBeNull();
    expect(state.selected).toBe(0);
  });

  it('ends with the final score after the last problem', () => {
    const state = playing();
    for (let i = 0; i < SCENARIOS.length; i++) {
      choose(state, 0);
      next(state);
    }
    expect(state.phase).toBe('over');
    expect(state.score).toBe(MAX_SCORE);
  });

  it('adds up the best choice in every scenario for the top score', () => {
    expect(MAX_SCORE).toBe(300);
  });

  it('wraps the highlight round the choices', () => {
    const state = playing();
    moveSelection(state, -1);
    expect(state.selected).toBe(SCENARIOS[0].choices.length - 1);
    moveSelection(state, 1);
    expect(state.selected).toBe(0);
  });

  it('finds the choice under a point', () => {
    const state = playing();
    const [, second] = choiceBoxes(SCENARIOS[0].choices.length);
    expect(choiceAt(state, second.x + 10, second.y + 10)).toBe(1);
    expect(choiceAt(state, 0, 0)).toBe(-1);
    choose(state, 0);
    expect(choiceAt(state, second.x + 10, second.y + 10)).toBe(-1);
  });

  it('gives a verdict that fits the score', () => {
    expect(verdict(MAX_SCORE)).toMatch(/Perfect/);
    expect(verdict(MAX_SCORE / 2)).toMatch(/Not bad/);
    expect(verdict(0)).toMatch(/chaos/);
  });
});
