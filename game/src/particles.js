// particles.js — confetti, drift smoke, boost flames, pickup sparkles and
// spin stars. One pooled list, spawned by game events, drawn over the karts.

import { mulberry32 } from './config.js';

export class Particles {
  constructor() {
    this.list = [];
    this.rng = mulberry32(987654);
  }

  spawn(x, y, opts = {}) {
    const {
      count = 8, color = '#ffffff', speed = 130, life = 0.6, size = 4,
      gravity = 0, dir = null, spread = Math.PI * 2, shape = 'circle', drag = 2.2,
    } = opts;
    for (let i = 0; i < count; i++) {
      const angle = dir == null ? this.rng() * spread : dir + (this.rng() - 0.5) * spread;
      const v = speed * (0.35 + this.rng() * 0.85);
      this.list.push({
        x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
        life: life * (0.6 + this.rng() * 0.7), maxLife: life,
        size: size * (0.6 + this.rng() * 0.8),
        color: Array.isArray(color) ? color[Math.floor(this.rng() * color.length)] : color,
        gravity, shape, drag, rot: this.rng() * 6.28, vr: (this.rng() - 0.5) * 12,
      });
    }
    if (this.list.length > 900) this.list.splice(0, this.list.length - 900);
  }

  confetti(x, y, count = 90) {
    this.spawn(x, y, {
      count, speed: 330, life: 1.9, size: 6, gravity: 300, shape: 'rect', drag: 0.9,
      color: ['#ff5964', '#ffd93d', '#4cc9f0', '#6bf178', '#ff8fab', '#ffffff'],
    });
  }

  update(dt) {
    for (const p of this.list) {
      p.life -= dt;
      p.vy += p.gravity * dt;
      const keep = Math.exp(-p.drag * dt);
      p.vx *= keep; p.vy *= keep;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }

  draw(g, cam) {
    g.save();
    g.translate(640, 360); g.scale(cam.zoom, cam.zoom); g.translate(-cam.x, -cam.y);
    for (const p of this.list) {
      const alpha = Math.max(0, Math.min(1, p.life / (p.maxLife * 0.55)));
      g.save();
      g.globalAlpha = alpha;
      g.translate(p.x, p.y);
      g.fillStyle = p.color;
      if (p.shape === 'rect') {
        g.rotate(p.rot);
        g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else if (p.shape === 'star') {
        g.rotate(p.rot);
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? p.size * 0.45 : p.size;
          const a = (i / 10) * Math.PI * 2;
          i === 0 ? g.moveTo(Math.cos(a) * r, Math.sin(a) * r) : g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.closePath(); g.fill();
      } else {
        g.beginPath(); g.arc(0, 0, p.size, 0, 7); g.fill();
      }
      g.restore();
    }
    g.restore();
  }
}
