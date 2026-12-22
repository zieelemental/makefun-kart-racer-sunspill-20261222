// main.js — Sunspill Speedway game state and loop: title, countdown, race,
// pause and results phases; camera; event fan-out to particles and audio;
// and deterministic ?shot= scenes used to take the entry's screenshots.

import { VIEW_W, VIEW_H, RACERS, TOTAL_LAPS, clamp, lerp, mulberry32 } from './config.js';
import { renderStaticTrack, makeItemBoxes, sampleAt, BOOST_PADS, SAMPLE_COUNT, START_INDEX, TRACK_LENGTH } from './track.js';
import { makeKart, stepKart, collideKarts, speedOf } from './karts.js';
import { aiControls } from './ai.js';
import { stepItemBoxes, stepHazards, useItem, resolveHit } from './items.js';
import { Particles } from './particles.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { drawWorld } from './render.js';
import { drawHud, drawCountdown, drawTitle, drawPause, drawResults } from './hud.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const input = new Input(canvas);
const audio = new GameAudio();
input.onFirstGesture = () => audio.unlock();

const GRID_ORDER = [1, 2, 3, 4, 0, 5, 6, 7]; // racer index per grid slot; YOU start 5th
const LAP_LENGTH = TRACK_LENGTH;

let state;
function newRace(phase = 'countdown') {
  const karts = GRID_ORDER.map((racerIdx, slot) => makeKart(RACERS[racerIdx], slot));
  state = {
    phase,
    karts,
    player: karts.find((k) => k.isPlayer),
    boxes: makeItemBoxes(),
    slicks: [],
    projectiles: [],
    particles: new Particles(),
    staticTrack: state?.staticTrack || renderStaticTrack(),
    raceTime: 0,
    countdownT: 3.6,
    lastCountBeep: 4,
    banner: { text: '', sub: '', t: 0, max: 1 },
    standings: [...karts],
    results: [],
    muted: audio.muted,
    shake: 0,
    finishCelebrationT: 0,
  };
  updateStandings();
  return state;
}

function showBanner(text, sub = '', dur = 2.2) {
  state.banner = { text, sub, t: dur, max: dur };
}

function updateStandings() {
  state.standings = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  state.standings.forEach((k, i) => { k.place = i + 1; });
}

const cam = { x: 1725, y: 1125, zoom: 0.36 };

function stepRace(dt) {
  const events = [];
  state.raceTime += dt;
  for (const k of state.karts) {
    let controls;
    if (k.isPlayer && state.phase === 'race' && !k.finished) {
      controls = input.controls;
      if (input.wasPressed('Space')) useItem(k, state, events);
    } else {
      controls = aiControls(k, state.karts, state.player, state.boxes, dt, state.raceTime);
      if (controls.useItem) useItem(k, state, events);
    }
    stepKart(k, controls, dt, state.raceTime, events);
    // Boost pads.
    for (const pad of BOOST_PADS) {
      if (Math.hypot(k.x - pad.x, k.y - pad.y) < pad.r && k.boostT < 0.35 && k.spinT <= 0) {
        k.boostT = 0.95;
        events.push({ type: 'pad', kart: k });
      }
    }
    if (!k.finished && k.lap > TOTAL_LAPS) {
      k.finished = true;
      k.finishTime = state.raceTime;
      events.push({ type: 'finish', kart: k });
    }
  }
  collideKarts(state.karts, events);
  stepItemBoxes(state.boxes, state.karts, dt, events);
  stepHazards(state, state.karts, dt, events);
  updateStandings();
  handleEvents(events);
  spawnAmbientParticles(dt);
  state.particles.update(dt);
  if (state.banner.t > 0) state.banner.t -= dt;
  state.shake = Math.max(0, state.shake - dt * 26);
}

