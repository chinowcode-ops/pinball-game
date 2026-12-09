// Keyboard and pointer input. Held keys flip the flippers and charge the
// plunger; one-shot presses (start, restart, pause, launch) are queued as bit
// flags and taken once by the loop, so a press between two frames is never
// lost and never counted twice. The mouse flips too: pressing the left half
// of the table flips left, the right half flips right.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const LEFT = new Set(['ArrowLeft', 'KeyZ']);
const RIGHT = new Set(['ArrowRight', 'KeyM', 'Slash']);
const PLUNGER = new Set(['Space']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);

export function createInput(target) {
  let left = false;
  let right = false;
  let plungerHeld = false;
  let plungerReleased = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (PLUNGER.has(event.code)) {
      if (!event.repeat) {
        plungerHeld = true;
        actions |= ACTION_CONFIRM;
      }
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (PLUNGER.has(event.code)) {
      plungerHeld = false;
      plungerReleased = true;
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    plungerHeld = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    if (x < 0.5) left = true;
    else right = true;
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointerup', (event) => {
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    if (x < 0.5) left = false;
    else right = false;
  });
  target.addEventListener('pointercancel', () => {
    left = false;
    right = false;
  });

  return {
    /** The flipper and plunger state the table steps on. */
    controls() {
      const taken = { left, right, plungerHeld, plungerReleased };
      plungerReleased = false;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
