// items.js — item boxes, the position-weighted roulette, and every item's
// effect: Sunburst Boost, Bubble Shield, Sap Slick, Homing Firefly and the
// Solar Crown. Hits resolve here so a spin happens exactly once per hit.

import { ITEMS, ITEM_KEYS, PHYS, KART_RADIUS } from './config.js';
import { speedOf } from './karts.js';

export function rollItem(place, rng) {
  const weights = ITEM_KEYS.map((key) => ITEMS[key].weights[place - 1] ?? 1);
  let total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < ITEM_KEYS.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return ITEM_KEYS[i];
  }
  return 'boost';
}

// Pickups: drive through a glowing box to start the roulette.
export function stepItemBoxes(boxes, karts, dt, events) {
  for (const box of boxes) {
    if (!box.active) {
      box.timer -= dt;
      if (box.timer <= 0) box.active = true;
      continue;
    }
    for (const k of karts) {
      if (k.item || k.itemRoulette > 0 || k.finished) continue;
      if (Math.hypot(k.x - box.x, k.y - box.y) < KART_RADIUS + 17) {
        box.active = false; box.timer = 5;
        k.itemRoulette = 0.85;
        events.push({ type: 'pickup', kart: k, x: box.x, y: box.y });
        break;
      }
    }
  }
  for (const k of karts) {
    if (k.itemRoulette > 0) {
      k.itemRoulette -= dt;
      if (k.itemRoulette <= 0) {
        k.item = rollItem(k.place, Math.random);
        k.ai.itemDelay = 0.7 + Math.random() * 1.6;
        events.push({ type: 'itemReady', kart: k });
      }
    }
  }
}

// Fire the held item. Projectiles and slicks are appended to world lists.
export function useItem(k, world, events) {
  if (!k.item || k.spinT > 0) return;
  const item = k.item;
  k.item = null;
  const fx = Math.cos(k.heading), fy = Math.sin(k.heading);
  if (item === 'boost') {
    k.boostT = Math.max(k.boostT, 1.7);
    events.push({ type: 'boost', kart: k });
  } else if (item === 'shield') {
    k.shieldT = 9;
    events.push({ type: 'shield', kart: k });
  } else if (item === 'crown') {
    k.crownT = 6.5;
    events.push({ type: 'crown', kart: k });
  } else if (item === 'slick') {
    world.slicks.push({
      x: k.x - fx * 44, y: k.y - fy * 44, r: 27, life: 22, owner: k, armT: 0.8,
    });
    events.push({ type: 'slickDrop', kart: k });
  } else if (item === 'firefly') {
    world.projectiles.push({
      x: k.x + fx * 40, y: k.y + fy * 40,
      vx: fx * 560 + k.vx * 0.4, vy: fy * 560 + k.vy * 0.4,
      owner: k, life: 6, target: null,
    });
    events.push({ type: 'fireflyLaunch', kart: k });
  }
}

// Homing fireflies steer toward the next kart ahead of their owner; sap
// slicks spin whoever crosses them. Both feed the shared hit resolver.
export function stepHazards(world, karts, dt, events) {
  for (const p of world.projectiles) {
    p.life -= dt;
    if (!p.target || p.target.finished) {
      const ahead = karts
        .filter((o) => o !== p.owner && o.progress > p.owner.progress)
        .sort((a, b) => a.progress - b.progress)[0];
      p.target = ahead || null;
    }
    if (p.target) {
      const want = Math.atan2(p.target.y - p.y, p.target.x - p.x);
      const now = Math.atan2(p.vy, p.vx);
      let d = want - now;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const turn = Math.max(-3.4 * dt, Math.min(3.4 * dt, d));
      const sp = Math.min(720, Math.hypot(p.vx, p.vy) + 420 * dt);
      p.vx = Math.cos(now + turn) * sp;
      p.vy = Math.sin(now + turn) * sp;
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    for (const k of karts) {
      if (k === p.owner || k.finished) continue;
      if (Math.hypot(k.x - p.x, k.y - p.y) < KART_RADIUS + 13) {
        p.life = 0;
        events.push({ type: 'hit', kart: k, by: p.owner, cause: 'firefly' });
        break;
      }
    }
  }
  world.projectiles = world.projectiles.filter((p) => p.life > 0);

  for (const s of world.slicks) {
    s.life -= dt; s.armT -= dt;
    if (s.armT > 0) continue;
    for (const k of karts) {
      if (k.finished || k.spinT > 0) continue;
      if (Math.hypot(k.x - s.x, k.y - s.y) < s.r + 8 && speedOf(k) > 60) {
        s.life = 0;
        events.push({ type: 'hit', kart: k, by: s.owner, cause: 'slick' });
        break;
      }
    }
  }
  world.slicks = world.slicks.filter((s) => s.life > 0);
}

// Single place where damage lands: shield eats one hit, crown shrugs all
// hits off, otherwise the kart spins exactly one full turn.
export function resolveHit(k, by, cause, events) {
  if (k.spinT > 0 || k.finished) return;
  if (k.crownT > 0) { events.push({ type: 'shrugged', kart: k }); return; }
  if (k.shieldT > 0) {
    k.shieldT = 0;
    events.push({ type: 'shieldPop', kart: k, cause });
    return;
  }
  k.spinT = PHYS.spinTime;
  k.spinDir = by && by.x < k.x ? 1 : -1;
  k.boostT = 0;
  k.vx *= 0.32; k.vy *= 0.32;
  events.push({ type: 'spin', kart: k, by, cause });
}
