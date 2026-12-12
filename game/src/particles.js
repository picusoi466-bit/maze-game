// Lightweight particle bursts: portal sparks, pickup glints, brazier embers
// and the warden's shadow puff. Positions are in tile units so bursts stay
// glued to the maze whatever the cell size; the renderer converts to pixels.

export class ParticleField {
  constructor() {
    this.particles = [];
  }

  /** Emit `count` sparks from a tile-space point with a colour and spread. */
  burst(x, y, { count = 18, color = '#ffd98a', speed = 2.4, life = 0.8, size = 0.07, gravity = -0.6 } = {}) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 0.4,
        age: 0,
        life: life * (0.6 + Math.random() * 0.7),
        color,
        size: size * (0.6 + Math.random() * 0.9),
        gravity,
      });
    }
  }

  /** Slow embers drifting up from a brazier or the exit portal. */
  embers(x, y, color = '#ffb35c') {
    if (Math.random() > 0.35) return;
    this.particles.push({
      x: x + (Math.random() - 0.5) * 0.4,
      y,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.55 - Math.random() * 0.5,
      age: 0,
      life: 1.1 + Math.random() * 0.8,
      color,
      size: 0.045 + Math.random() * 0.04,
      gravity: -0.15,
    });
  }

  update(dt) {
    for (const p of this.particles) {
      p.age += dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 1.4;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  /** Draw with a tile-to-pixel transform supplied by the renderer. */
  draw(ctx, toPixelX, toPixelY, cell) {
    for (const p of this.particles) {
      const fade = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, fade) * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(toPixelX(p.x), toPixelY(p.y), Math.max(1, p.size * cell), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
