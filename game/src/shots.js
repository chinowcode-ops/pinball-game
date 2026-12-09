// The screenshot scenes behind ?shot=action|play|multi|end. Each one plays the
// real rules forward from a fresh table for a fixed number of steps, steered by
// a simple autopilot (flip when a falling ball is over a flipper), so the frame
// is what a short game really looks like and the same seed always gives the
// same frame. The multiball scene lights PASAR through the table's own staging
// helper, the way a player lighting the last letter would.

import { STEP, SCREEN_OVER, SCREEN_PLAY } from './config.js';
import { EVENT_OVER } from './table.js';

const ACTION_SECONDS = 14;
const PLAY_SECONDS = 26;
const MULTI_LEAD_SECONDS = 8;
const MULTI_SECONDS = 2;
const END_LIMIT_SECONDS = 600;
const CHARGE_STEPS = 51;
const SAMPLE = STEP;

/** Flip a flipper when a ball is falling onto it; never flip when told not to.
 *  A ball resting on a flipper is never flipped for: holding the flipper up
 *  turns its pivot into the low point the ball sits in, so the ball is left
 *  to roll down the lowered flipper instead. */
function autopilot(state, canFlip) {
  let left = false;
  let right = false;
  if (!canFlip) return { left, right, plungerHeld: false, plungerReleased: false };
  for (const ball of state.balls) {
    if (ball.inLane || ball.onRamp || ball.vy <= 0) continue;
    if (ball.y > 540 && ball.y < 660) {
      if (ball.x >= 500 && ball.x < 645) left = true;
      if (ball.x > 635 && ball.x <= 790) right = true;
    }
  }
  return { left, right, plungerHeld: false, plungerReleased: false };
}

/** Run the table forward for `seconds`, launching the served ball first and
 *  relaunching whenever a ball falls back into the lane. */
function playForward(table, seconds, canFlip) {
  const steps = Math.round(seconds / SAMPLE);
  let charge = -1;
  for (let index = 0; index < steps; index += 1) {
    const controls = autopilot(table.state, canFlip);
    const laneBall = table.state.balls.find((ball) => ball.inLane);
    if (laneBall) {
      if (charge < 0) charge = 0;
      if (charge < CHARGE_STEPS) {
        controls.plungerHeld = true;
        charge += 1;
      } else {
        controls.plungerReleased = true;
        charge = -1;
      }
    }
    const events = table.step(SAMPLE, controls);
    if (events & EVENT_OVER) return true;
  }
  return false;
}

/**
 * Set `table` to the named scene (action, play, multi or end; any other name is
 * action) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, table) {
  table.reset();
  table.startGame();
  if (name === 'end') {
    playForward(table, END_LIMIT_SECONDS, false);
    return { screen: SCREEN_OVER, best: table.state.score };
  }
  if (name === 'multi') {
    playForward(table, MULTI_LEAD_SECONDS, true);
    table.stageMultiball();
    playForward(table, MULTI_SECONDS, true);
    return { screen: SCREEN_PLAY, best: table.state.score };
  }
  if (name === 'play') {
    playForward(table, PLAY_SECONDS, true);
    return { screen: SCREEN_PLAY, best: table.state.score };
  }
  playForward(table, ACTION_SECONDS, true);
  return { screen: SCREEN_PLAY, best: table.state.score };
}
