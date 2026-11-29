// Tumbleforge physics: a small Verlet engine written for this game.
// Particles carry position and previous position; velocity is implicit, which
// makes joints and breakage stable. Constraints are distance links, springs,
// ropes (one-way links) and pins (links to a fixed point). Shapes are built
// from particles + constraints by world.js; this file only moves them.
import { WORLD } from './config.js';

export class Particle {
  constructor(x, y, radius, mass, material) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.radius = radius;
    this.invMass = mass > 0 ? 1 / mass : 0;
    this.material = material;
    this.dead = false;
    // Last impact speed, read by the renderer and the sound layer.
    this.impact = 0;
  }
  get vx() {
    return this.x - this.px;
  }
  get vy() {
    return this.y - this.py;
  }
  speed() {
    return Math.hypot(this.vx, this.vy);
  }
}

// A link between two particles, or between one particle and a fixed anchor.
// kind: 'rigid' (beam/box edge), 'spring', 'rope' (slack allowed), 'pin'.
export class Constraint {
  constructor(a, b, rest, kind, material, breakable) {
    this.a = a;
    this.b = b; // null means a fixed anchor point
    this.ax = b === null ? 0 : 0;
    this.ay = b === null ? 0 : 0;
    this.rest = rest;
    this.kind = kind;
    this.material = material;
    this.breakable = breakable;
    this.broken = false;
    this.strain = 0;
  }
  static pin(particle, x, y, material) {
    const c = new Constraint(particle, null, 0, 'pin', material, false);
    c.ax = x;
    c.ay = y;
    return c;
  }
}

export class Engine {
  constructor() {
    this.particles = [];
    this.constraints = [];
    this.gravity = WORLD.gravity;
    this.wind = 0;
    this.time = 0;
    this.brokenThisStep = [];
    this.impacts = [];
  }

  addParticle(p) {
    this.particles.push(p);
    return p;
  }

  addConstraint(c) {
    this.constraints.push(c);
    return c;
  }

