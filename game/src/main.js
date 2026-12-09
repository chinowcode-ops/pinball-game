// Boot and the one loop: input is read every frame, the table advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and game over. Sounds are synthesised on the events the table reports.
//
// ?seed=N fixes the random pattern. ?shot=action|play|multi|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTable, EVENT_BUMPER, EVENT_DRAIN, EVENT_FLIPPER, EVENT_LAUNCH, EVENT_MULTIBALL, EVENT_OVER, EVENT_RAMP, EVENT_ROLLOVER, EVENT_SAVE, EVENT_SKILL, EVENT_SLING, EVENT_TARGET } from './table.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createSound } from './sound.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const table = createTable(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, table);
  let painted = 0;
  function paint() {
    renderer.draw(table.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const sound = createSound();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    table.startGame();
    // A Space tap that started the game must not also launch the ball weakly.
    input.controls();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Main. Tahan SPASI untuk meluncurkan bola.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (table.state.score > best) {
      best = table.state.score;
      saveBest(best);
    }
    sound.over();
    announce(`Permainan selesai. Skor ${table.state.score}. Terbaik ${best}.`);
  }

  function playEvents(events) {
    if (events & EVENT_BUMPER) sound.bumper();
    if (events & EVENT_SLING) sound.sling();
    if (events & EVENT_ROLLOVER) sound.rollover();
    if (events & EVENT_TARGET) sound.target();
    if (events & EVENT_RAMP) sound.ramp();
    if (events & EVENT_LAUNCH) sound.launch();
    if (events & EVENT_MULTIBALL) sound.multiball();
    if (events & EVENT_SKILL) sound.skill();
    if (events & EVENT_SAVE) sound.save();
    if (events & EVENT_DRAIN) sound.drain();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && screen === SCREEN_OVER) startGame();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      sound.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Main.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const events = table.step(STEP, input.controls());
    playEvents(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_DRAIN) announce(`Bola hilang. Sisa ${table.state.ballsLeft} bola. Skor ${table.state.score}.`);
    else if (events & EVENT_MULTIBALL) announce(`Multiball! Skor ${table.state.score}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(table.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the ball drain unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    }
  });

  announce('Pinball Pasar Malam. Tekan SPASI atau klik untuk mulai.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
