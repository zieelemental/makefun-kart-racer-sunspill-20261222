// render.js — draws the world: pre-rendered Lantern Cove scenery, skid
// marks, item boxes, hazards, and the eight karts with drivers, drift
// smoke, boost flames, shield bubbles and solar-crown glow.

import { VIEW_W, VIEW_H, clamp } from './config.js';
import { speedOf } from './karts.js';

export function drawWorld(g, state, cam, time) {
  // Beyond the island: sea.
  const sea = g.createLinearGradient(0, 0, 0, VIEW_H);
  sea.addColorStop(0, '#2aa7c9'); sea.addColorStop(1, '#17779e');
  g.fillStyle = sea;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.save();
  g.translate(VIEW_W / 2, VIEW_H / 2);
  g.scale(cam.zoom, cam.zoom);
  g.translate(-cam.x, -cam.y);
  g.drawImage(state.staticTrack, 0, 0);

  // Skid marks under everything dynamic.
  g.lineCap = 'round';
  for (const k of state.karts) {
    for (let i = 1; i < k.skid.length; i++) {
      const a = k.skid[i - 1], b = k.skid[i];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 40) continue;
      g.strokeStyle = `rgba(20,20,25,${b.a})`;
      g.lineWidth = 7;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
  }

  // Sap slicks: glossy amber puddles that read before they bite.
  for (const s of state.slicks) {
    const wob = 1 + Math.sin(time * 5 + s.x) * 0.05;
    g.fillStyle = 'rgba(90,55,15,0.92)';
    g.beginPath(); g.ellipse(s.x, s.y, s.r * wob, s.r * 0.78 * wob, 0.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,190,80,0.75)';
    g.beginPath(); g.ellipse(s.x - 8, s.y - 7, s.r * 0.42, s.r * 0.2, -0.4, 0, 7); g.fill();
    g.strokeStyle = 'rgba(60,35,5,0.8)'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(s.x, s.y, s.r * wob, s.r * 0.78 * wob, 0.4, 0, 7); g.stroke();
  }

  // Item boxes: spinning sun-emblem cubes with a pulsing halo.
  for (const box of state.boxes) {
    if (!box.active) continue;
    const bob = Math.sin(time * 3.2 + box.phase) * 4;
    const pulse = 1 + Math.sin(time * 4.4 + box.phase) * 0.08;
    g.save();
    g.translate(box.x, box.y + bob);
    g.fillStyle = 'rgba(255,220,90,0.35)';
    g.beginPath(); g.arc(0, 6 - bob, 30 * pulse, 0, 7); g.fill();
    g.rotate(Math.sin(time * 2.2 + box.phase) * 0.35);
    const grad = g.createLinearGradient(-19, -19, 19, 19);
    grad.addColorStop(0, '#ffe45e'); grad.addColorStop(0.55, '#ffb703'); grad.addColorStop(1, '#fb8500');
    g.fillStyle = grad;
    roundRect(g, -19, -19, 38, 38, 9); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 3.5;
    roundRect(g, -19, -19, 38, 38, 9); g.stroke();
    // Sun emblem.
    g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + time * 1.4;
      g.beginPath();
      g.moveTo(Math.cos(a) * 9, Math.sin(a) * 9);
      g.lineTo(Math.cos(a) * 14.5, Math.sin(a) * 14.5);
      g.stroke();
    }
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill();
    g.restore();
  }

  // Homing fireflies: bright core, wings, sparkle trail handled by particles.
  for (const p of state.projectiles) {
    g.save();
    g.translate(p.x, p.y);
    const glow = g.createRadialGradient(0, 0, 2, 0, 0, 42);
    glow.addColorStop(0, 'rgba(255,240,150,0.95)');
    glow.addColorStop(1, 'rgba(255,200,40,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(0, 0, 42, 0, 7); g.fill();
    g.rotate(Math.atan2(p.vy, p.vx));
    g.scale(1.3, 1.3);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    const flap = Math.sin(time * 40) * 0.7;
    g.beginPath(); g.ellipse(-2, -11, 11, 5, -0.7 - flap * 0.4, 0, 7); g.fill();
    g.beginPath(); g.ellipse(-2, 11, 11, 5, 0.7 + flap * 0.4, 0, 7); g.fill();
    g.fillStyle = '#5d4037';
    g.beginPath(); g.ellipse(0, 0, 11, 7, 0, 0, 7); g.fill();
    g.fillStyle = '#ffe45e';
    g.beginPath(); g.arc(-6, 0, 6.5, 0, 7); g.fill();
    g.restore();
  }

  // Karts sorted by y so overlaps read naturally.
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const k of sorted) drawKart(g, k, time);
  g.restore();

  // Particles live in screen space with the same camera transform applied
  // by the caller through cam offsets.
  state.particles.draw(g, cam);
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawKart(g, k, time) {
  const speed = speedOf(k);
  g.save();
  g.translate(k.x, k.y);

  // Soft shadow, offset like late-afternoon sun.
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath(); g.ellipse(6, 10, 30, 19, k.heading, 0, 7); g.fill();

  g.rotate(k.heading);
  const bounce = speed > 30 ? Math.sin(time * 26 + k.x * 0.05) * clamp(speed / 500, 0, 1) * 1.1 : 0;
  g.translate(0, bounce * 0.4);

  // Boost flames behind the exhausts.
  if (k.boostT > 0 || k.crownT > 0) {
    for (const side of [-9, 9]) {
      const len = 34 + Math.sin(time * 55 + side) * 10 + speed * 0.045;
      const flame = g.createLinearGradient(-24, side, -24 - len, side);
      flame.addColorStop(0, 'rgba(255,255,255,0.95)');
      flame.addColorStop(0.3, k.crownT > 0 ? 'rgba(255,215,64,0.95)' : 'rgba(255,150,30,0.95)');
      flame.addColorStop(1, 'rgba(255,60,0,0)');
      g.fillStyle = flame;
      g.beginPath();
      g.moveTo(-23, side - 6); g.lineTo(-24 - len, side); g.lineTo(-23, side + 6);
      g.closePath(); g.fill();
    }
  }

  // Wheels (front pair steers).
  const wheel = (x, y, steer) => {
    g.save(); g.translate(x, y); g.rotate(steer * 0.42);
    g.fillStyle = '#191c20';
    roundRect(g, -9, -5.5, 18, 11, 4); g.fill();
    g.fillStyle = '#e8ecf1';
    g.beginPath(); g.arc(0, 0, 3.6, 0, 7); g.fill();
    g.restore();
  };
  wheel(17, -19, k.steerVis); wheel(17, 19, k.steerVis);
  wheel(-17, -20, 0); wheel(-17, 20, 0);

  // Body: tapered nose, side pods, rear wing.
  const bodyGrad = g.createLinearGradient(0, -20, 0, 20);
  bodyGrad.addColorStop(0, k.racer.color);
  bodyGrad.addColorStop(1, k.racer.dark);
  g.fillStyle = bodyGrad;
  g.beginPath();
  g.moveTo(30, 0);
  g.quadraticCurveTo(28, -13, 12, -16);
  g.lineTo(-14, -18);
  g.quadraticCurveTo(-26, -17, -26, -8);
  g.lineTo(-26, 8);
  g.quadraticCurveTo(-26, 17, -14, 18);
  g.lineTo(12, 16);
  g.quadraticCurveTo(28, 13, 30, 0);
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.stroke();
  // Nose stripe + number roundel.
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.beginPath();
  g.moveTo(29, 0); g.quadraticCurveTo(24, -7, 10, -8); g.lineTo(10, 8);
  g.quadraticCurveTo(24, 7, 29, 0); g.closePath(); g.fill();
  g.fillStyle = k.racer.dark;
  g.font = 'bold 13px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(k.place), 17, 0.5);
  // Seat and driver.
  g.fillStyle = '#2d3436';
  roundRect(g, -17, -11, 20, 22, 6); g.fill();
  g.fillStyle = k.racer.dark; // race suit shoulders
  g.beginPath(); g.ellipse(-6, 0, 10, 12, 0, 0, 7); g.fill();
  // Arms to the wheel.
  g.strokeStyle = k.racer.dark; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-4, -9); g.lineTo(6, -7); g.stroke();
  g.beginPath(); g.moveTo(-4, 9); g.lineTo(6, 7); g.stroke();
  g.strokeStyle = '#191c20'; g.lineWidth = 3.5;
  g.beginPath(); g.ellipse(7, 0, 4.5, 8.5, 0, 0, 7); g.stroke();
  // Helmet with visor and stripe.
  const helm = g.createRadialGradient(-9, -4, 2, -6, 0, 13);
  helm.addColorStop(0, '#ffffff'); helm.addColorStop(0.35, k.racer.helmet); helm.addColorStop(1, shade(k.racer.helmet));
  g.fillStyle = helm;
  g.beginPath(); g.arc(-6, 0, 11, 0, 7); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1.6; g.stroke();
  g.fillStyle = k.racer.color;
  g.beginPath(); g.ellipse(-6, 0, 11, 4.2, 0, 0, 7); g.fill();
  g.fillStyle = '#22303c'; // visor toward the nose
  g.beginPath(); g.ellipse(1.5, 0, 4.6, 7.6, 0, -1.25, 1.25); g.fill();
  // Rear wing on struts.
  g.fillStyle = '#191c20';
  g.fillRect(-27, -4, 5, 8);
  g.fillStyle = k.racer.dark;
  roundRect(g, -33, -21, 9, 42, 3); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(-33, -21, 3, 42);

  g.restore();

  // World-space overlays (not rotated with the kart).
  g.save();
  g.translate(k.x, k.y);
  if (k.shieldT > 0) {
    const pulse = 1 + Math.sin(time * 6) * 0.045;
    g.fillStyle = 'rgba(84,200,255,0.20)';
    g.strokeStyle = 'rgba(140,225,255,0.95)'; g.lineWidth = 3.5;
    g.beginPath(); g.arc(0, 0, 40 * pulse, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3;
    g.beginPath(); g.arc(0, 0, 34 * pulse, -2.4, -1.5); g.stroke();
  }
  if (k.crownT > 0) {
    g.fillStyle = 'rgba(255,211,42,0.22)';
    g.beginPath(); g.arc(0, 0, 44 + Math.sin(time * 8) * 4, 0, 7); g.fill();
    // Little crown above the helmet.
    g.fillStyle = '#ffd32a'; g.strokeStyle = '#b57e10'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-14, -34); g.lineTo(-14, -46); g.lineTo(-7, -39); g.lineTo(0, -50);
    g.lineTo(7, -39); g.lineTo(14, -46); g.lineTo(14, -34); g.closePath();
    g.fill(); g.stroke();
  }
  if (k.spinT > 0) { // circling stars: the classic "just got hit" read
    g.fillStyle = '#ffe45e';
    for (let i = 0; i < 3; i++) {
      const a = time * 9 + (i / 3) * Math.PI * 2;
      drawStar(g, Math.cos(a) * 24, -30 + Math.sin(a) * 7, 7);
    }
  }
  if (k.drifting) { // drift charge ring: fills, then flashes gold when ready
    const ready = k.driftCharge >= 0.85;
    g.strokeStyle = ready ? '#ffd32a' : 'rgba(255,255,255,0.75)';
    g.lineWidth = ready ? 5 : 3.5;
    g.beginPath();
    g.arc(0, 0, 36, -Math.PI / 2, -Math.PI / 2 + Math.min(1, k.driftCharge / 0.85) * Math.PI * 2);
    g.stroke();
  }
  // Name plate for rivals; a bouncing arrow marks the player.
  if (k.isPlayer) {
    const bob = Math.sin(time * 5) * 3;
    g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -38 + bob); g.lineTo(-10, -53 + bob); g.lineTo(10, -53 + bob);
    g.closePath(); g.fill(); g.stroke();
  } else {
    g.font = 'bold 12px system-ui, sans-serif';
    g.textAlign = 'center';
    const w = g.measureText(k.racer.name).width + 12;
    g.fillStyle = 'rgba(10,18,28,0.55)';
    roundRect(g, -w / 2, -46, w, 17, 8); g.fill();
    g.fillStyle = '#ffffff';
    g.textBaseline = 'middle';
    g.fillText(k.racer.name, 0, -37);
  }
  g.restore();
}

export function drawStar(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    i === 0 ? g.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad)
            : g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  g.closePath(); g.fill();
}

function shade(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, (n >> 16) - 70), gg = Math.max(0, ((n >> 8) & 255) - 70), b = Math.max(0, (n & 255) - 70);
  return `rgb(${r},${gg},${b})`;
}
