// ai.js — rival drivers. Each follows a racing line that clips apexes,
// brakes for curvature, drifts the hairpins, hunts item boxes, fires items
// with intent, and rubber-bands gently so the pack stays a race.

import { PHYS, clamp } from './config.js';
import { sampleAt, SAMPLE_COUNT } from './track.js';
import { speedOf } from './karts.js';

function angleTo(k, x, y) {
  let d = Math.atan2(y - k.y, x - k.x) - k.heading;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Returns controls for one AI kart this tick.
export function aiControls(k, karts, player, boxes, dt, raceTime) {
  const speed = speedOf(k);
  const ai = k.ai;
  ai.wobble += dt;

  // Rubber-banding: trailing rivals find pace, runaway leaders ease off.
  const gap = player.progress - k.progress; // >0 means AI is behind
  const band = clamp(1 + gap / 5200, 0.94, 1.085);
  const pace = k.racer.skill * band;

  const curveAhead = Math.max(
    sampleAt(k.sampleIndex + 10).curve,
    sampleAt(k.sampleIndex + 20).curve,
    sampleAt(k.sampleIndex + 32).curve,
  );
  // Look ahead further the faster we go, but pull the target in for hairpins.
  const look = Math.max(6, Math.floor(7 + speed / 38 - curveAhead * 7));
  const ahead = sampleAt(k.sampleIndex + look);
  // Racing line: drift to the outside before a bend, clip the inside at it.
  const bendSign = Math.sign(
    sampleAt(k.sampleIndex + 27).tx * sampleAt(k.sampleIndex + 6).ty -
    sampleAt(k.sampleIndex + 27).ty * sampleAt(k.sampleIndex + 6).tx,
  ) || 1;
  const lineTarget = clamp(-bendSign * curveAhead * 52 + Math.sin(ai.wobble * 0.35) * 14, -62, 62);
  ai.lateral += (lineTarget - ai.lateral) * Math.min(1, dt * 1.6);

  // Detour for a nearby item box when empty-handed.
  let targetX = ahead.x + ahead.nx * ai.lateral;
  let targetY = ahead.y + ahead.ny * ai.lateral;
  if (!k.item && k.itemRoulette <= 0) {
    for (const box of boxes) {
      if (!box.active) continue;
      const d = Math.hypot(box.x - k.x, box.y - k.y);
      if (d < 300 && angleTo(k, box.x, box.y) > -0.5 && angleTo(k, box.x, box.y) < 0.5) {
        targetX = box.x; targetY = box.y; break;
      }
    }
  }
  // The boldest rivals take the dirt shortcut on the northern S-bend.
  const frac = ((k.sampleIndex % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT / SAMPLE_COUNT;
  if (k.racer.skill > 0.955 && frac > 0.50 && frac < 0.60) {
    targetX = 1283; targetY = 525;
  }

  const steerErr = angleTo(k, targetX, targetY);
  const steer = clamp(steerErr * 3.0, -1, 1);

  // Corner speed from curvature; brake late, drift the tight ones.
  const cornerTop = PHYS.topSpeed * pace * (1 - curveAhead * 0.58);
  let throttle = 1;
  if (speed > cornerTop + 14 && curveAhead > 0.3) throttle = speed > cornerTop + 70 ? -0.85 : 0;
  if (Math.abs(steerErr) > 1.15 && speed > 170) throttle = -0.85; // pointing wrong: scrub speed, re-aim
  const drift = curveAhead > 0.52 && speed > 285 && Math.abs(steerErr) > 0.34;
  if (k.surface === 'grass') throttle = 1; // always power out of the bog

  // Unstick: if barely moving mid-race, reverse and re-aim.
  if (speed < 26 && raceTime > 4 && k.spinT <= 0) ai.stuckT += dt; else ai.stuckT = 0;
  if (ai.stuckT > 0.9) {
    return { throttle: -1, steer: steer >= 0 ? -1 : 1, drift: false, useItem: false };
  }

  // Item intent: fireflies hunt whoever is ahead, slicks drop for a tailgater,
  // boosts wait for a straight, shields and crowns go up immediately.
  let useItem = false;
  if (k.item) {
    ai.itemDelay -= dt;
    const aheadKart = karts.some((o) => o !== k && o.progress > k.progress && o.progress - k.progress < 620);
    const behindKart = karts.some((o) => o !== k && o.progress < k.progress && k.progress - o.progress < 300);
    if (ai.itemDelay <= 0) {
      if (k.item === 'firefly' && aheadKart) useItem = true;
      else if (k.item === 'slick' && behindKart) useItem = true;
      else if (k.item === 'boost' && curveAhead < 0.22) useItem = true;
      else if (k.item === 'shield' || k.item === 'crown') useItem = true;
      else if (ai.itemDelay < -6) useItem = true; // never hoard forever
    }
  }
  return { throttle, steer, drift, useItem };
}
