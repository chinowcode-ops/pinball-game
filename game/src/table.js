// Pinball Pasar Malam — the table's rules and physics, with no drawing and no
// browser in it: the ball, gravity, the dome and walls, flippers, lampion pop
// bumpers, slingshots, rollover lanes, standup targets, the loop ramp, the
// plunger, the drain, score, combo multiplier, PASAR letters and multiball.
// step() advances one fixed step and returns what happened as bit flags, so the
// caller can play sounds without the table knowing about screens or audio.
// Nothing here allocates after createTable returns, and every random choice comes
// from the seeded function passed in, so the same seed plays the same game.

import {
  BALL,
  BUMPER_BOUNCE,
  BUMPER_RADIUS,
  BUMPERS,
  FLIPPER,
  GRAVITY,
  LETTERS,
  PLUNGER,
  RAMP,
  ROLLOVERS,
  RULES,
  SCORES,
  SLOPES,
  SLINGSHOTS,
  STEP,
  TABLE,
  TARGETS,
  WALL_BOUNCE,
} from './config.js';

export const EVENT_BUMPER = 1;
export const EVENT_SLING = 2;
export const EVENT_FLIPPER = 4;
export const EVENT_LAUNCH = 8;
export const EVENT_DRAIN = 16;
export const EVENT_ROLLOVER = 32;
export const EVENT_TARGET = 64;
export const EVENT_RAMP = 128;
export const EVENT_MULTIBALL = 256;
export const EVENT_OVER = 512;
export const EVENT_SKILL = 1024;
export const EVENT_SAVE = 2048;
export const EVENT_SERVE = 4096;

const DEG = Math.PI / 180;
const LEFT_REST = FLIPPER.restDegrees * DEG;
const LEFT_ACTIVE = FLIPPER.activeDegrees * DEG;
const RIGHT_REST = Math.PI - FLIPPER.restDegrees * DEG;
const RIGHT_ACTIVE = Math.PI - FLIPPER.activeDegrees * DEG;

function clampSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }
}

/** Push a ball out of a line segment and bounce it off, with an optional kick. */
function collideSegment(ball, ax, ay, bx, by, bounce, kickX, kickY) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  let t = lengthSq === 0 ? 0 : ((ball.x - ax) * dx + (ball.y - ay) * dy) / lengthSq;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + dx * t;
  const qy = ay + dy * t;
  let nx = ball.x - qx;
  let ny = ball.y - qy;
  const dist = Math.hypot(nx, ny);
  if (dist >= ball.r || dist === 0) return false;
  nx /= dist;
  ny /= dist;
  ball.x += nx * (ball.r - dist);
  ball.y += ny * (ball.r - dist);
  const approaching = ball.vx * nx + ball.vy * ny;
  if (approaching < 0) {
    ball.vx -= nx * approaching * (1 + bounce);
    ball.vy -= ny * approaching * (1 + bounce);
  }
  if (kickX !== 0 || kickY !== 0) {
    ball.vx += kickX;
    ball.vy += kickY;
  }
  clampSpeed(ball);
  return true;
}