  // Radial blast: pushes particles away, harder the closer they are.
  explode(x, y, radius, power) {
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 1) continue;
      const fall = 1 - d / radius;
      const push = power * fall * fall;
      p.px -= (dx / d) * push;
      p.py -= (dy / d) * push;
    }
  }

  step(dt) {
    const g = this.gravity * dt * dt;
    const w = this.wind * dt * dt;
    for (const p of this.particles) {
      if (p.invMass === 0 || p.dead) continue;
      const nx = p.x + (p.x - p.px) * 0.995 + w;
      const ny = p.y + (p.y - p.py) * 0.995 + g;
      p.px = p.x;
      p.py = p.y;
      p.x = nx;
      p.y = ny;
    }
    this.solveConstraints();
    this.collide();
    this.time += dt;
  }

  solveConstraints() {
    for (let iter = 0; iter < WORLD.iterations; iter += 1) {
      for (const c of this.constraints) {
        if (c.broken) continue;
        const a = c.a;
        if (c.kind === 'pin') {
          a.x = c.ax;
          a.y = c.ay;
          a.px = c.ax;
          a.py = c.ay;
          continue;
        }
        const b = c.b;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d < 0.0001) continue;
        if (c.kind === 'rope' && d <= c.rest) continue;
        const diff = (d - c.rest) / d;
        const stiff = c.kind === 'spring' ? 0.35 : 1;
        const wa = a.invMass;
        const wb = b.invMass;
        const sum = wa + wb;
        if (sum === 0) continue;
        const k = stiff * diff / sum;
        const ox = dx * k;
        const oy = dy * k;
        a.x += ox * wa;
        a.y += oy * wa;
        b.x -= ox * wb;
        b.y -= oy * wb;
        // Track strain for breakable links; breakage is applied after the pass.
        // A zero-rest weld has no rest length to strain against, so it never snaps.
        if (c.breakable) {
          c.strain = c.rest > 0.001 ? Math.abs(d - c.rest) / c.rest : 0;
        }
      }
    }
    // Snap over-strained links once, after all passes, so a break reads as one event.
    for (const c of this.constraints) {
      if (c.broken || !c.breakable) continue;
      const limit = WORLD.breakStrain[c.material] ?? WORLD.breakStrain.wood;
      if (c.strain > limit) {
        c.broken = true;
        this.brokenThisStep.push(c);
      }
    }
  }

  // Collisions: particles against the ground (with a chasm gap), the side
  // walls, static ledges, and each other. Static ledges are axis-aligned
  // boxes defined by the world as {x0,y0,x1,y1}.
  collide() {
    this.impacts.length = 0;
    const ledges = this.ledges ?? [];
    for (const p of this.particles) {
      if (p.dead) continue;
      const r = p.radius;
      // Floor, with the chasm cut out of it.
      const overChasm = p.x > this.chasmX0 && p.x < this.chasmX1;
      if (!overChasm && p.y + r > WORLD.groundY) {
        const impact = Math.abs(p.vy);
        p.y = WORLD.groundY - r;
        p.py = p.y + p.vy * -restitutionOf(p);
        if (impact > 6) this.impacts.push({ p, speed: impact });
      }
      // Chasm floor, far below, so things that fall in are lost, not stuck.
      if (overChasm && p.y + r > WORLD.groundY + 260) {
        p.dead = true;
      }
      // Walls and ceiling.
      if (p.x - r < 0) {
        p.x = r;
        p.px = p.x + p.vx * restitutionOf(p);
      }
      if (p.x + r > WORLD.width) {
        p.x = WORLD.width - r;
        p.px = p.x + p.vx * restitutionOf(p);
      }
      if (p.y - r < 0) {
        p.y = r;
        p.py = p.y + p.vy * restitutionOf(p);
      }
      // Static ledges.
      for (const ledge of ledges) {
        if (p.x + r < ledge.x0 || p.x - r > ledge.x1 || p.y + r < ledge.y0 || p.y - r > ledge.y1) continue;
        const pushLeft = p.x + r - ledge.x0;
        const pushRight = ledge.x1 - (p.x - r);
        const pushUp = p.y + r - ledge.y0;
        const pushDown = ledge.y1 - (p.y - r);
        const m = Math.min(pushLeft, pushRight, pushUp, pushDown);
        if (m === pushUp) {
          p.y = ledge.y0 - r;
          p.py = p.y + p.vy * -restitutionOf(p);
        } else if (m === pushDown) {
          p.y = ledge.y1 + r;
          p.py = p.y + p.vy * -restitutionOf(p);
        } else if (m === pushLeft) {
          p.x = ledge.x0 - r;
          p.px = p.x + p.vx * restitutionOf(p);
        } else {
          p.x = ledge.x1 + r;
          p.px = p.x + p.vx * restitutionOf(p);
        }
      }
    }
    // Particle-particle: push overlapping circles apart by inverse mass.
    const list = this.particles;
    for (let i = 0; i < list.length; i += 1) {
      const a = list[i];
      if (a.dead) continue;
      for (let j = i + 1; j < list.length; j += 1) {
        const b = list[j];
        if (b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        const overlap = (min - d) / d;
        const wa = a.invMass;
        const wb = b.invMass;
        const sum = wa + wb;
        if (sum === 0) continue;
        const k = overlap / sum;
        a.x -= dx * k * wa;
        a.y -= dy * k * wa;
        b.x += dx * k * wb;
        b.y += dy * k * wb;
      }
    }
    // Particles against rigid links as capsules, so a beam is solid along its
    // whole length: a ball or a box rests on a beam instead of slipping
    // through between the beam's two end particles. Ropes and springs are
    // not rigid, so they stay pass-through; a link's own endpoints skip it.
    // The push uses the side the particle came from (its previous position):
    // a fast particle that crosses the link's centreline in one step is put
    // back on its entry side, never shoved through to the other side.
    for (const c of this.constraints) {
      if (c.broken || c.kind !== 'rigid' || c.b === null) continue;
      const ax = c.a.x;
      const ay = c.a.y;
      const dx = c.b.x - ax;
      const dy = c.b.y - ay;
      const len2 = dx * dx + dy * dy;
      if (len2 < 0.0001) continue;
      for (const p of list) {
        if (p.dead || p === c.a || p === c.b) continue;
        let t = ((p.x - ax) * dx + (p.y - ay) * dy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = ax + dx * t;
        const cy = ay + dy * t;
        const ox = p.x - cx;
        const oy = p.y - cy;
        const minD = p.radius + 3;
        const d2 = ox * ox + oy * oy;
        if (d2 >= minD * minD || d2 < 0.0001) continue;
        // Unit normal from the link to the particle's previous position: the
        // side it entered from.
        let tp = ((p.px - ax) * dx + (p.py - ay) * dy) / len2;
        tp = tp < 0 ? 0 : tp > 1 ? 1 : tp;
        let nx = p.px - (ax + dx * tp);
        let ny = p.py - (ay + dy * tp);
        const nl = Math.hypot(nx, ny);
        if (nl < 0.0001) {
          nx = ox;
          ny = oy;
        } else {
          nx /= nl;
          ny /= nl;
        }
        if (ox * nx + oy * ny < 0) {
          // Crossed the centreline this step: put it back on its entry side.
          p.x = cx + nx * minD;
          p.y = cy + ny * minD;
        } else {
          const d = Math.sqrt(d2);
          const push = (minD - d) / d;
          p.x += ox * push;
          p.y += oy * push;
        }
      }
    }
  }

  // Remove dead particles and broken constraints; returns counts for the HUD.
  sweep() {
    let deadParticles = 0;
    let deadConstraints = 0;
    this.particles = this.particles.filter((p) => {
      if (p.dead) {
        deadParticles += 1;
        return false;
      }
      return true;
    });
    this.constraints = this.constraints.filter((c) => {
      if (c.broken || c.a.dead || (c.b !== null && c.b.dead)) {
        deadConstraints += 1;
        return false;
      }
      return true;
    });
    return { deadParticles, deadConstraints };
  }
}

function restitutionOf(p) {
  return WORLD.material[p.material]?.restitution ?? 0.25;
}
