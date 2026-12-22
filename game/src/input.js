// input.js — keyboard driving (arrows or WASD, Shift drifts, Space fires
// the item) plus clickable on-screen buttons for mouse players. Exposes a
// plain controls object the physics step consumes, and one-shot key events.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();   // edge-triggered, cleared each frame
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.buttons = [];          // {id,x,y,w,h,label} registered by the HUD
    this.onFirstGesture = null;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
      this.gesture();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    const toCanvas = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * (canvas.width / rect.width),
        y: (e.clientY - rect.top) * (canvas.height / rect.height),
      };
    };
    canvas.addEventListener('mousemove', (e) => { Object.assign(this.mouse, toCanvas(e)); });
    canvas.addEventListener('mousedown', (e) => {
      Object.assign(this.mouse, toCanvas(e));
      this.mouse.down = true;
      this.mouse.clicked = true;
      this.gesture();
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
    canvas.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      Object.assign(this.mouse, toCanvas(t));
      this.mouse.down = true; this.mouse.clicked = true;
      this.gesture();
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', () => { this.mouse.down = false; });
  }

  gesture() {
    if (this.onFirstGesture) { const fn = this.onFirstGesture; this.onFirstGesture = null; fn(); }
  }

  get controls() {
    const k = this.keys;
    const throttle = (k.has('ArrowUp') || k.has('KeyW')) ? 1
      : (k.has('ArrowDown') || k.has('KeyS')) ? -1 : 0;
    const steer = ((k.has('ArrowRight') || k.has('KeyD')) ? 1 : 0)
      - ((k.has('ArrowLeft') || k.has('KeyA')) ? 1 : 0);
    const drift = k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyK');
    return { throttle, steer, drift };
  }

  wasPressed(code) { return this.pressed.has(code); }

  // Returns the id of a button clicked this frame, or null.
  clickedButton() {
    if (!this.mouse.clicked) return null;
    for (const b of this.buttons) {
      if (this.mouse.x >= b.x && this.mouse.x <= b.x + b.w &&
          this.mouse.y >= b.y && this.mouse.y <= b.y + b.h) return b.id;
    }
    return null;
  }

  hoveredButton() {
    for (const b of this.buttons) {
      if (this.mouse.x >= b.x && this.mouse.x <= b.x + b.w &&
          this.mouse.y >= b.y && this.mouse.y <= b.y + b.h) return b.id;
    }
    return null;
  }

  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
    this.buttons = [];
  }
}