function handleEvents(events) {
  for (const ev of events) {
    const k = ev.kart;
    const isPlayer = k?.isPlayer;
    switch (ev.type) {
      case 'hit': {
        const before = events.length;
        resolveHit(k, ev.by, ev.cause, events);
        if (events.length === before && isPlayer) { /* shrugged off */ }
        break;
      }
      case 'spin':
        state.particles.spawn(k.x, k.y - 18, { count: 14, color: '#ffe45e', shape: 'star', speed: 150, life: 0.8, size: 7 });
        state.particles.spawn(k.x, k.y, { count: 12, color: 'rgba(255,255,255,0.9)', speed: 110, life: 0.55, size: 6 });
        if (isPlayer) { audio.spin(); state.shake = 9; showBanner('SPUN OUT!', ev.cause === 'slick' ? 'that sap slick was waiting for you' : 'a firefly found you', 1.4); }
        else if (ev.by?.isPlayer) { audio.bump(); showBanner('DIRECT HIT!', `${k.racer.name} spins out`, 1.3); }
        break;
      case 'shieldPop':
        state.particles.spawn(k.x, k.y, { count: 22, color: ['#8ce1ff', '#ffffff'], speed: 230, life: 0.7, size: 5 });
        if (isPlayer) { audio.shieldPop(); showBanner('SHIELD POPPED!', 'it ate the hit for you', 1.3); }
        break;
      case 'pickup':
        state.particles.spawn(ev.x, ev.y, { count: 16, color: ['#ffe45e', '#ffb703', '#ffffff'], speed: 170, life: 0.6, size: 5, shape: 'star' });
        if (isPlayer) audio.pickup();
        break;
      case 'itemReady': if (isPlayer) audio.itemReady(); break;
      case 'boost': case 'pad':
        if (isPlayer) audio.boost();
        break;
      case 'driftBoost':
        state.particles.spawn(k.x, k.y, { count: 12, color: ['#ffd32a', '#ffffff'], speed: 160, life: 0.5, size: 5 });
        if (isPlayer) audio.driftBoost();
        break;
      case 'shield': if (isPlayer) audio.shieldUp(); break;
      case 'crown':
        state.particles.spawn(k.x, k.y - 30, { count: 26, color: ['#ffd32a', '#ffffff'], shape: 'star', speed: 190, life: 0.9, size: 7 });
        if (isPlayer) audio.crown();
        break;
      case 'slickDrop': if (isPlayer) audio.slick(); break;
      case 'fireflyLaunch': if (isPlayer) audio.firefly(); break;
      case 'lap':
        if (isPlayer && ev.lap <= TOTAL_LAPS) {
          if (ev.lap === TOTAL_LAPS) { showBanner('FINAL LAP!', 'bring it home', 2.4); audio.lapJingle(true); }
          else { showBanner(`LAP ${ev.lap}`, `last lap ${k.lastLap ? k.lastLap.toFixed(1) + 's' : ''}`, 2); audio.lapJingle(false); }
        }
        break;
      case 'finish':
        if (isPlayer) finishRace();
        break;
    }
  }
}

function spawnAmbientParticles(dt) {
  const rng = Math.random;
  for (const k of state.karts) {
    const fx = Math.cos(k.heading), fy = Math.sin(k.heading);
    if (k.drifting && rng() < 0.85) {
      state.particles.spawn(k.x - fx * 18, k.y - fy * 18,
        { count: 2, color: k.driftCharge >= 0.85 ? '#ffd32a' : 'rgba(240,240,240,0.85)', speed: 55, life: 0.55, size: 6, dir: k.heading + Math.PI, spread: 1.1 });
    }
    if ((k.boostT > 0 || k.crownT > 0) && rng() < 0.9) {
      state.particles.spawn(k.x - fx * 34, k.y - fy * 34,
        { count: 2, color: ['#ffb703', '#ff7b00', '#ffe45e'], speed: 70, life: 0.34, size: 6, dir: k.heading + Math.PI, spread: 0.55 });
    }
    if (k.surface === 'grass' && speedOf(k) > 70 && rng() < 0.6) {
      state.particles.spawn(k.x - fx * 16, k.y - fy * 16,
        { count: 2, color: ['#7a5a2e', '#4e9c46'], speed: 90, life: 0.5, size: 4, dir: k.heading + Math.PI, spread: 1.2 });
    }
    if (k.crownT > 0 && rng() < 0.5) {
      state.particles.spawn(k.x, k.y - 24, { count: 1, color: '#ffd32a', shape: 'star', speed: 40, life: 0.7, size: 6 });
    }
  }
  for (const p of state.projectiles) {
    state.particles.spawn(p.x, p.y, { count: 1, color: '#ffe45e', speed: 24, life: 0.42, size: 4 });
  }
}