export function createTable(random) {
  const state = {
    balls: [],
    score: 0,
    ballsLeft: RULES.ballsPerGame,
    lit: [false, false, false, false, false],
    combo: 0,
    comboTimer: 0,
    multiplier: 1,
    multiball: false,
    plunger: { charging: false, power: 0, dir: 1 },
    skillWindow: 0,
    saveTimer: 0,
    elapsed: 0,
    messages: [],
    bumperFlash: [0, 0, 0],
    slingFlash: [0, 0],
    rolloverFlash: [0, 0, 0],
    targetFlash: [0, 0],
    rampFlash: 0,
    flipperLeft: { angle: LEFT_REST, omega: 0 },
    flipperRight: { angle: RIGHT_REST, omega: 0 },
    // Per-rollover re-arm: a rollover fires once per pass through it.
    rolloverArmed: [true, true, true],
    over: false,
  };

  function addMessage(x, y, text, color) {
    if (state.messages.length > 8) state.messages.shift();
    state.messages.push({ x, y, text, color: color ?? '#f2c94c', ttl: 1.4 });
  }

  function addScore(base, x, y, label) {
    const points = base * state.multiplier;
    state.score += points;
    if (x !== undefined) addMessage(x, y, `+${points}${label ? ` ${label}` : ''}`, '#f2c94c');
    return points;
  }

  function reset() {
    state.balls = [];
    state.score = 0;
    state.ballsLeft = RULES.ballsPerGame;
    state.lit = [false, false, false, false, false];
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.multiball = false;
    state.plunger = { charging: false, power: 0, dir: 1 };
    state.skillWindow = 0;
    state.saveTimer = 0;
    state.elapsed = 0;
    state.messages = [];
    state.bumperFlash = [0, 0, 0];
    state.slingFlash = [0, 0];
    state.rolloverFlash = [0, 0, 0];
    state.targetFlash = [0, 0];
    state.rampFlash = 0;
    state.flipperLeft = { angle: LEFT_REST, omega: 0 };
    state.flipperRight = { angle: RIGHT_REST, omega: 0 };
    state.rolloverArmed = [true, true, true];
    state.over = false;
  }

  function serveBall() {
    state.balls.push({
      x: TABLE.laneBallX,
      y: TABLE.laneBallY,
      vx: 0,
      vy: 0,
      r: BALL.radius,
      inLane: true,
      onRamp: false,
      rampT: 0,
    });
    state.saveTimer = RULES.ballSaveSeconds;
    state.plunger.charging = false;
    state.plunger.power = 0;
    state.plunger.dir = 1;
    return EVENT_SERVE;
  }

  function startGame() {
    reset();
    return serveBall();
  }

  function lightLetter(index, x, y) {
    if (!state.lit[index]) {
      state.lit[index] = true;
      if (state.lit.every(Boolean)) {
        state.lit = [false, false, false, false, false];
        startMultiball();
        return EVENT_MULTIBALL;
      }
    }
    return 0;
  }

  function startMultiball() {
    state.multiball = true;
    const angle = random() < 0.5 ? -1 : 1;
    state.balls.push({
      x: TABLE.centreX,
      y: 130,
      vx: angle * (160 + random() * 160),
      vy: 60,
      r: BALL.radius,
      inLane: false,
      onRamp: false,
      rampT: 0,
    });
    addScore(SCORES.multiballBonus, TABLE.centreX, 200, 'MULTIBALL!');
    addMessage(TABLE.centreX, 240, 'MULTIBALL!', '#06d6a0');
  }

  function drainBall(index) {
    const ball = state.balls[index];
    state.balls.splice(index, 1);
    if (state.multiball) {
      if (state.balls.length <= 1) state.multiball = false;
      return EVENT_DRAIN;
    }
    if (state.saveTimer > 0) {
      addMessage(ball.x, 620, 'BALL SAVE!', '#06d6a0');
      serveBall();
      return EVENT_DRAIN | EVENT_SAVE;
    }
    state.ballsLeft -= 1;
    if (state.ballsLeft <= 0) {
      state.over = true;
      return EVENT_DRAIN | EVENT_OVER;
    }
    serveBall();
    return EVENT_DRAIN;
  }

  function moveFlipper(flipper, target, dt, snap) {
    const speed = snap ? FLIPPER.snapSpeed : FLIPPER.returnSpeed;
    const before = flipper.angle;
    if (flipper.angle < target) flipper.angle = Math.min(target, flipper.angle + speed * dt);
    else if (flipper.angle > target) flipper.angle = Math.max(target, flipper.angle - speed * dt);
    flipper.omega = (flipper.angle - before) / dt;
  }

  function collideFlipper(ball, flipper, pivot, dt) {
    const tipX = pivot.x + FLIPPER.length * Math.cos(flipper.angle);
    const tipY = pivot.y + FLIPPER.length * Math.sin(flipper.angle);
    const dx = tipX - pivot.x;
    const dy = tipY - pivot.y;
    const lengthSq = dx * dx + dy * dy;
    let t = ((ball.x - pivot.x) * dx + (ball.y - pivot.y) * dy) / lengthSq;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = pivot.x + dx * t;
    const qy = pivot.y + dy * t;
    let nx = ball.x - qx;
    let ny = ball.y - qy;
    const dist = Math.hypot(nx, ny);
    if (dist >= ball.r || dist === 0) return false;
    if (t <= 0.02) {
      // Right on the pivot a ball would balance on a point, its normal straight
      // up and gravity straight down: use the flipper's own normal instead, so
      // the ball slides toward the tip instead of sitting there forever.
      nx = -Math.sin(flipper.angle);
      ny = Math.cos(flipper.angle);
      if (nx * (ball.x - pivot.x) + ny * (ball.y - pivot.y) < 0) {
        nx = -nx;
        ny = -ny;
      }
    } else {
      nx /= dist;
      ny /= dist;
    }
    ball.x += nx * (ball.r - dist);
    ball.y += ny * (ball.r - dist);
    // The flipper's surface speed at the contact point, from its swing.
    const s = t * FLIPPER.length;
    const surfaceVx = flipper.omega * s * -Math.sin(flipper.angle);
    const surfaceVy = flipper.omega * s * Math.cos(flipper.angle);
    const relVx = ball.vx - surfaceVx;
    const relVy = ball.vy - surfaceVy;
    const approaching = relVx * nx + relVy * ny;
    if (approaching < 0) {
      ball.vx -= nx * approaching * 1.3;
      ball.vy -= ny * approaching * 1.3;
    }
    // A slow ball resting near the pivot sits in the kink between the return
    // slope and the flipper, each surface cancelling the other's push: roll
    // it toward the tip so it can be flipped or drain.
    if (t < 0.15 && Math.hypot(ball.vx, ball.vy) < 200) {
      ball.vx += Math.cos(flipper.angle) * 900 * dt;
      ball.vy += Math.sin(flipper.angle) * 900 * dt;
    }
    clampSpeed(ball);
    return true;
  }

  function collideDome(ball) {
    // The dome caps the whole top, lane included: a launched ball curves left
    // over the top and into the playfield. Below the dome's centre the side
    // walls take over, and the lane divider keeps a low ball in its lane.
    if (ball.y >= TABLE.domeCentreY) return;
    const dx = ball.x - TABLE.centreX;
    const dy = ball.y - TABLE.domeCentreY;
    const dist = Math.hypot(dx, dy);
    const limit = TABLE.domeRadius - ball.r;
    if (dist <= limit || dist === 0) return;
    const nx = dx / dist;
    const ny = dy / dist;
    ball.x = TABLE.centreX + nx * limit;
    ball.y = TABLE.domeCentreY + ny * limit;
    const radial = ball.vx * nx + ball.vy * ny;
    if (radial > 0) {
      ball.vx -= nx * radial * (1 + WALL_BOUNCE);
      ball.vy -= ny * radial * (1 + WALL_BOUNCE);
    }
  }

  function stepBall(ball, dt, controls) {
    let events = 0;
    if (ball.onRamp) {
      ball.rampT += dt;
      const progress = Math.min(1, ball.rampT / RAMP.seconds);
      const angle = RAMP.enterAngle + (RAMP.exitAngle - RAMP.enterAngle) * progress;
      ball.x = RAMP.centre.x + RAMP.radius * Math.cos(angle);
      ball.y = RAMP.centre.y + RAMP.radius * Math.sin(angle);
      if (progress >= 1) {
        ball.onRamp = false;
        ball.vx = 0;
        ball.vy = 520;
      }
      return events;
    }

    ball.vy += GRAVITY * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    clampSpeed(ball);

    // The dome caps the top of the table; the walls take over below it.
    collideDome(ball);
    if (ball.y >= TABLE.domeCentreY) {
      if (ball.x < TABLE.left + ball.r) {
        ball.x = TABLE.left + ball.r;
        if (ball.vx < 0) ball.vx = -ball.vx * WALL_BOUNCE;
      } else if (ball.x > TABLE.right - ball.r) {
        ball.x = TABLE.right - ball.r;
        if (ball.vx > 0) ball.vx = -ball.vx * WALL_BOUNCE;
      }
    }
    // The plunger lane's divider and floor. A ball that falls back down the
    // lane (a weak launch, or one that wandered in from above) rests on the
    // plunger again and can be launched, never drains through the floor.
    if (ball.y > TABLE.laneDividerTopY && ball.y < TABLE.laneDividerBottomY + 40) {
      collideSegment(ball, TABLE.laneDividerX, TABLE.laneDividerTopY, TABLE.laneDividerX, TABLE.laneDividerBottomY, WALL_BOUNCE, 0, 0);
    }
    if (ball.x > TABLE.laneDividerX) {
      collideSegment(ball, TABLE.laneDividerX, TABLE.laneFloorY, TABLE.right, TABLE.laneFloorY, 0, 0, 0);
      if (ball.y >= TABLE.laneFloorY - ball.r && ball.vy >= 0) {
        ball.inLane = true;
        ball.y = TABLE.laneFloorY - ball.r;
        ball.vy = 0;
        ball.vx *= 0.9;
      }
    }
    // Return slopes that roll the ball onto the flippers.
    for (const slope of SLOPES) {
      collideSegment(ball, slope[0].x, slope[0].y, slope[1].x, slope[1].y, WALL_BOUNCE, 0, 0);
    }
    // Slingshots: a hit kicks the ball back into play.
    for (let index = 0; index < SLINGSHOTS.length; index += 1) {
      const sling = SLINGSHOTS[index];
      const face = sling.face;
      const third = sling.body[2];
      let nx = -(face[1].y - face[0].y);
      let ny = face[1].x - face[0].x;
      const len = Math.hypot(nx, ny);
      nx /= len;
      ny /= len;
      // The kicker faces away from the triangle's third corner.
      const midX = (face[0].x + face[1].x) / 2;
      const midY = (face[0].y + face[1].y) / 2;
      if (nx * (third.x - midX) + ny * (third.y - midY) > 0) {
        nx = -nx;
        ny = -ny;
      }
      if (collideSegment(ball, face[0].x, face[0].y, face[1].x, face[1].y, 0.4, nx * 430, ny * 430)) {
        addScore(SCORES.slingshot, ball.x, ball.y - 20);
        state.slingFlash[index] = 0.18;
        events |= EVENT_SLING;
      }
    }
    // Standup targets on the walls.
    for (let index = 0; index < TARGETS.length; index += 1) {
      const target = TARGETS[index];
      if (collideSegment(ball, target.from.x, target.from.y, target.to.x, target.to.y, 0.6, 0, 0)) {
        const letterIndex = target.letter === 'A' ? 3 : 4;
        addScore(SCORES.target, ball.x, ball.y - 20, target.letter);
        state.targetFlash[index] = 0.25;
        events |= EVENT_TARGET | lightLetter(letterIndex, ball.x, ball.y);
      }
    }
    // Lampion pop bumpers.
    for (let index = 0; index < BUMPERS.length; index += 1) {
      const bumper = BUMPERS[index];
      const dx = ball.x - bumper.x;
      const dy = ball.y - bumper.y;
      const dist = Math.hypot(dx, dy);
      const minDist = BUMPER_RADIUS + ball.r;
      if (dist < minDist && dist > 0) {
        const nx = dx / dist;
        const ny = dy / dist;
        ball.x = bumper.x + nx * minDist;
        ball.y = bumper.y + ny * minDist;
        const approaching = ball.vx * nx + ball.vy * ny;
        if (approaching < 0) {
          ball.vx -= nx * approaching * (1 + BUMPER_BOUNCE);
          ball.vy -= ny * approaching * (1 + BUMPER_BOUNCE);
        } else {
          ball.vx += nx * 260;
          ball.vy += ny * 260;
        }
        // A little sideways jitter so no two hits are ever identical.
        ball.vx += (random() - 0.5) * 60;
        clampSpeed(ball);
        state.combo += 1;
        state.comboTimer = RULES.comboWindowSeconds;
        state.multiplier = Math.min(RULES.maxMultiplier, 1 + Math.floor(state.combo / RULES.comboStepHits));
        addScore(SCORES.bumper, bumper.x, bumper.y - BUMPER_RADIUS - 12);
        state.bumperFlash[index] = 0.18;
        events |= EVENT_BUMPER;
      }
    }
    // Flippers.
    if (collideFlipper(ball, state.flipperLeft, FLIPPER.leftPivot, dt)) events |= EVENT_FLIPPER;
    if (collideFlipper(ball, state.flipperRight, FLIPPER.rightPivot, dt)) events |= EVENT_FLIPPER;
    // Rollover lanes at the top.
    for (let index = 0; index < ROLLOVERS.length; index += 1) {
      const lane = ROLLOVERS[index];
      const dist = Math.hypot(ball.x - lane.x, ball.y - lane.y);
      if (dist < lane.radius + ball.r) {
        if (state.rolloverArmed[index]) {
          state.rolloverArmed[index] = false;
          addScore(SCORES.rollover, lane.x, lane.y + 30, lane.letter);
          state.rolloverFlash[index] = 0.4;
          events |= EVENT_ROLLOVER;
          const letterIndex = index;
          events |= lightLetter(letterIndex, lane.x, lane.y);
          if (state.skillWindow > 0) {
            state.skillWindow = 0;
            addScore(SCORES.skillShot, lane.x, lane.y + 56, 'SKILL SHOT!');
            addMessage(TABLE.centreX, 320, 'SKILL SHOT!', '#06d6a0');
            events |= EVENT_SKILL;
          }
        }
      } else if (dist > lane.radius + ball.r + 14) {
        state.rolloverArmed[index] = true;
      }
    }
    // The loop ramp's mouth: a ball climbing the left wall rides the arc.
    {
      const mouth = RAMP.mouth;
      const dist = Math.hypot(ball.x - mouth.x, ball.y - mouth.y);
      if (dist < mouth.radius + ball.r && ball.vy < -100) {
        ball.onRamp = true;
        ball.rampT = 0;
        ball.vx = 0;
        ball.vy = 0;
        addScore(SCORES.ramp, 470, 200, 'RAMP!');
        state.rampFlash = 0.6;
        events |= EVENT_RAMP;
      }
    }
    return events;
  }

  /**
   * One fixed step. `controls` is { left, right, plungerHeld, plungerReleased }.
   * Two half-steps keep a fast ball from tunnelling through a flipper.
   */
  function step(dt, controls) {
    let events = 0;
    state.elapsed += dt;
    const sub = dt / 2;

    // Flippers snap up on a held key and fall back when it is let go.
    const leftTarget = controls.left ? LEFT_ACTIVE : LEFT_REST;
    const rightTarget = controls.right ? RIGHT_ACTIVE : RIGHT_REST;
    moveFlipper(state.flipperLeft, leftTarget, dt, controls.left);
    moveFlipper(state.flipperRight, rightTarget, dt, controls.right);

    // The plunger: hold to charge, release to launch.
    const laneBall = state.balls.find((ball) => ball.inLane);
    const plunger = state.plunger;
    if (laneBall) {
      if (controls.plungerHeld) {
        plunger.charging = true;
        plunger.power += (dt / PLUNGER.chargeSeconds) * plunger.dir;
        if (plunger.power >= 1) {
          plunger.power = 1;
          plunger.dir = -1;
        } else if (plunger.power <= 0) {
          plunger.power = 0;
          plunger.dir = 1;
        }
      }
      if (controls.plungerReleased) {
        const power = Math.max(0.08, plunger.power);
        laneBall.inLane = false;
        laneBall.vy = -(PLUNGER.minSpeed + (PLUNGER.maxSpeed - PLUNGER.minSpeed) * power);
        laneBall.vx = 0;
        plunger.charging = false;
        plunger.power = 0;
        plunger.dir = 1;
        state.skillWindow = RULES.skillShotSeconds;
        events |= EVENT_LAUNCH;
      }
    }

    // Timers.
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }
    if (state.skillWindow > 0) state.skillWindow -= dt;
    if (state.saveTimer > 0) state.saveTimer -= dt;
    for (let index = 0; index < state.bumperFlash.length; index += 1) {
      if (state.bumperFlash[index] > 0) state.bumperFlash[index] -= dt;
    }
    for (let index = 0; index < state.slingFlash.length; index += 1) {
      if (state.slingFlash[index] > 0) state.slingFlash[index] -= dt;
    }
    for (let index = 0; index < state.rolloverFlash.length; index += 1) {
      if (state.rolloverFlash[index] > 0) state.rolloverFlash[index] -= dt;
    }
    for (let index = 0; index < state.targetFlash.length; index += 1) {
      if (state.targetFlash[index] > 0) state.targetFlash[index] -= dt;
    }
    if (state.rampFlash > 0) state.rampFlash -= dt;
    for (let index = state.messages.length - 1; index >= 0; index -= 1) {
      const message = state.messages[index];
      message.ttl -= dt;
      message.y -= 34 * dt;
      if (message.ttl <= 0) state.messages.splice(index, 1);
    }

    for (let half = 0; half < 2; half += 1) {
      for (let index = 0; index < state.balls.length; index += 1) {
        events |= stepBall(state.balls[index], sub, controls);
      }
    }

    // The drain, checked after the ball has settled for the step.
    for (let index = state.balls.length - 1; index >= 0; index -= 1) {
      const ball = state.balls[index];
      if (!ball.inLane && !ball.onRamp && ball.y - ball.r > TABLE.drainY) {
        events |= drainBall(index);
        if (state.over) break;
      }
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    startGame,
    serveBall,
    step,
    // Staging helpers for the screenshot scenes: light every PASAR letter and
    // start multiball on a live table, exactly as a player lighting the last
    // letter would. The shot scenes use them; the game itself never calls them.
    stageMultiball() {
      state.lit = [true, true, true, true, true];
      startMultiball();
      state.lit = [false, false, false, false, false];
    },
  };
}

export { LETTERS, STEP };
