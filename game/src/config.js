// Pinball Pasar Malam — every tuning number, colour and table measurement in one
// place. The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size. The table itself is the
// tall playfield in the middle (x 330..950); the side panels hold the score on the
// left and the how-to-play on the right.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const BALL = { radius: 11, maxSpeed: 1500 };

export const TABLE = {
  // Playfield walls and the dome that caps it.
  left: 330,
  right: 950,
  centreX: 640,
  domeCentreY: 360,
  domeRadius: 310,
  floorY: 700,
  // The plunger lane on the right, split from the playfield by a divider. The
  // divider stops at y=260: above it the dome's curve is free to bend a
  // launched ball left over the top — a divider reaching higher would pinch
  // the ball between the dome and the divider and trap it in the lane.
  laneDividerX: 895,
  laneDividerTopY: 260,
  laneDividerBottomY: 560,
  laneFloorY: 662,
  // Ball rest spot in the lane, on the plunger plate.
  laneBallX: 922,
  laneBallY: 651,
  // A ball whose centre falls below this line is in the drain.
  drainY: 696,
};

export const FLIPPER = {
  length: 85,
  restDegrees: 30,
  activeDegrees: -26,
  // How fast the flipper snaps up, radians per second.
  snapSpeed: 30,
  // How fast it falls back, radians per second.
  returnSpeed: 14,
  leftPivot: { x: 545, y: 625 },
  rightPivot: { x: 735, y: 625 },
};

export const GRAVITY = 1500;
export const WALL_BOUNCE = 0.45;
export const BUMPER_BOUNCE = 1.12;
export const BUMPER_RADIUS = 40;

export const BUMPERS = [
  { x: 545, y: 275, name: 'lampion kiri' },
  { x: 800, y: 200, name: 'lampion kanan' },
  { x: 660, y: 225, name: 'lampion tengah' },
];

export const SLINGSHOTS = [
  // Each slingshot is a triangle; `face` is the kicker edge the ball hits.
  { face: [{ x: 505, y: 505 }, { x: 565, y: 555 }], body: [{ x: 505, y: 505 }, { x: 565, y: 555 }, { x: 505, y: 585 }] },
  { face: [{ x: 775, y: 505 }, { x: 715, y: 555 }], body: [{ x: 775, y: 505 }, { x: 715, y: 555 }, { x: 775, y: 585 }] },
];

// Return slopes that roll a falling ball from the side walls onto the flippers.
// Each slope ends exactly at its flipper's pivot: a slope stopping short of
// the pivot leaves a pocket where a ball can balance forever, never draining.
export const SLOPES = [
  [{ x: 330, y: 545 }, { x: 545, y: 625 }],
  [{ x: 895, y: 560 }, { x: 735, y: 625 }],
];

// Rollover lanes at the top of the dome: lighting P, A and S.
export const ROLLOVERS = [
  { x: 500, y: 130, letter: 'P', radius: 16 },
  { x: 640, y: 105, letter: 'A', radius: 16 },
  { x: 780, y: 130, letter: 'S', radius: 16 },
];

// Standup targets on the walls: lighting the second A and the R.
export const TARGETS = [
  { from: { x: 392, y: 370 }, to: { x: 392, y: 415 }, letter: 'A', side: 'left' },
  { from: { x: 888, y: 370 }, to: { x: 888, y: 415 }, letter: 'R', side: 'right' },
];

// The loop ramp on the left: a ball that climbs the left wall into the mouth rides
// the arc over the top and drops out on the right side.
export const RAMP = {
  centre: { x: 470, y: 380 },
  radius: 150,
  // Angles in radians, measured with y down: the ball enters at 180 deg (left)
  // and rides over the top (270 deg) to 360 deg (right).
  enterAngle: Math.PI,
  exitAngle: Math.PI * 2,
  mouth: { x: 330, y: 360, radius: 30 },
  seconds: 0.7,
};

export const PLUNGER = {
  // Seconds to charge from empty to full; the power then ping-pongs.
  chargeSeconds: 1.1,
  minSpeed: 560,
  maxSpeed: 1520,
};

export const SCORES = {
  bumper: 100,
  slingshot: 50,
  rollover: 150,
  target: 200,
  ramp: 500,
  skillShot: 1000,
  multiballBonus: 250,
};

export const RULES = {
  ballsPerGame: 3,
  // Seconds after a serve during which a drain hands the ball back.
  ballSaveSeconds: 6,
  // Bumper hits inside this window build the combo.
  comboWindowSeconds: 2.5,
  // One combo step every 4 bumper hits, up to this multiplier.
  comboStepHits: 4,
  maxMultiplier: 5,
  // Seconds after launch in which a top rollover pays the skill shot.
  skillShotSeconds: 4,
};

export const LETTERS = ['P', 'A', 'S', 'A', 'R'];

/** The four screens the game moves between. */
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export const PALETTE = {
  backdrop: '#0d0a1e',
  nightTop: '#171238',
  nightBottom: '#241040',
  panel: '#1c1440',
  panelEdge: '#3d2a6e',
  playfield: '#12263f',
  playfieldEdge: '#0a1626',
  rail: '#e8b64c',
  railDark: '#9a7422',
  wall: '#f2c94c',
  text: '#fdf6e3',
  muted: '#b9a8e8',
  gold: '#f2c94c',
  red: '#ef476f',
  pink: '#ff7bac',
  green: '#06d6a0',
  blue: '#4cc9f0',
  orange: '#ff9f1c',
  flipper: '#ffd166',
  flipperEdge: '#c98f1b',
  ball: '#f4f6fb',
  drain: '#05030c',
  sling: '#ef476f',
  target: '#06d6a0',
  ramp: '#ffd166',
  lampion: '#ff5d5d',
  lampionGlow: '#ffb703',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'pinball-pasar-malam.best';
