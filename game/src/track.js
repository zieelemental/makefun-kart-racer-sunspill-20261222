// track.js — the Lantern Cove circuit: centreline spline, surface lookup,
// shortcut, boost pads, item-box rows and the pre-rendered static scenery.

import { TRACK_HALF_WIDTH, SHORTCUT_HALF_WIDTH, WORLD_W, WORLD_H, mulberry32, clamp } from './config.js';

// Control points of the closed loop, start/finish on the south straight.
const CONTROL = [
  [525, 1830], [1350, 1868], [2175, 1770], [2730, 1440], [2925, 930],
  [2625, 495], [2025, 375], [1620, 705], [1230, 495], [840, 323],
  [495, 578], [360, 1080], [398, 1530],
];

// The dirt shortcut chords across the northern S-bend (samples ~62%..74%).
export const SHORTCUT = { ax: 1935, ay: 428, bx: 1283, by: 525 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Dense centreline samples with tangent, normal, curvature and arc length.
export const SAMPLES = (() => {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < 36; j++) pts.push(catmullRom(p0, p1, p2, p3, j / 36));
  }
  const samples = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    const [px, py] = pts[(i - 1 + pts.length) % pts.length];
    const dx = nx - px, dy = ny - py, len = Math.hypot(dx, dy) || 1;
    return { x, y, tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len, curve: 0, dist: 0 };
  });
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
    a.dist = total;
    const c = samples[(i + 6) % samples.length];
    const cross = a.tx * c.ty - a.ty * c.tx;
    a.curve = clamp(Math.abs(cross) * 2.4, 0, 1); // 0 straight .. 1 hairpin
  }
  samples.totalLength = total;
  return samples;
})();
export const SAMPLE_COUNT = SAMPLES.length;
export const TRACK_LENGTH = SAMPLES.totalLength;