function finishRace() {
  const total = TOTAL_LAPS * LAP_LENGTH;
  state.results = [...state.karts]
    .map((k) => ({
      kart: k,
      time: k.finished ? k.finishTime
        : state.raceTime + Math.max(0, total - k.progress) / (395 * k.racer.skill),
    }))
    .sort((a, b) => a.time - b.time);
  state.results.forEach((row, i) => { row.kart.place = i + 1; });
  state.phase = 'finished';
  state.finishCelebrationT = 3.2;
  audio.fanfare();
  const p = state.player;
  state.particles.confetti(p.x, p.y - 30, 130);
}

function updateCamera(dt, time) {
  if (state.phase === 'title') {
    cam.x = 1725 + Math.sin(time * 0.07) * 160;
    cam.y = 1125 + Math.cos(time * 0.055) * 90;
    cam.zoom = lerp(cam.zoom, 0.36, Math.min(1, dt * 2));
    return;
  }
  const p = state.player;
  const lookX = p.x + p.vx * 0.42, lookY = p.y + p.vy * 0.42;
  const ease = Math.min(1, dt * 4.2);
  cam.x = lerp(cam.x, lookX, ease);
  cam.y = lerp(cam.y, lookY, ease);
  const targetZoom = state.phase === 'countdown' ? 1.04 : clamp(1.04 - speedOf(p) / 2600, 0.84, 1.04);
  cam.zoom = lerp(cam.zoom, targetZoom, Math.min(1, dt * 2.2));
  if (state.shake > 0) {
    cam.x += (Math.random() - 0.5) * state.shake;
    cam.y += (Math.random() - 0.5) * state.shake;
  }
}

function handleUi() {
  const clicked = input.clickedButton();
  if (input.wasPressed('KeyM')) { state.muted = audio.toggleMute(); }
  if (state.phase === 'title') {
    if (clicked === 'start' || input.wasPressed('Enter') || input.wasPressed('Space')) {
      audio.unlock(); newRace('countdown'); snapCameraToPlayer();
    }
  } else if (state.phase === 'race' || state.phase === 'countdown') {
    if (clicked === 'pause' || input.wasPressed('KeyP') || input.wasPressed('Escape')) {
      state.phaseBeforePause = state.phase; state.phase = 'paused';
    } else if (clicked === 'mute') state.muted = audio.toggleMute();
    else if (clicked === 'item' && state.phase === 'race') {
      const events = []; useItem(state.player, state, events); handleEvents(events);
    } else if (input.wasPressed('KeyR')) { newRace('countdown'); snapCameraToPlayer(); }
  } else if (state.phase === 'paused') {
    if (clicked === 'resume' || input.wasPressed('KeyP') || input.wasPressed('Escape') || input.wasPressed('Enter')) {
      state.phase = state.phaseBeforePause || 'race';
    } else if (clicked === 'restart' || input.wasPressed('KeyR')) { newRace('countdown'); snapCameraToPlayer(); }
    else if (clicked === 'title') newRace('title');
  } else if (state.phase === 'finished') {
    if (clicked === 'again' || input.wasPressed('KeyR') || input.wasPressed('Enter')) {
      newRace('countdown'); snapCameraToPlayer();
    } else if (clicked === 'title') newRace('title');
  }
}

function snapCameraToPlayer() {
  cam.x = state.player.x + 90;
  cam.y = state.player.y;
  cam.zoom = 1.04;
}

