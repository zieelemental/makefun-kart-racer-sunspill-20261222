// hud.js — everything drawn over the world: lap counter, position and
// standings, item slot, minimap, speedometer, countdown lights, banners,
// and the title / pause / results screens with mouse-clickable buttons.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, TOTAL_LAPS, ITEMS, ITEM_KEYS, formatTime, ordinal, clamp } from './config.js';
import { SAMPLES } from './track.js';
import { roundRect, drawStar } from './render.js';
import { speedOf } from './karts.js';

function panel(g, x, y, w, h, alpha = 0.62) {
  g.fillStyle = `rgba(10,20,32,${alpha})`;
  roundRect(g, x, y, w, h, 14); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
  roundRect(g, x, y, w, h, 14); g.stroke();
}

function text(g, str, x, y, size, { color = '#ffffff', align = 'left', weight = 800 } = {}) {
  g.font = `${weight} ${size}px system-ui, sans-serif`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.lineWidth = Math.max(3, size / 7);
  g.strokeStyle = 'rgba(8,16,26,0.75)';
  g.strokeText(str, x, y);
  g.fillStyle = color;
  g.fillText(str, x, y);
}

export function drawButton(g, input, id, x, y, w, h, label, { size = 22, fill = '#ff5964' } = {}) {
  input.buttons.push({ id, x, y, w, h });
  const hover = input.hoveredButton() === id;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
  g.fillStyle = hover ? lighten(fill) : fill;
  roundRect(g, x, y, w, h, h / 2); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
  roundRect(g, x, y, w, h, h / 2); g.stroke();
  text(g, label, x + w / 2, y + h / 2 + 1, size, { align: 'center' });
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + 36), gg = Math.min(255, ((n >> 8) & 255) + 36), b = Math.min(255, (n & 255) + 36);
  return `rgb(${r},${gg},${b})`;
}