export const sampleAt = (i) => SAMPLES[((i % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];
export const START_INDEX = 8; // just past the first control point, on the straight

// Nearest centreline sample, searched in a window around the last known one.
export function nearestSample(x, y, hint = -1) {
  let best = 0, bestD = Infinity;
  const scan = (i) => {
    const s = sampleAt(i);
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; best = ((i % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT; }
  };
  if (hint >= 0) { for (let i = hint - 28; i <= hint + 48; i++) scan(i); }
  else { for (let i = 0; i < SAMPLE_COUNT; i++) scan(i); }
  return { index: best, dist: Math.sqrt(bestD) };
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

// 'asphalt' | 'dirt' (shortcut) | 'grass'
export function surfaceAt(x, y, centreDist) {
  if (centreDist <= TRACK_HALF_WIDTH) return 'asphalt';
  if (distToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by) <= SHORTCUT_HALF_WIDTH) return 'dirt';
  return 'grass';
}

// Boost pads: chevron strips on the racing surface (sample index + lateral).
export const BOOST_PADS = [0.10, 0.34, 0.565, 0.83].map((f) => {
  const s = sampleAt(Math.floor(f * SAMPLE_COUNT));
  return { x: s.x, y: s.y, angle: Math.atan2(s.ty, s.tx), r: 52 };
});

// Item boxes in rows of four across the track, five rows around the lap.
export function makeItemBoxes() {
  const boxes = [];
  for (const f of [0.055, 0.27, 0.47, 0.685, 0.90]) {
    const s = sampleAt(Math.floor(f * SAMPLE_COUNT));
    for (const lat of [-76, -25, 25, 76]) {
      boxes.push({ x: s.x + s.nx * lat, y: s.y + s.ny * lat, active: true, timer: 0, phase: boxes.length * 0.7 });
    }
  }
  return boxes;
}

// ---- static scenery, pre-rendered once to an offscreen canvas ----
export function renderStaticTrack() {
  const c = document.createElement('canvas');
  c.width = WORLD_W; c.height = WORLD_H;
  const g = c.getContext('2d');
  const rng = mulberry32(20261222);

  // Meadow base with mow stripes and warm patches.
  const grad = g.createLinearGradient(0, 0, WORLD_W, WORLD_H);
  grad.addColorStop(0, '#57b84e'); grad.addColorStop(0.55, '#46a843'); grad.addColorStop(1, '#3d9c46');
  g.fillStyle = grad; g.fillRect(0, 0, WORLD_W, WORLD_H);
  g.save(); g.globalAlpha = 0.10; g.fillStyle = '#ffffff';
  for (let x = -WORLD_H; x < WORLD_W; x += 170) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 85, 0); g.lineTo(x + 85 + WORLD_H * 0.35, WORLD_H); g.lineTo(x + WORLD_H * 0.35, WORLD_H); g.fill();
  }
  g.restore();
  for (let i = 0; i < 260; i++) { // grass speckle
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,200,0.13)' : 'rgba(20,90,30,0.16)';
    g.beginPath(); g.ellipse(rng() * WORLD_W, rng() * WORLD_H, 6 + rng() * 26, 4 + rng() * 14, rng() * 3, 0, 7); g.fill();
  }

  const clearOfTrack = (x, y, pad) => {
    const { dist } = nearestSample(x, y);
    return dist > TRACK_HALF_WIDTH + pad &&
      distToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by) > SHORTCUT_HALF_WIDTH + pad;
  };

  // Infield pond with a sandy rim.
  const pond = { x: 1680, y: 1245, rx: 450, ry: 262 };
  g.fillStyle = '#e8d28a'; g.beginPath(); g.ellipse(pond.x, pond.y, pond.rx + 22, pond.ry + 18, -0.15, 0, 7); g.fill();
  const water = g.createRadialGradient(pond.x - 80, pond.y - 60, 40, pond.x, pond.y, pond.rx);
  water.addColorStop(0, '#5fd4e8'); water.addColorStop(1, '#1d8fc4');
  g.fillStyle = water; g.beginPath(); g.ellipse(pond.x, pond.y, pond.rx, pond.ry, -0.15, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 4;
  for (let i = 0; i < 7; i++) {
    g.beginPath();
    g.ellipse(pond.x + (rng() - 0.5) * 380, pond.y + (rng() - 0.5) * 200, 26 + rng() * 46, 8 + rng() * 10, 0, 0.3, 2.6);
    g.stroke();
  }

  // Dirt shortcut under the asphalt edges.
  g.lineCap = 'round';
  g.strokeStyle = '#a97c46'; g.lineWidth = SHORTCUT_HALF_WIDTH * 2 + 14;
  g.beginPath(); g.moveTo(SHORTCUT.ax, SHORTCUT.ay); g.lineTo(SHORTCUT.bx, SHORTCUT.by); g.stroke();
  g.strokeStyle = '#c49a5e'; g.lineWidth = SHORTCUT_HALF_WIDTH * 2 - 8;
  g.beginPath(); g.moveTo(SHORTCUT.ax, SHORTCUT.ay); g.lineTo(SHORTCUT.bx, SHORTCUT.by); g.stroke();
  for (let i = 0; i < 90; i++) {
    const t = rng();
    g.fillStyle = rng() > 0.5 ? 'rgba(120,80,40,0.35)' : 'rgba(255,235,190,0.4)';
    g.beginPath();
    g.arc(SHORTCUT.ax + (SHORTCUT.bx - SHORTCUT.ax) * t + (rng() - 0.5) * 84,
          SHORTCUT.ay + (SHORTCUT.by - SHORTCUT.ay) * t + (rng() - 0.5) * 84, 2 + rng() * 5, 0, 7);
    g.fill();
  }

  const traceCentre = () => {
    g.beginPath();
    SAMPLES.forEach((s, i) => (i === 0 ? g.moveTo(s.x, s.y) : g.lineTo(s.x, s.y)));
    g.closePath();
  };
  // Kerbs: alternating red/white dashes just outside the asphalt.
  for (const side of [-1, 1]) {
    for (let i = 0; i < SAMPLE_COUNT; i += 4) {
      const a = sampleAt(i), b = sampleAt(i + 4);
      g.strokeStyle = (i / 4) % 2 === 0 ? '#e63946' : '#f8f9fa';
      g.lineWidth = 17;
      g.beginPath();
      g.moveTo(a.x + a.nx * side * (TRACK_HALF_WIDTH + 7), a.y + a.ny * side * (TRACK_HALF_WIDTH + 7));
      g.lineTo(b.x + b.nx * side * (TRACK_HALF_WIDTH + 7), b.y + b.ny * side * (TRACK_HALF_WIDTH + 7));
      g.stroke();
    }
  }
  // Asphalt with a soft centre wear band and crisp white edges.
  traceCentre(); g.strokeStyle = '#3b4048'; g.lineWidth = TRACK_HALF_WIDTH * 2; g.stroke();
  traceCentre(); g.strokeStyle = '#454b55'; g.lineWidth = TRACK_HALF_WIDTH * 2 - 26; g.stroke();
  traceCentre(); g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 64; g.stroke();
  for (const side of [-1, 1]) {
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.beginPath();
    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const s = sampleAt(i);
      const x = s.x + s.nx * side * (TRACK_HALF_WIDTH - 4), y = s.y + s.ny * side * (TRACK_HALF_WIDTH - 4);
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();
  }
  // Dashed centre line.
  g.strokeStyle = 'rgba(255,230,140,0.75)'; g.lineWidth = 5; g.setLineDash([26, 30]);
  traceCentre(); g.stroke(); g.setLineDash([]);

  // Start/finish chequer band + painted grid slots behind it.
  const start = sampleAt(START_INDEX);
  g.save();
  g.translate(start.x, start.y); g.rotate(Math.atan2(start.ty, start.tx));
  for (let r = 0; r < 4; r++) for (let col = 0; col < 12; col++) {
    g.fillStyle = (r + col) % 2 ? '#14161a' : '#ffffff';
    g.fillRect(-14 + r * 7, -TRACK_HALF_WIDTH + col * (TRACK_HALF_WIDTH * 2 / 12), 7, TRACK_HALF_WIDTH * 2 / 12);
  }
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 4;
  for (let row = 0; row < 4; row++) for (const lat of [-50, 50]) {
    g.strokeRect(-94 - row * 86, lat - 32, 64, 64);
  }
  g.restore();

  // Boost pads: glowing chevrons.
  for (const pad of BOOST_PADS) {
    g.save(); g.translate(pad.x, pad.y); g.rotate(pad.angle);
    g.fillStyle = 'rgba(255,140,0,0.30)'; g.fillRect(-46, -62, 92, 124);
    g.fillStyle = '#ffb703';
    for (const off of [-30, 2, 34]) {
      g.beginPath();
      g.moveTo(off - 14, -48); g.lineTo(off + 16, 0); g.lineTo(off - 14, 48);
      g.lineTo(off - 26, 48); g.lineTo(off + 2, 0); g.lineTo(off - 26, -48);
      g.closePath(); g.fill();
    }
    g.restore();
  }

  // Trees, lanterns, flowers and rocks — never on the racing surface.
  const scatter = (count, draw) => {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 40) {
      const x = 50 + rng() * (WORLD_W - 100), y = 50 + rng() * (WORLD_H - 100);
      if (!clearOfTrack(x, y, 34)) continue;
      if (Math.hypot((x - pond.x) / pond.rx, (y - pond.y) / pond.ry) < 1.25) continue;
      draw(x, y); placed++;
    }
  };
  scatter(190, (x, y) => { // round canopy trees with a trunk shadow
    const r = 20 + rng() * 24;
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.ellipse(x + 7, y + 10, r, r * 0.72, 0, 0, 7); g.fill();
    g.fillStyle = '#7a4a21'; g.fillRect(x - 4, y - 2, 8, 16);
    const greens = ['#2e7d32', '#388e3c', '#43a047', '#66bb4a'];
    for (let i = 0; i < 4; i++) {
      g.fillStyle = greens[Math.floor(rng() * greens.length)];
      g.beginPath(); g.arc(x + (rng() - 0.5) * r, y - 8 + (rng() - 0.5) * r * 0.7, r * (0.55 + rng() * 0.3), 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.20)';
    g.beginPath(); g.arc(x - r * 0.3, y - r * 0.45, r * 0.34, 0, 7); g.fill();
  });
  scatter(70, (x, y) => { // paper lanterns on poles, the cove's signature
    g.strokeStyle = '#5d4037'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, y + 16); g.lineTo(x, y - 20); g.stroke();
    const cols = ['#ff5964', '#ffb703', '#4cc9f0', '#ff8fab'];
    g.fillStyle = cols[Math.floor(rng() * cols.length)];
    g.beginPath(); g.ellipse(x, y - 30, 13, 16, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(x, y - 30, 13, 16, 0, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(x - 13, y - 30); g.lineTo(x + 13, y - 30); g.stroke();
  });
  scatter(360, (x, y) => { // flower dots
    const cols = ['#ffffff', '#ffd93d', '#ff8fab', '#c77dff'];
    g.fillStyle = cols[Math.floor(rng() * cols.length)];
    g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill();
  });
  scatter(26, (x, y) => { // rocks
    g.fillStyle = '#9aa3ad';
    g.beginPath(); g.ellipse(x, y, 12 + rng() * 16, 9 + rng() * 10, rng() * 3, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.ellipse(x - 5, y - 4, 7, 4, -0.4, 0, 7); g.fill();
  });
  // Grandstand + banners by the start straight.
  const gs = sampleAt(START_INDEX + 44);
  const gx = gs.x - gs.nx * (TRACK_HALF_WIDTH + 88), gy = gs.y - gs.ny * (TRACK_HALF_WIDTH + 88);
  g.save(); g.translate(gx, gy); g.rotate(Math.atan2(gs.ty, gs.tx));
  g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(-148, -44, 310, 104);
  g.fillStyle = '#f1fa8c'; g.fillRect(-155, -52, 310, 100);
  const crowd = ['#ff5964', '#4cc9f0', '#ffd93d', '#6bf178', '#ff8fab', '#ffffff'];
  for (let i = 0; i < 340; i++) {
    g.fillStyle = crowd[Math.floor(rng() * crowd.length)];
    g.beginPath(); g.arc(-145 + rng() * 290, -42 + rng() * 80, 4.6, 0, 7); g.fill();
  }
  g.fillStyle = '#e63946'; g.fillRect(-165, -78, 330, 30);
  g.fillStyle = '#ffffff'; g.font = 'bold 21px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('LANTERN COVE GRAND PRIX', 0, -62);
  g.restore();
  return c;
}
