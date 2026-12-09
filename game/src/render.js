// Drawing only: the table's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Everything is drawn with canvas shapes and text —
// no images, no network. The table sits in the middle; the left panel shows the
// score and the PASAR letters, the right panel the how-to-play.
import { BALL, BUMPER_RADIUS, BUMPERS, FIELD, FLIPPER, FONT, LETTERS, PALETTE, RAMP, ROLLOVERS, SLOPES, SLINGSHOTS, TABLE, TARGETS } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './config.js';

const LIFE_GAP = 8;
const PANEL_WIDTH = 600;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Skor ');
  const bestLabel = cachedLabel('Terbaik ');
  const finalLabel = cachedLabel('Skor akhir ');
  const multiplierLabel = cachedLabel('x');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.fillText(value, x, y);
  }

  function circle(x, y, radius, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  function segment(ax, ay, bx, by, width, color) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(ax, ay);
    context.lineTo(bx, by);
    context.stroke();
  }

  function drawBackdrop() {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.nightTop);
    gradient.addColorStop(1, PALETTE.nightBottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stars.
    context.fillStyle = 'rgba(255,255,255,0.7)';
    const stars = [[40, 60], [120, 130], [210, 50], [290, 110], [1010, 70], [1100, 140], [1200, 60], [1250, 180], [60, 300], [1240, 320]];
    for (const [x, y] of stars) context.fillRect(x, y, 2, 2);
    // A string of night-market lights across the top.
    for (let index = 0; index < 26; index += 1) {
      const x = 20 + index * 48;
      const y = 26 + Math.sin(index * 0.9) * 8;
      circle(x, y, 5, ['#ff5d5d', '#ffd166', '#06d6a0', '#4cc9f0'][index % 4]);
    }
  }

  function drawLeftPanel(state, best) {
    context.textBaseline = 'top';
    text('PINBALL', 30, 58, 46, PALETTE.gold, 'left', 'bold ');
    text('PASAR MALAM', 30, 108, 30, PALETTE.pink, 'left', 'bold ');
    text('Lampion, gerobak & kembang api', 30, 148, 16, PALETTE.muted, 'left');
    context.fillStyle = PALETTE.panel;
    context.fillRect(24, 190, 282, 150);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(24, 190, 282, 150);
    text('SKOR', 44, 206, 18, PALETTE.muted, 'left');
    text(scoreLabel(state.score), 44, 228, 52, PALETTE.text, 'left', 'bold ');
    text(bestLabel(best), 44, 292, 20, PALETTE.muted, 'left');
    // Balls left, as little balls.
    text('BOLA', 44, 366, 18, PALETTE.muted, 'left');
    for (let index = 0; index < 3; index += 1) {
      circle(58 + index * 34, 410, 11, index < state.ballsLeft ? PALETTE.ball : '#3a2f5e');
      if (index < state.ballsLeft) {
        circle(54 + index * 34, 406, 3, '#ffffff');
      }
    }
    text(`Pengali  ${multiplierLabel(state.multiplier)}`, 44, 444, 22, state.multiplier > 1 ? PALETTE.green : PALETTE.muted, 'left', 'bold ');
    // The PASAR letters: lit ones glow, the rest are dim outlines.
    text('Nyalakan PASAR = MULTIBALL', 44, 492, 17, PALETTE.muted, 'left');
    for (let index = 0; index < LETTERS.length; index += 1) {
      const x = 52 + index * 48;
      const y = 516;
      context.fillStyle = state.lit[index] ? PALETTE.gold : '#2a2050';
      context.beginPath();
      context.arc(x + 18, y + 18, 20, 0, Math.PI * 2);
      context.fill();
      if (state.lit[index]) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 2;
        context.stroke();
      }
      context.textBaseline = 'middle';
      text(LETTERS[index], x + 18, y + 18, 22, state.lit[index] ? '#241040' : PALETTE.muted, 'center', 'bold ');
      context.textBaseline = 'top';
    }
    if (state.saveTimer > 0) text('BALL SAVE aktif!', 44, 570, 18, PALETTE.green, 'left', 'bold ');
    if (state.multiball) text('MULTIBALL!', 44, 598, 24, PALETTE.green, 'left', 'bold ');
  }

  function drawRightPanel() {
    context.textBaseline = 'top';
    text('CARA MAIN', 1000, 58, 26, PALETTE.gold, 'left', 'bold ');
    const lines = [
      'Z / ←  flipper kiri',
      'M atau / / →  flipper kanan',
      'Tahan SPASI: tarik peluncur',
      'Lepas SPASI: luncurkan bola',
      'Klik kiri / kanan: flipper',
      'P: jeda      R: main lagi',
    ];
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], 1000, 100 + index * 28, 17, PALETTE.text, 'left');
    }
    text('POIN', 1000, 292, 26, PALETTE.gold, 'left', 'bold ');
    const points = [
      ['Lampion bumper', '100'],
      ['Slingshot', '50'],
      ['Rollover P / A / S', '150'],
      ['Target A / R', '200'],
      ['Ramp putaran', '500'],
      ['Skill shot', '1000'],
    ];
    for (let index = 0; index < points.length; index += 1) {
      text(points[index][0], 1000, 332 + index * 28, 17, PALETTE.muted, 'left');
      text(points[index][1], 1250, 332 + index * 28, 17, PALETTE.gold, 'right', 'bold ');
    }
    text('Nyalakan semua huruf', 1000, 520, 17, PALETTE.muted, 'left');
    text('PASAR untuk MULTIBALL.', 1000, 544, 17, PALETTE.muted, 'left');
    text('Tahan bola dengan flipper,', 1000, 580, 17, PALETTE.muted, 'left');
    text('jangan sampai masuk drain!', 1000, 604, 17, PALETTE.muted, 'left');
  }

  function drawTable(state) {
    // Playfield.
    context.fillStyle = PALETTE.playfield;
    context.beginPath();
    context.moveTo(TABLE.left, TABLE.floorY);
    context.lineTo(TABLE.left, TABLE.domeCentreY);
    context.arc(TABLE.centreX, TABLE.domeCentreY, TABLE.domeRadius, Math.PI, 0);
    context.lineTo(TABLE.right, TABLE.floorY);
    context.closePath();
    context.fill();
    // Faint batik dots on the playfield.
    context.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 120; y < 640; y += 56) {
      for (let x = 380; x < 920; x += 56) {
        context.beginPath();
        context.arc(x, y, 3, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Gold rails: the dome and the side walls.
    context.strokeStyle = PALETTE.rail;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(TABLE.left, TABLE.floorY);
    context.lineTo(TABLE.left, TABLE.domeCentreY);
    context.arc(TABLE.centreX, TABLE.domeCentreY, TABLE.domeRadius, Math.PI, 0);
    context.lineTo(TABLE.right, TABLE.floorY);
    context.stroke();
    // The plunger lane divider.
    segment(TABLE.laneDividerX, TABLE.laneDividerTopY, TABLE.laneDividerX, TABLE.laneDividerBottomY, 5, PALETTE.rail);
    // The lane floor.
    segment(TABLE.laneDividerX, TABLE.laneFloorY, TABLE.right, TABLE.laneFloorY, 5, PALETTE.railDark);
    // Return slopes.
    for (const slope of SLOPES) {
      segment(slope[0].x, slope[0].y, slope[1].x, slope[1].y, 5, PALETTE.rail);
    }
    // The drain: a dark pit between the flippers, with hazard stripes.
    context.fillStyle = PALETTE.drain;
    context.beginPath();
    context.moveTo(612, 668);
    context.lineTo(668, 668);
    context.lineTo(668, 700);
    context.lineTo(612, 700);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.red;
    for (let index = 0; index < 3; index += 1) {
      context.fillRect(614 + index * 18, 672, 8, 8);
    }
    text('DRAIN', 640, 690, 13, PALETTE.red, 'center', 'bold ');
    // The loop ramp: a gold arc rail on the left, with its mouth.
    context.strokeStyle = state.rampFlash > 0 ? '#ffffff' : PALETTE.ramp;
    context.lineWidth = 6;
    context.beginPath();
    context.arc(RAMP.centre.x, RAMP.centre.y, RAMP.radius, RAMP.enterAngle, RAMP.exitAngle);
    context.stroke();
    context.strokeStyle = PALETTE.railDark;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(RAMP.centre.x, RAMP.centre.y, RAMP.radius - 16, RAMP.enterAngle, RAMP.exitAngle);
    context.stroke();
    text('RAMP', 470, 196, 16, PALETTE.ramp, 'center', 'bold ');
    // Rollover lanes at the top.
    for (let index = 0; index < ROLLOVERS.length; index += 1) {
      const lane = ROLLOVERS[index];
      const lit = state.lit[index] || state.rolloverFlash[index] > 0;
      circle(lane.x, lane.y, lane.radius, lit ? PALETTE.gold : '#2a2050');
      context.strokeStyle = lit ? '#ffffff' : PALETTE.panelEdge;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(lane.x, lane.y, lane.radius, 0, Math.PI * 2);
      context.stroke();
      context.textBaseline = 'middle';
      text(lane.letter, lane.x, lane.y, 16, lit ? '#241040' : PALETTE.muted, 'center', 'bold ');
      context.textBaseline = 'top';
    }
    // Standup targets on the walls.
    for (let index = 0; index < TARGETS.length; index += 1) {
      const target = TARGETS[index];
      const lit = state.lit[target.letter === 'A' ? 3 : 4] || state.targetFlash[index] > 0;
      context.fillStyle = lit ? PALETTE.target : '#123f31';
      const midX = (target.from.x + target.to.x) / 2;
      const midY = (target.from.y + target.to.y) / 2;
      context.fillRect(midX - 12, midY - 24, 24, 48);
      context.strokeStyle = PALETTE.target;
      context.lineWidth = 2;
      context.strokeRect(midX - 12, midY - 24, 24, 48);
      context.textBaseline = 'middle';
      text(target.letter, midX, midY, 18, lit ? '#06231a' : PALETTE.muted, 'center', 'bold ');
      context.textBaseline = 'top';
    }
    // Slingshots.
    for (let index = 0; index < SLINGSHOTS.length; index += 1) {
      const sling = SLINGSHOTS[index];
      context.fillStyle = state.slingFlash[index] > 0 ? '#ffffff' : PALETTE.sling;
      context.beginPath();
      context.moveTo(sling.body[0].x, sling.body[0].y);
      context.lineTo(sling.body[1].x, sling.body[1].y);
      context.lineTo(sling.body[2].x, sling.body[2].y);
      context.closePath();
      context.fill();
    }
    // Lampion pop bumpers, glowing while they flash.
    for (let index = 0; index < BUMPERS.length; index += 1) {
      const bumper = BUMPERS[index];
      if (state.bumperFlash[index] > 0) {
        const glow = context.createRadialGradient(bumper.x, bumper.y, 4, bumper.x, bumper.y, 76);
        glow.addColorStop(0, 'rgba(255,183,3,0.55)');
        glow.addColorStop(1, 'rgba(255,183,3,0)');
        context.fillStyle = glow;
        context.beginPath();
        context.arc(bumper.x, bumper.y, 76, 0, Math.PI * 2);
        context.fill();
      }
      circle(bumper.x, bumper.y, BUMPER_RADIUS, PALETTE.lampion);
      circle(bumper.x, bumper.y, BUMPER_RADIUS - 8, state.bumperFlash[index] > 0 ? '#ffe066' : '#d63c3c');
      circle(bumper.x, bumper.y, 14, '#ffd166');
      circle(bumper.x - 9, bumper.y - 9, 5, 'rgba(255,255,255,0.8)');
    }
    // The plunger: a spring and a handle in the lane.
    const plunger = state.plunger;
    const laneBall = state.balls.find((ball) => ball.inLane);
    segment(922, 668, 922, 692, 8, '#8d7bb8');
    context.fillStyle = '#e8b64c';
    context.fillRect(906, 690, 32, 8);
    if (laneBall) {
      const pull = plunger.charging ? plunger.power * 26 : 0;
      context.fillStyle = '#c98f1b';
      context.fillRect(914, 668 + pull, 16, 10);
      if (plunger.charging) {
        text('TAHAN... LEPAS!', 922, 640 - pull, 15, PALETTE.gold, 'center', 'bold ');
      } else {
        text('TAHAN SPASI', 922, 620, 14, PALETTE.muted, 'center', 'bold ');
      }
    }
    // Flippers.
    drawFlipper(state.flipperLeft, FLIPPER.leftPivot);
    drawFlipper(state.flipperRight, FLIPPER.rightPivot);
    // The balls.
    for (const ball of state.balls) {
      const gradient = context.createRadialGradient(ball.x - 4, ball.y - 4, 2, ball.x, ball.y, ball.r + 2);
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.6, PALETTE.ball);
      gradient.addColorStop(1, '#9aa5c0');
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      context.fill();
    }
    // Floating score messages.
    context.textBaseline = 'alphabetic';
    for (const message of state.messages) {
      context.globalAlpha = Math.max(0, Math.min(1, message.ttl));
      text(message.text, message.x, message.y, 20, message.color, 'center', 'bold ');
    }
    context.globalAlpha = 1;
  }

  function drawFlipper(flipper, pivot) {
    const tipX = pivot.x + FLIPPER.length * Math.cos(flipper.angle);
    const tipY = pivot.y + FLIPPER.length * Math.sin(flipper.angle);
    segment(pivot.x, pivot.y, tipX, tipY, 18, PALETTE.flipperEdge);
    segment(pivot.x, pivot.y, tipX, tipY, 12, PALETTE.flipper);
    circle(pivot.x, pivot.y, 9, PALETTE.flipperEdge);
    circle(tipX, tipY, 6, PALETTE.flipper);
  }

  function drawPanel(title, lines, prompt) {
    const height = 150 + lines.length * 36;
    const x = (FIELD.width - PANEL_WIDTH) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(13,10,30,0.88)';
    context.fillRect(x, y, PANEL_WIDTH, height);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL_WIDTH, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 74, 46, PALETTE.gold, 'center', 'bold ');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 128 + index * 36, 22, PALETTE.text, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 22, PALETTE.pink, 'center', 'bold ');
  }

  /** Paint one frame: the night, the panels, the table, then a panel for the screen. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackdrop();
    drawTable(state);
    drawLeftPanel(state, best);
    drawRightPanel();
    if (screen === SCREEN_TITLE) {
      drawPanel('PINBALL PASAR MALAM', [
        'Luncurkan bola, jaga dengan flipper,',
        'pukul lampion & ramp, nyalakan PASAR',
        'untuk MULTIBALL. Jangan sampai drain!',
        '',
        best > 0 ? bestLabel(best) : 'Belum ada skor terbaik — jadilah yang pertama!',
      ], 'Tekan SPASI atau klik untuk mulai');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Jeda', ['Bola menunggu di meja.'], 'Tekan P untuk lanjut');
    } else if (screen === SCREEN_OVER) {
      drawPanel('Permainan selesai', [
        finalLabel(state.score),
        bestLabel(best),
        state.score >= best && state.score > 0 ? 'Skor terbaik baru!' : 'Coba lagi — PASAR menantimu.',
      ], 'Tekan R atau klik untuk main lagi');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
