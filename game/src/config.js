// config.js — every tuning constant, racer identity and item definition for
// Sunspill Speedway. No logic lives here, only data the other modules read.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 3450;
export const WORLD_H = 2250;

export const TOTAL_LAPS = 3;
export const TRACK_HALF_WIDTH = 108;      // asphalt half-width in world units
export const SHORTCUT_HALF_WIDTH = 58;   // dirt shortcut half-width
export const KART_RADIUS = 21;

export const PHYS = {
  accel: 340,          // units/s^2 under throttle
  brake: 520,
  reverseMax: 130,
  topSpeed: 470,       // cruising top speed on asphalt
  boostTopSpeed: 640,
  crownTopSpeed: 585,
  grassTopSpeed: 175,  // infield is a bog: cutting corners never pays
  dirtTopSpeed: 400,   // the shortcut is quick, but not free
  drag: 0.55,          // velocity damping per second (exponential)
  grip: 9.5,           // how fast velocity aligns with the nose
  driftGrip: 2.1,      // ...and how little it does while drifting
  steerRate: 2.85,     // rad/s at full lock, scaled by speed
  driftSteerRate: 3.6,
  driftChargeTime: 0.85, // seconds of held drift to earn the boost
  driftBoostTime: 0.95,
  spinTime: 0.95,      // a hit spins you exactly once: one full turn
};

export const RACERS = [
  { name: 'YOU',  color: '#ff4757', dark: '#c0392b', helmet: '#ffffff', skill: 1.0 },
  { name: 'MILO', color: '#2e86ff', dark: '#1b4f9c', helmet: '#ffd32a', skill: 0.985 },
  { name: 'ZAZA', color: '#a55eea', dark: '#6c3483', helmet: '#ffffff', skill: 0.975 },
  { name: 'PIP',  color: '#20bf6b', dark: '#14804a', helmet: '#ff9f43', skill: 0.965 },
  { name: 'NOVA', color: '#fd9644', dark: '#c05f10', helmet: '#2d3436', skill: 0.955 },
  { name: 'KIKO', color: '#fd79a8', dark: '#c2185b', helmet: '#ffffff', skill: 0.945 },
  { name: 'BRAM', color: '#f7b731', dark: '#b57e10', helmet: '#3867d6', skill: 0.935 },
  { name: 'LUNA', color: '#0fb9b1', dark: '#077a74', helmet: '#ffffff', skill: 0.925 },
];

// Items are weighted by race position: leaders mostly draw defence, the back
// of the pack draws the comeback tools. weights[posIndex] for 1st..8th.
export const ITEMS = {
  boost:  { label: 'SUNBURST BOOST', icon: '»', color: '#ff9f43',
            weights: [3, 4, 5, 5, 5, 4, 3, 2] },
  shield: { label: 'BUBBLE SHIELD', icon: '◎', color: '#54c8ff',
            weights: [6, 5, 4, 3, 2, 2, 1, 1] },
  slick:  { label: 'SAP SLICK', icon: '●', color: '#7d5a29',
            weights: [5, 5, 4, 3, 2, 1, 1, 1] },
  firefly:{ label: 'HOMING FIREFLY', icon: '✦', color: '#ffe45e',
            weights: [1, 2, 3, 4, 5, 5, 5, 4] },
  crown:  { label: 'SOLAR CROWN', icon: '♛', color: '#ffd32a',
            weights: [0, 0, 1, 2, 3, 4, 5, 6] },
};
export const ITEM_KEYS = Object.keys(ITEMS);

// Deterministic RNG so decorations and shot scenes are identical every load.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds == null) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
export const ordinal = (n) => ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