// ---- deterministic screenshot scenes (?shot=cover|grid|item|finish) ----
function placeKart(k, sampleIdx, lateral, speed, progressBase) {
  const s = sampleAt(sampleIdx);
  k.x = s.x + s.nx * lateral;
  k.y = s.y + s.ny * lateral;
  k.heading = Math.atan2(s.ty, s.tx);
  k.vx = s.tx * speed; k.vy = s.ty * speed;
  k.sampleIndex = ((sampleIdx % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  k.progress = progressBase + (sampleIdx - START_INDEX) * (TRACK_LENGTH / SAMPLE_COUNT);
  const frac = (((sampleIdx - START_INDEX) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT / SAMPLE_COUNT;
  k.progressBase = k.progress - frac * TRACK_LENGTH;
  k.prevFrac = frac;
  k.surface = 'asphalt';
}

function setupShot(name) {
  newRace('race');
  const rng = mulberry32(4242);
  const byName = Object.fromEntries(state.karts.map((k) => [k.racer.name, k]));
  const P = state.player;
  if (name === 'grid') {
    state.phase = 'countdown';
    state.countdownT = 2.2;
    cam.x = P.x + 235; cam.y = P.y - 34; cam.zoom = 1.02;
  } else if (name === 'cover') {
    // Lap 2, charging at the item row on the east bend in 3rd, boosting,
    // firefly already hunting the leader, shield up on 2nd.
    state.raceTime = 29.6;
    const row = Math.floor(0.47 * SAMPLE_COUNT);
    const base = LAP_LENGTH;
    placeKart(byName.MILO, row - 9, -30, 455, base);
    placeKart(byName.ZAZA, row - 17, 34, 448, base);
    placeKart(P, row - 27, -6, 520, base);
    placeKart(byName.PIP, row - 38, -52, 440, base);
    placeKart(byName.NOVA, row - 44, 40, 435, base);
    placeKart(byName.KIKO, row - 56, -18, 428, base);
    placeKart(byName.BRAM, row - 68, 48, 420, base);
    placeKart(byName.LUNA, row - 82, -40, 412, base);
    for (const k of state.karts) { k.lap = 2; k.bestLap = 20.4; }
    P.boostT = 1.2; P.item = 'firefly';
    byName.ZAZA.shieldT = 6;
    state.projectiles.push({
      x: byName.MILO.x - 68, y: byName.MILO.y + 42, vx: 620, vy: -60,
      owner: P, life: 5, target: byName.MILO,
    });
    const slickAt = sampleAt(row - 50);
    state.slicks.push({ x: slickAt.x + slickAt.nx * 8, y: slickAt.y + slickAt.ny * 8, r: 27, life: 20, owner: byName.PIP, armT: 0 });
    showBanner('LAP 2', 'firefly away — hunt the leader!', 9);
    cam.x = P.x + Math.cos(P.heading) * 130;
    cam.y = P.y + Math.sin(P.heading) * 130;
    cam.zoom = 1.0;
    for (let i = 0; i < 26; i++) {
      state.particles.spawn(P.x - Math.cos(P.heading) * (36 + rng() * 70), P.y - Math.sin(P.heading) * (36 + rng() * 70),
        { count: 1, color: ['#ffb703', '#ff7b00', '#ffe45e'], speed: 30, life: 1.4, size: 6 });
    }
  } else if (name === 'item') {
    // Final lap hairpin: player mid-drift with the boost charged gold,
    // crowned rival alongside, slick and item row in frame.
    state.raceTime = 52.8;
    const row = Math.floor(0.685 * SAMPLE_COUNT);
    const base = LAP_LENGTH * 2;
    placeKart(byName.NOVA, row - 34, 42, 330, base);
    placeKart(P, row - 46, -34, 385, base);
    placeKart(byName.MILO, row - 58, 30, 360, base);
    placeKart(byName.KIKO, row - 72, -44, 350, base);
    placeKart(byName.ZAZA, row - 86, 12, 342, base);
    placeKart(byName.PIP, row - 100, -20, 335, base);
    placeKart(byName.BRAM, row - 114, 44, 328, base);
    placeKart(byName.LUNA, row - 128, -38, 320, base);
    for (const k of state.karts) { k.lap = 3; k.bestLap = 19.8; }
    P.drifting = true; P.driftDir = 1; P.driftCharge = 0.92; P.steerVis = 1;
    P.heading += 0.38; P.item = 'crown';
    byName.NOVA.crownT = 4.5;
    byName.MILO.shieldT = 5;
    const slickAt = sampleAt(row - 24);
    state.slicks.push({ x: slickAt.x - slickAt.nx * 30, y: slickAt.y - slickAt.ny * 30, r: 27, life: 20, owner: byName.NOVA, armT: 0 });
    for (let i = 0; i < 34; i++) { // skid arc + drift smoke behind the player
      const back = i * 9;
      const px = P.x - Math.cos(P.heading - i * 0.012) * back;
      const py = P.y - Math.sin(P.heading - i * 0.012) * back + i * i * 0.055;
      P.skid.push({ x: px, y: py, a: 0.55 - i * 0.011 });
      if (i % 3 === 0) state.particles.spawn(px, py, { count: 1, color: '#ffd32a', speed: 18, life: 1.6, size: 4 });
    }
    showBanner('FINAL LAP!', 'drift charged — release for boost', 9);
    cam.x = P.x + Math.cos(P.heading) * 110;
    cam.y = P.y + Math.sin(P.heading) * 110;
    cam.zoom = 1.02;
  } else if (name === 'finish') {
    state.phase = 'finished';
    state.raceTime = 62.4;
    const order = [P, byName.MILO, byName.ZAZA, byName.PIP, byName.NOVA, byName.KIKO, byName.BRAM, byName.LUNA];
    order.forEach((k, i) => {
      placeKart(k, START_INDEX + 16 - i * 13, i % 2 ? 40 : -40, 430 - i * 14, LAP_LENGTH * 3);
      k.lap = 4; k.bestLap = 19.8 + i * 0.4;
    });
    P.crownT = 3;
    state.results = order.map((k, i) => ({ kart: k, time: 62.4 + i * 1.35 + (i ? rng() * 0.5 : 0) }));
    state.results.forEach((row, i) => { row.kart.place = i + 1; });
    cam.x = P.x + 385; cam.y = P.y - 10; cam.zoom = 1.0;
    for (let i = 0; i < 5; i++) {
      state.particles.confetti(P.x - 220 + i * 130, P.y - 190 + (i % 2) * 60, 46);
    }
    state.particles.update(0.55); // let the confetti bloom before the shot
  }
  updateStandings();
  if (name === 'finish') state.results.forEach((row, i) => { row.kart.place = i + 1; });
}

const shotName = new URLSearchParams(location.search).get('shot');
let shotMode = false;
if (shotName && ['cover', 'grid', 'item', 'finish'].includes(shotName)) {
  shotMode = true;
  setupShot(shotName);
} else {
  newRace('title');
}

let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const time = shotMode ? 12.34 : now / 1000;

  if (!shotMode) {
    if (state.phase === 'countdown') {
      state.countdownT -= dt;
      const beep = Math.ceil(state.countdownT - 0.6);
      if (beep !== state.lastCountBeep && beep >= 0 && beep <= 3) {
        state.lastCountBeep = beep;
        audio.countBeep(beep === 0);
      }
      if (state.countdownT <= 0) {
        state.phase = 'race';
        for (const k of state.karts) k.lapStart = 0;
        showBanner('GO!', '', 1.1);
      }
      state.particles.update(dt);
    } else if (state.phase === 'race' || state.phase === 'finished') {
      accumulator += dt;
      const step = 1 / 120;
      let guard = 0;
      while (accumulator >= step && guard++ < 14) {
        stepRace(step);
        accumulator -= step;
        if (state.phase !== 'race' && state.phase !== 'finished') break;
      }
      if (state.phase === 'finished' && state.finishCelebrationT > 0) {
        state.finishCelebrationT -= dt;
        if (Math.random() < 0.24) {
          state.particles.confetti(
            state.player.x + (Math.random() - 0.5) * 520,
            state.player.y - 160 + Math.random() * 120, 34);
        }
      }
    } else if (state.phase === 'title') {
      state.particles.update(dt);
    }
    updateCamera(dt, time);
    audio.setEngine(clamp(speedOf(state.player) / 640, 0, 1),
      state.phase === 'race' || state.phase === 'countdown');
    audio.updateMusic(dt, state.phase === 'race' || state.phase === 'title');
  }

  drawWorld(g, state, cam, time);
  if (state.phase === 'title') drawTitle(g, state, input, time);
  else if (state.phase === 'finished') { drawResults(g, state, input, time); state.particles.draw(g, cam); }
  else {
    drawHud(g, state, input, time);
    if (state.phase === 'countdown') drawCountdown(g, state, time);
    if (state.phase === 'paused') drawPause(g, state, input);
  }
  if (!shotMode) handleUi();
  input.endFrame();
}
requestAnimationFrame(frame);
