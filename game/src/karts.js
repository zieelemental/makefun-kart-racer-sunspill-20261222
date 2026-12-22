// karts.js — kart state and the arcade driving model: throttle, steering,
// drift-with-charge, boost, spin-outs and surface grip. One step function
// drives the player and every AI rival identically.

import { PHYS, KART_RADIUS, WORLD_W, WORLD_H, clamp } from './config.js';
import { sampleAt, nearestSample, surfaceAt, START_INDEX, SAMPLE_COUNT, TRACK_LENGTH } from './track.js';

export function makeKart(racer, gridSlot) {
  // Two staggered columns behind the start line; slot 0 is pole position.
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  const s = sampleAt(START_INDEX);
  const back = 62 + row * 86, lat = col === 0 ? -50 : 50;
  return {
    racer, isPlayer: gridSlot === 4, // the player starts 5th, mid-pack
    x: s.x - s.tx * back + s.nx * lat,
    y: s.y - s.ty * back + s.ny * lat,
    vx: 0, vy: 0,
    heading: Math.atan2(s.ty, s.tx),
    steerVis: 0,
    sampleIndex: START_INDEX - 6 - row * 6,
    progress: -back,          // arc-length progress, start line = 0
    progressBase: null, prevFrac: null,
    lap: 1, lapStart: 0, lastLap: null, bestLap: null,
    nextSector: 1,            // sector gates must be passed 1,2,3 then the line
    finished: false, finishTime: null, place: gridSlot + 1,
    item: null, itemRoulette: 0,
    boostT: 0, shieldT: 0, crownT: 0, spinT: 0, spinDir: 1,
    drifting: false, driftDir: 0, driftCharge: 0,
    surface: 'asphalt', offTrack: false, wrongWay: false,
    ai: { lateral: 0, itemDelay: 0, wobble: Math.random() * 10, stuckT: 0 },
    skid: [],                 // recent rear-wheel marks for rendering
  };
}

export const speedOf = (k) => Math.hypot(k.vx, k.vy);