export function drawHud(g, state, input, time) {
  const p = state.player;

  // Lap counter + race clock, top-left.
  panel(g, 18, 16, 252, 104);
  text(g, `LAP ${Math.min(p.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 36, 50, 44, { color: '#ffd93d' });
  text(g, formatTime(state.raceTime), 38, 92, 25);
  if (p.bestLap) text(g, `BEST ${formatTime(p.bestLap)}`, 158, 92, 19, { color: '#9be7ff' });

  // Position + live standings, top-right.
  panel(g, VIEW_W - 236, 16, 218, 262);
  text(g, ordinal(p.place), VIEW_W - 218, 52, 46, { color: p.place === 1 ? '#ffd93d' : '#ffffff' });
  text(g, 'of 8', VIEW_W - 118, 58, 22, { color: '#cfe8ff' });
  state.standings.forEach((k, i) => {
    const y = 96 + i * 22;
    if (k.isPlayer) {
      g.fillStyle = 'rgba(255,217,61,0.28)';
      roundRect(g, VIEW_W - 228, y - 10, 202, 20, 6); g.fill();
    }
    g.fillStyle = k.racer.color;
    roundRect(g, VIEW_W - 220, y - 7, 16, 14, 4); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.5;
    roundRect(g, VIEW_W - 220, y - 7, 16, 14, 4); g.stroke();
    text(g, `${i + 1}. ${k.racer.name}`, VIEW_W - 196, y + 1, 16.5, { weight: k.isPlayer ? 900 : 650 });
    if (k.finished) text(g, 'FIN', VIEW_W - 34, y + 1, 14, { color: '#6bf178', align: 'right' });
  });

  // Item slot, bottom-left; click it (or press Space) to fire.
  const slotX = 18, slotY = VIEW_H - 128;
  input.buttons.push({ id: 'item', x: slotX, y: slotY, w: 252, h: 110 });
  panel(g, slotX, slotY, 252, 110, 0.72);
  if (p.itemRoulette > 0) {
    const key = ITEM_KEYS[Math.floor(time * 14) % ITEM_KEYS.length];
    drawItemIcon(g, key, slotX + 56, slotY + 55, 34);
    text(g, 'ROLLING…', slotX + 104, slotY + 55, 21, { color: '#ffd93d' });
  } else if (p.item) {
    const def = ITEMS[p.item];
    const pulse = 1 + Math.sin(time * 6) * 0.05;
    g.save(); g.translate(slotX + 56, slotY + 55); g.scale(pulse, pulse); g.translate(-56, -55);
    drawItemIcon(g, p.item, 56, 55, 36);
    g.restore();
    const words = def.label.split(' ');
    text(g, words[0], slotX + 106, slotY + 38, 23, { color: def.color });
    text(g, words.slice(1).join(' '), slotX + 106, slotY + 66, 23, { color: def.color });
    text(g, 'SPACE / CLICK', slotX + 106, slotY + 92, 14.5, { color: '#cfe8ff', weight: 650 });
  } else {
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 3; g.setLineDash([7, 7]);
    roundRect(g, slotX + 24, slotY + 23, 64, 64, 12); g.stroke(); g.setLineDash([]);
    text(g, 'NO ITEM', slotX + 106, slotY + 42, 21, { color: '#cfe8ff' });
    text(g, 'grab a sun box!', slotX + 106, slotY + 70, 16, { color: '#9fc6e8', weight: 650 });
  }
  if (p.shieldT > 0) text(g, '◎ SHIELD UP', slotX + 8, slotY - 18, 18, { color: '#8ce1ff' });
  if (p.crownT > 0) text(g, `♛ CROWN ${p.crownT.toFixed(0)}s`, slotX + 8, slotY - 18, 18, { color: '#ffd32a' });

  drawMinimap(g, state);
  drawSpeedometer(g, p);

  // Pause / mute buttons, top-centre-right.
  drawButton(g, input, 'pause', VIEW_W - 330, 16, 72, 40, '❚❚', { size: 18, fill: '#3867d6' });
  drawButton(g, input, 'mute', VIEW_W - 330, 64, 72, 40, state.muted ? 'MUTE' : '♪ ON', { size: 16, fill: '#3867d6' });

  // Centre banners and warnings.
  if (state.banner.t > 0) {
    const scale = 1 + Math.max(0, state.banner.t - state.banner.max + 0.25) * 0.9;
    g.save(); g.translate(VIEW_W / 2, 150); g.scale(scale, scale);
    text(g, state.banner.text, 0, 0, 64, { align: 'center', color: '#ffd93d' });
    if (state.banner.sub) text(g, state.banner.sub, 0, 52, 26, { align: 'center', color: '#ffffff' });
    g.restore();
  }
  if (p.wrongWay && state.phase === 'race') {
    if (Math.sin(time * 7) > -0.3) text(g, '⚠ WRONG WAY!', VIEW_W / 2, 238, 40, { align: 'center', color: '#ff5964' });
  } else if (p.offTrack && state.phase === 'race' && speedOf(p) > 40) {
    text(g, 'OFF TRACK — grass is slow!', VIEW_W / 2, 238, 24, { align: 'center', color: '#ffe9a8' });
  }
  if (state.phase === 'race' && state.raceTime < 7) {
    text(g, '↑ drive   ← → steer   SHIFT drift for boost   SPACE item', VIEW_W / 2, VIEW_H - 26, 19,
      { align: 'center', color: 'rgba(255,255,255,0.92)', weight: 650 });
  }
}

function drawMinimap(g, state) {
  const w = 238, h = 156, x = VIEW_W - w - 18, y = VIEW_H - h - 104;
  panel(g, x, y, w, h, 0.55);
  const sx = (wx) => x + 12 + (wx / WORLD_W) * (w - 24);
  const sy = (wy) => y + 10 + (wy / WORLD_H) * (h - 20);
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 7; g.lineJoin = 'round';
  g.beginPath();
  SAMPLES.forEach((s, i) => (i === 0 ? g.moveTo(sx(s.x), sy(s.y)) : g.lineTo(sx(s.x), sy(s.y))));
  g.closePath(); g.stroke();
  g.strokeStyle = '#454b55'; g.lineWidth = 4.5;
  g.beginPath();
  SAMPLES.forEach((s, i) => (i === 0 ? g.moveTo(sx(s.x), sy(s.y)) : g.lineTo(sx(s.x), sy(s.y))));
  g.closePath(); g.stroke();
  for (const k of state.karts) {
    g.fillStyle = k.racer.color;
    g.strokeStyle = k.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    g.lineWidth = k.isPlayer ? 2.6 : 1.4;
    g.beginPath(); g.arc(sx(k.x), sy(k.y), k.isPlayer ? 6 : 4.6, 0, 7); g.fill(); g.stroke();
  }
}

function drawSpeedometer(g, p) {
  const kmh = Math.round(speedOf(p) * 0.36);
  const x = VIEW_W - 128, y = VIEW_H - 52;
  text(g, String(kmh), x, y, 52, { align: 'right', color: kmh > 200 ? '#ffd93d' : '#ffffff' });
  text(g, 'km/h', x + 66, y + 12, 19, { color: '#cfe8ff' });
  // Boost / drift charge bar under the number.
  const frac = p.boostT > 0 ? 1 : clamp(p.driftCharge / 0.85, 0, 1);
  g.fillStyle = 'rgba(10,20,32,0.6)';
  roundRect(g, VIEW_W - 238, VIEW_H - 24, 220, 12, 6); g.fill();
  if (frac > 0) {
    g.fillStyle = frac >= 1 ? '#ffd32a' : '#54c8ff';
    roundRect(g, VIEW_W - 238, VIEW_H - 24, 220 * frac, 12, 6); g.fill();
  }
}

export function drawItemIcon(g, key, cx, cy, r) {
  const def = ITEMS[key];
  g.save(); g.translate(cx, cy);
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.beginPath(); g.arc(0, 0, r + 6, 0, 7); g.fill();
  g.strokeStyle = def.color; g.lineWidth = 3;
  g.beginPath(); g.arc(0, 0, r + 6, 0, 7); g.stroke();
  if (key === 'boost') {
    g.fillStyle = def.color;
    for (const off of [-r * 0.55, 0, r * 0.55]) {
      g.beginPath();
      g.moveTo(off - r * 0.3, -r * 0.62); g.lineTo(off + r * 0.34, 0); g.lineTo(off - r * 0.3, r * 0.62);
      g.lineTo(off - r * 0.58, r * 0.62); g.lineTo(off + r * 0.02, 0); g.lineTo(off - r * 0.58, -r * 0.62);
      g.closePath(); g.fill();
    }
  } else if (key === 'shield') {
    g.fillStyle = 'rgba(84,200,255,0.35)';
    g.beginPath(); g.arc(0, 0, r * 0.8, 0, 7); g.fill();
    g.strokeStyle = def.color; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, r * 0.8, 0, 7); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, r * 0.58, -2.5, -1.6); g.stroke();
  } else if (key === 'slick') {
    g.fillStyle = '#8a5a1e';
    g.beginPath(); g.ellipse(0, r * 0.18, r * 0.85, r * 0.5, 0, 0, 7); g.fill();
    g.fillStyle = '#ffb84d';
    g.beginPath(); g.ellipse(-r * 0.3, 0, r * 0.38, r * 0.18, -0.3, 0, 7); g.fill();
    g.fillStyle = '#8a5a1e';
    g.beginPath(); g.arc(r * 0.25, -r * 0.52, r * 0.2, 0, 7); g.fill();
  } else if (key === 'firefly') {
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.ellipse(-r * 0.2, -r * 0.5, r * 0.55, r * 0.26, -0.6, 0, 7); g.fill();
    g.beginPath(); g.ellipse(-r * 0.2, r * 0.5, r * 0.55, r * 0.26, 0.6, 0, 7); g.fill();
    g.fillStyle = '#5d4037';
    g.beginPath(); g.ellipse(r * 0.1, 0, r * 0.62, r * 0.4, 0, 0, 7); g.fill();
    g.fillStyle = '#ffe45e';
    g.beginPath(); g.arc(-r * 0.42, 0, r * 0.36, 0, 7); g.fill();
  } else if (key === 'crown') {
    g.fillStyle = def.color; g.strokeStyle = '#b57e10'; g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-r * 0.8, r * 0.55); g.lineTo(-r * 0.8, -r * 0.35); g.lineTo(-r * 0.38, r * 0.05);
    g.lineTo(0, -r * 0.75); g.lineTo(r * 0.38, r * 0.05); g.lineTo(r * 0.8, -r * 0.35);
    g.lineTo(r * 0.8, r * 0.55); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#ff5964';
    g.beginPath(); g.arc(0, r * 0.28, r * 0.16, 0, 7); g.fill();
  }
  g.restore();
}

export function drawCountdown(g, state, time) {
  const t = state.countdownT; // 3.6 -> 0, lights at 3/2/1, GO at 0
  const lit = t > 2.6 ? 0 : t > 1.6 ? 1 : t > 0.6 ? 2 : 3;
  panel(g, VIEW_W / 2 - 150, 26, 300, 84, 0.72);
  for (let i = 0; i < 3; i++) {
    const cx = VIEW_W / 2 - 84 + i * 84;
    g.fillStyle = i < lit ? '#ff2e3e' : 'rgba(255,255,255,0.18)';
    g.beginPath(); g.arc(cx, 68, 30, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3;
    g.beginPath(); g.arc(cx, 68, 30, 0, 7); g.stroke();
    if (i < lit) {
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath(); g.arc(cx - 10, 56, 9, 0, 7); g.fill();
    }
  }
  const label = t > 0.6 ? String(Math.ceil(t - 0.6)) : 'GO!';
  const frac = (t - 0.6) % 1;
  const scale = 1 + (frac > 0.8 ? (frac - 0.8) * 1.4 : 0);
  g.save(); g.translate(VIEW_W / 2, 300); g.scale(scale, scale);
  text(g, label, 0, 0, label === 'GO!' ? 120 : 150,
    { align: 'center', color: label === 'GO!' ? '#6bf178' : '#ffd93d' });
  g.restore();
  text(g, 'hold ↑ to launch — drift the bends, grab the sun boxes!',
    VIEW_W / 2, 652, 24, { align: 'center', color: '#ffffff', weight: 650 });
}

export function drawTitle(g, state, input, time) {
  const grad = g.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(10,30,60,0.42)');
  grad.addColorStop(0.55, 'rgba(10,30,60,0.18)');
  grad.addColorStop(1, 'rgba(10,30,60,0.55)');
  g.fillStyle = grad; g.fillRect(0, 0, VIEW_W, VIEW_H);

  const bob = Math.sin(time * 2) * 4;
  text(g, 'SUNSPILL', VIEW_W / 2, 104 + bob, 96, { align: 'center', color: '#ffd93d' });
  text(g, 'SPEEDWAY', VIEW_W / 2, 188 + bob, 96, { align: 'center', color: '#ffffff' });
  text(g, '🏮  Lantern Cove Grand Prix  ·  8 racers  ·  3 laps  ·  one dirt shortcut  🏮',
    VIEW_W / 2, 252, 25, { align: 'center', color: '#ffe9a8' });

  panel(g, VIEW_W / 2 - 430, 292, 860, 196, 0.66);
  const lines = [
    ['↑ / W', 'accelerate      ↓ / S  brake & reverse'],
    ['← → / A D', 'steer            SHIFT  hold to drift — release for boost'],
    ['SPACE / click', 'fire your item   P pause   R restart   M mute'],
  ];
  lines.forEach(([key, desc], i) => {
    const y = 330 + i * 40;
    g.fillStyle = '#ffffff';
    roundRect(g, VIEW_W / 2 - 398, y - 17, 168, 34, 8); g.fill();
    text(g, key, VIEW_W / 2 - 314, y + 1, 16.5, { align: 'center', color: '#17304d' });
    text(g, desc, VIEW_W / 2 - 206, y + 1, 20.5, { weight: 650 });
  });
  // Item legend.
  ITEM_KEYS.forEach((key, i) => {
    const x = VIEW_W / 2 - 320 + i * 160;
    drawItemIcon(g, key, x, 444, 18);
    text(g, ITEMS[key].label, x, 470, 13, { align: 'center', color: ITEMS[key].color });
  });

  drawButton(g, input, 'start', VIEW_W / 2 - 170, 524, 340, 72, '▶  START RACE', { size: 32 });
  text(g, 'or press ENTER — trailing racers draw stronger items, so no race is ever over',
    VIEW_W / 2, 636, 19, { align: 'center', color: '#eaf6ff', weight: 650 });
}

export function drawPause(g, state, input) {
  g.fillStyle = 'rgba(8,16,28,0.55)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(g, VIEW_W / 2 - 230, 190, 460, 330, 0.85);
  text(g, 'PAUSED', VIEW_W / 2, 252, 56, { align: 'center', color: '#ffd93d' });
  drawButton(g, input, 'resume', VIEW_W / 2 - 150, 300, 300, 58, '▶  RESUME', { size: 26, fill: '#20bf6b' });
  drawButton(g, input, 'restart', VIEW_W / 2 - 150, 376, 300, 58, '↻  RESTART RACE', { size: 24, fill: '#3867d6' });
  drawButton(g, input, 'title', VIEW_W / 2 - 150, 452, 300, 50, 'TITLE SCREEN', { size: 20, fill: '#57606f' });
}

export function drawResults(g, state, input, time) {
  g.fillStyle = 'rgba(8,16,28,0.30)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  const p = state.player;
  const won = p.place === 1;
  panel(g, VIEW_W / 2 - 330, 74, 660, 520, 0.88);
  if (won) { g.fillStyle = '#ffd93d'; drawStar(g, VIEW_W / 2 - 252, 132, 26); drawStar(g, VIEW_W / 2 + 252, 132, 26); }
  text(g, won ? '🏆 YOU WIN!' : 'FINISH!', VIEW_W / 2, 132, 62,
    { align: 'center', color: won ? '#ffd93d' : '#ffffff' });
  text(g, `You placed ${ordinal(p.place)} of 8  ·  best lap ${formatTime(p.bestLap)}`,
    VIEW_W / 2, 182, 24, { align: 'center', color: '#cfe8ff' });
  state.results.forEach((row, i) => {
    const y = 228 + i * 37;
    if (row.kart.isPlayer) {
      g.fillStyle = 'rgba(255,217,61,0.30)';
      roundRect(g, VIEW_W / 2 - 300, y - 16, 600, 33, 8); g.fill();
    }
    text(g, ordinal(i + 1), VIEW_W / 2 - 272, y, 23, { color: i === 0 ? '#ffd93d' : '#ffffff' });
    g.fillStyle = row.kart.racer.color;
    roundRect(g, VIEW_W / 2 - 196, y - 10, 26, 20, 5); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2;
    roundRect(g, VIEW_W / 2 - 196, y - 10, 26, 20, 5); g.stroke();
    text(g, row.kart.racer.name, VIEW_W / 2 - 156, y, 23, { weight: row.kart.isPlayer ? 900 : 700 });
    text(g, formatTime(row.time), VIEW_W / 2 + 272, y, 23, { align: 'right' });
  });
  drawButton(g, input, 'again', VIEW_W / 2 - 310, 612, 290, 58, '↻  RACE AGAIN (R)', { size: 23, fill: '#20bf6b' });
  drawButton(g, input, 'title', VIEW_W / 2 + 20, 612, 290, 58, 'TITLE SCREEN', { size: 23, fill: '#3867d6' });
}