// Advance one kart. controls = { throttle:-1..1, steer:-1..1, drift:bool }
export function stepKart(k, controls, dt, raceTime, events) {
  const speed = speedOf(k);
  const fwdX = Math.cos(k.heading), fwdY = Math.sin(k.heading);
  const fwdSpeed = k.vx * fwdX + k.vy * fwdY;

  if (k.spinT > 0) {
    // A hit spins the kart exactly one full turn while it scrubs to a crawl.
    k.spinT -= dt;
    k.heading += k.spinDir * (Math.PI * 2 / PHYS.spinTime) * dt;
    k.vx *= Math.exp(-3.2 * dt); k.vy *= Math.exp(-3.2 * dt);
    k.drifting = false; k.driftCharge = 0;
  } else {
    // Steering bites harder with speed, and hardest mid-drift.
    const speedFactor = clamp(Math.abs(fwdSpeed) / 190, 0, 1);
    const wantDrift = controls.drift && Math.abs(controls.steer) > 0.25 && fwdSpeed > 215 && k.surface !== 'grass';
    if (wantDrift && !k.drifting) { k.drifting = true; k.driftDir = Math.sign(controls.steer); k.driftCharge = 0; }
    if (k.drifting) {
      if (!controls.drift || fwdSpeed < 130) {
        // Releasing a charged drift fires the mini-boost.
        if (k.driftCharge >= PHYS.driftChargeTime) {
          k.boostT = Math.max(k.boostT, PHYS.driftBoostTime);
          events.push({ type: 'driftBoost', kart: k });
        }
        k.drifting = false; k.driftCharge = 0;
      } else {
        k.driftCharge += dt;
        k.heading += k.driftDir * PHYS.driftSteerRate * speedFactor * dt;
      }
    }
    if (!k.drifting) {
      k.heading += controls.steer * PHYS.steerRate * speedFactor * Math.sign(fwdSpeed || 1) * dt;
    }
    k.steerVis += ((k.drifting ? k.driftDir : controls.steer) - k.steerVis) * Math.min(1, dt * 12);

    // Engine, brake and reverse along the (new) nose direction.
    const nfX = Math.cos(k.heading), nfY = Math.sin(k.heading);
    if (controls.throttle > 0) {
      const boost = k.boostT > 0 || k.crownT > 0;
      k.vx += nfX * PHYS.accel * (boost ? 1.55 : 1) * controls.throttle * dt;
      k.vy += nfY * PHYS.accel * (boost ? 1.55 : 1) * controls.throttle * dt;
    } else if (controls.throttle < 0) {
      const force = fwdSpeed > 12 ? PHYS.brake : PHYS.accel * 0.55;
      k.vx += nfX * force * controls.throttle * dt;
      k.vy += nfY * force * controls.throttle * dt;
    }

    // Grip: velocity rotates toward the nose. Drifting loosens it, which is
    // what makes the kart slide sideways through a corner.
    const grip = k.drifting ? PHYS.driftGrip : PHYS.grip;
    const along = k.vx * nfX + k.vy * nfY;
    const sideX = k.vx - nfX * along, sideY = k.vy - nfY * along;
    const keep = Math.exp(-grip * dt);
    k.vx = nfX * along + sideX * keep;
    k.vy = nfY * along + sideY * keep;
  }

  // Top speed depends on surface and boost state; drag eases you onto it.
  k.boostT = Math.max(0, k.boostT - dt);
  k.shieldT = Math.max(0, k.shieldT - dt);
  k.crownT = Math.max(0, k.crownT - dt);
  let top = PHYS.topSpeed;
  if (k.surface === 'grass') top = PHYS.grassTopSpeed;
  else if (k.surface === 'dirt') top = PHYS.dirtTopSpeed;
  if (k.crownT > 0) top = Math.max(top, PHYS.crownTopSpeed);
  if (k.boostT > 0) top = Math.max(top, PHYS.boostTopSpeed);
  const sp = speedOf(k);
  if (sp > top) {
    const excess = Math.exp(-2.6 * dt);
    const target = top + (sp - top) * excess;
    k.vx *= target / sp; k.vy *= target / sp;
  }
  const dragK = Math.exp(-PHYS.drag * dt * (controls.throttle === 0 ? 1.9 : 0.35));
  k.vx *= dragK; k.vy *= dragK;
  if (fwdSpeed < -PHYS.reverseMax) { k.vx *= 0.92; k.vy *= 0.92; }

  k.x += k.vx * dt;
  k.y += k.vy * dt;
  k.x = clamp(k.x, 30, WORLD_W - 30);
  k.y = clamp(k.y, 30, WORLD_H - 30);

  // Progress along the centreline, unwrapped across the start line. Jumps
  // are clamped so a teleport across the infield can never fake a lap;
  // sector checkpoints must also be passed in order before a lap counts.
  const near = nearestSample(k.x, k.y, k.sampleIndex);
  k.sampleIndex = near.index;
  k.surface = surfaceAt(k.x, k.y, near.dist);
  k.offTrack = k.surface === 'grass';
  const s = sampleAt(near.index);
  k.wrongWay = speed > 90 && (k.vx * s.tx + k.vy * s.ty) < -60 && k.spinT <= 0;

  const frac = ((near.index - START_INDEX) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT / SAMPLE_COUNT;
  // Absolute progress (lap base + fraction of the lap) cannot inflate when
  // the nearest sample snaps between two nearby pieces of track.
  if (k.progressBase == null) k.progressBase = k.progress - frac * TRACK_LENGTH;
  if (k.prevFrac != null) {
    if (k.prevFrac > 0.9 && frac < 0.1) k.progressBase += TRACK_LENGTH;
    else if (k.prevFrac < 0.1 && frac > 0.9) k.progressBase -= TRACK_LENGTH;
  }
  k.prevFrac = frac;
  k.progress = k.progressBase + frac * TRACK_LENGTH;
  const sector = Math.floor(frac * 4);
  if (sector === k.nextSector && sector !== 0) k.nextSector = (sector + 1) % 4;
  if (sector === 0 && k.nextSector === 0 && frac < 0.06 && !k.finished) {
    // Crossed the line having visited sectors 1, 2 and 3 in order: lap done.
    // (Cutting across the infield skips a sector, so it never earns a lap.)
    const lapTime = raceTime - k.lapStart;
    if (lapTime > 8) {
      k.lastLap = lapTime;
      k.bestLap = k.bestLap == null ? lapTime : Math.min(k.bestLap, lapTime);
    }
    k.lap += 1;
    k.lapStart = raceTime;
    k.nextSector = 1;
    events.push({ type: 'lap', kart: k, lap: k.lap });
  }

  // Skid marks while drifting or sliding hard.
  const sliding = k.drifting || Math.abs(k.vx * -fwdY + k.vy * fwdX) > 150;
  if (sliding && speed > 160 && k.surface === 'asphalt') {
    k.skid.push({ x: k.x - fwdX * 16, y: k.y - fwdY * 16, a: 0.55 });
    if (k.skid.length > 90) k.skid.shift();
  }
  for (const m of k.skid) m.a -= dt * 0.16;
  k.skid = k.skid.filter((m) => m.a > 0);
}

// Kart-vs-kart bumps: soft separation, and a crowned kart spins rivals out.
export function collideKarts(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy), min = KART_RADIUS * 2 - 4;
      if (d === 0 || d >= min) continue;
      const push = (min - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (a.vx - b.vx) * ux + (a.vy - b.vy) * uy;
      if (rel > 0) {
        a.vx -= ux * rel * 0.55; a.vy -= uy * rel * 0.55;
        b.vx += ux * rel * 0.55; b.vy += uy * rel * 0.55;
      }
      if (a.crownT > 0 && b.crownT <= 0) events.push({ type: 'hit', kart: b, by: a, cause: 'crown' });
      if (b.crownT > 0 && a.crownT <= 0) events.push({ type: 'hit', kart: a, by: b, cause: 'crown' });
    }
  }
}
