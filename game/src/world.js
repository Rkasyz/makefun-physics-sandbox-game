// Tumbleforge world: parts the player builds, the challenges they chase, and
// the demo scenes the screenshots stage. The engine moves particles; this
// file decides what a beam, a wheel or a bomb is made of.
import { WORLD, CHALLENGES, STAGE } from './config.js';
import { Engine, Particle, Constraint } from './physics.js';
import { makeRng } from './random.js';

let partId = 0;

// A part is a group of particles + constraints with a render shape and a kind.
export class Part {
  constructor(kind, material, particles, constraints, shape) {
    this.id = partId += 1;
    this.kind = kind;
    this.material = material;
    this.particles = particles;
    this.constraints = constraints;
    this.shape = shape; // {type:'beam'|'ball'|'box'|'wheel'|'rope'|'spring', ...}
    this.motor = 0; // wheel spin speed, radians per step
    this.born = 0;
  }
  centre() {
    let x = 0;
    let y = 0;
    for (const p of this.particles) {
      x += p.x;
      y += p.y;
    }
    return { x: x / this.particles.length, y: y / this.particles.length };
  }
  alive() {
    if (this.particles.some((p) => !p.dead)) return true;
    // Ropes, springs, links and trusses may own no particle of their own
    // (their ends attach to other parts), so they live while any link holds.
    return (this.kind === 'rope' || this.kind === 'spring' || this.kind === 'link' || this.kind === 'truss') &&
      this.constraints.some((c) => !c.broken);
  }
}

export class World {
  constructor() {
    this.engine = new Engine();
    this.parts = [];
    this.ledges = [];
    this.debris = []; // {x,y,px,py,life,color,size}
    this.rings = []; // shockwave rings {x,y,r,life,max}
    this.lastBroken = 0;
    this.time = 0;
    this.score = 0;
    this.challenges = CHALLENGES.map((c) => ({ ...c, done: false, progress: 0 }));
    this.undoStack = [];
    this.engine.ledges = this.ledges;
    this.engine.chasmX0 = STAGE.chasm.x0;
    this.engine.chasmX1 = STAGE.chasm.x1;
    this.buildStage();
  }

  buildStage() {
    // Two ledges flank the chasm so a bridge has somewhere to land.
    this.ledges.push({ x0: 560, y0: WORLD.groundY - 14, x1: 640, y1: WORLD.groundY });
    this.ledges.push({ x0: 960, y0: WORLD.groundY - 14, x1: 1040, y1: WORLD.groundY });
    // A high perch on the right for the flag.
    this.ledges.push({ x0: 1290, y0: 300, x1: 1370, y1: 314 });
  }

  massFor(area, material) {
    return Math.max(0.5, area * WORLD.material[material].density);
  }

  addPart(part) {
    for (const p of part.particles) this.engine.addParticle(p);
    for (const c of part.constraints) this.engine.addConstraint(c);
    part.born = this.time;
    this.parts.push(part);
    return part;
  }

  // --- Builders -----------------------------------------------------------
  // A beam is one rigid link between two particles. Beams are solid along
  // their length because the engine also collides particles against every
  // rigid link as a segment (see Engine.collide), so a beam needs no
  // subdivision to hold a ball or a box.
  makeBeam(x0, y0, x1, y1, material) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 24) return null;
    const mass = this.massFor(len * WORLD.beamThickness, material);
    const a = new Particle(x0, y0, WORLD.beamThickness / 2, mass / 2, material);
    const b = new Particle(x1, y1, WORLD.beamThickness / 2, mass / 2, material);
    const link = new Constraint(a, b, len, 'rigid', material, true);
    return new Part('beam', material, [a, b], [link], { type: 'beam' });
  }

  // A chain of beams that SHARE their joint particles, so a bridge deck or a
  // tower lattice is one connected structure instead of loose planks resting
  // on each other. Extra diagonal links (pairs of point indexes) brace it.
  makeBeamChain(points, material, diagonals = []) {
    if (points.length < 2) return null;
    const particles = [];
    const constraints = [];
    let totalLen = 0;
    for (let s = 0; s < points.length - 1; s += 1) {
      totalLen += Math.hypot(points[s + 1][0] - points[s][0], points[s + 1][1] - points[s][1]);
    }
    const mass = this.massFor(Math.max(1, totalLen) * WORLD.beamThickness, material);
    for (const [x, y] of points) {
      particles.push(new Particle(x, y, WORLD.beamThickness / 2, mass / points.length, material));
    }
    for (let i = 0; i < points.length - 1; i += 1) {
      const len = Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
      constraints.push(new Constraint(particles[i], particles[i + 1], len, 'rigid', material, true));
    }
    for (const [i, j] of diagonals) {
      const len = Math.hypot(points[j][0] - points[i][0], points[j][1] - points[i][1]);
      constraints.push(new Constraint(particles[i], particles[j], len, 'rigid', material, true));
    }
    const part = new Part('beamchain', material, particles, constraints, { type: 'beamchain' });
    // The joint particles, one per point the chain was built from, for
    // trusses and rungs that attach to the chain by joint number.
    part.joints = particles;
    return part;
  }

  makeBall(x, y, material) {
    const r = WORLD.ballRadius;
    const mass = this.massFor(Math.PI * r * r, material);
    const p = new Particle(x, y, r, mass, material);
    return new Part('ball', material, [p], [], { type: 'ball', radius: r });
  }

  makeBox(x, y, material) {
    const s = WORLD.boxSize;
    const h = s / 2;
    const mass = this.massFor(s * s, material);
    const m = mass / 8;
    const corner = (cx, cy) => new Particle(cx, cy, 7, m, material);
    const pts = [
      corner(x - h, y - h),
      corner(x + h, y - h),
      corner(x + h, y + h),
      corner(x - h, y + h),
    ];
    // Edge midpoints, so a ball cannot slip through a box's side: the four
    // corners stay first in the list, the renderer draws the quad from them.
    const mid = (a, b) => new Particle((a.x + b.x) / 2, (a.y + b.y) / 2, 7, m, material);
    const mids = [mid(pts[0], pts[1]), mid(pts[1], pts[2]), mid(pts[2], pts[3]), mid(pts[3], pts[0])];
    const edge = (a, b, rest) => new Constraint(a, b, rest, 'rigid', material, true);
    const constraints = [];
    for (let i = 0; i < 4; i += 1) {
      constraints.push(edge(pts[i], mids[i], s / 2));
      constraints.push(edge(mids[i], pts[(i + 1) % 4], s / 2));
    }
    constraints.push(edge(pts[0], pts[2], s * Math.SQRT2));
    constraints.push(edge(pts[1], pts[3], s * Math.SQRT2));
    return new Part('box', material, [...pts, ...mids], constraints, { type: 'box', size: s });
  }

  makeWheel(x, y, material) {
    const r = WORLD.wheelRadius;
    const hub = new Particle(x, y, 8, this.massFor(Math.PI * r * r, material) * 0.4, material);
    const rim = [];
    const links = [];
    const spokes = 8;
    for (let i = 0; i < spokes; i += 1) {
      const a = (i / spokes) * Math.PI * 2;
      const p = new Particle(x + Math.cos(a) * r, y + Math.sin(a) * r, 7,
        this.massFor(Math.PI * r * r, material) * 0.075, material);
      rim.push(p);
      links.push(new Constraint(hub, p, r, 'rigid', material, true));
    }
    for (let i = 0; i < spokes; i += 1) {
      links.push(new Constraint(rim[i], rim[(i + 1) % spokes], 2 * r * Math.sin(Math.PI / spokes), 'rigid', material, true));
    }
    const part = new Part('wheel', material, [hub, ...rim], links, { type: 'wheel', radius: r });
    part.motor = 0.22;
    return part;
  }

  makeRope(x0, y0, x1, y1) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 20) return null;
    const a = this.particleAt(x0, y0) ?? new Particle(x0, y0, 4, 0.2, 'wood');
    const b = this.particleAt(x1, y1) ?? new Particle(x1, y1, 4, 0.2, 'wood');
    const owned = [];
    if (!this.engine.particles.includes(a)) owned.push(a);
    if (!this.engine.particles.includes(b)) owned.push(b);
    const link = new Constraint(a, b, len, 'rope', 'wood', false);
    const part = new Part('rope', 'wood', owned, [link], { type: 'rope', a: { x: x0, y: y0 }, b: { x: x1, y: y1 } });
    part.anchorA = a;
    part.anchorB = b;
    return part;
  }

  makeSpring(x0, y0, x1, y1) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 20) return null;
    const a = this.particleAt(x0, y0) ?? new Particle(x0, y0, 5, 0.4, 'steel');
    const b = this.particleAt(x1, y1) ?? new Particle(x1, y1, 5, 0.4, 'steel');
    const owned = [];
    if (!this.engine.particles.includes(a)) owned.push(a);
    if (!this.engine.particles.includes(b)) owned.push(b);
    const link = new Constraint(a, b, len * 0.8, 'spring', 'steel', false);
    const part = new Part('spring', 'steel', owned, [link], { type: 'spring' });
    part.anchorA = a;
    part.anchorB = b;
    return part;
  }

  // Link two existing particles with a rigid beam (a rung or a brace between
  // two chains, or a weld where two parts meet). The link owns no particle
  // of its own. Coincident particles weld at rest length zero; a weld is
  // unbreakable unless `breakable` is passed true.
  linkParticles(a, b, material, breakable = true) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const link = new Constraint(a, b, len, 'rigid', material, breakable);
    return new Part('link', material, [], [link], { type: 'link' });
  }

  // A peak particle braced to two joints of a chain (a truss peak over a
  // bridge deck). The peak is one particle shared by both braces.
  makeTruss(part, i, j, x, y, material) {
    const peak = new Particle(x, y, WORLD.beamThickness / 2, 1, material);
    const links = [];
    const joints = part.joints ?? part.particles;
    for (const idx of [i, j]) {
      const a = joints[idx];
      const len = Math.hypot(x - a.x, y - a.y);
      links.push(new Constraint(a, peak, len, 'rigid', material, true));
    }
    return new Part('truss', material, [peak], links, { type: 'truss' });
  }
  particleAt(x, y) {
    let best = null;
    let bestD = 26;
    for (const p of this.engine.particles) {
      if (p.dead || p.invMass === 0) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  pinAt(x, y) {
    const p = this.particleAt(x, y);
    if (!p) return null;
    const c = Constraint.pin(p, p.x, p.y, 'steel');
    this.engine.addConstraint(c);
    return c;
  }

  bomb(x, y, power = 26) {
    this.engine.explode(x, y, 190, power);
    this.rings.push({ x, y, r: 10, life: 1, max: 190 });
    const rng = makeRng((Math.random() * 1e9) | 0);
    for (let i = 0; i < 26; i += 1) {
      const a = rng() * Math.PI * 2;
      const s = 4 + rng() * 10;
      this.debris.push({
        x, y,
        px: x - Math.cos(a) * s,
        py: y - Math.sin(a) * s,
        life: 0.7 + rng() * 0.6,
        color: ['#ff9f1c', '#ff5d3b', '#3a3a3a'][i % 3],
        size: 2 + rng() * 4,
      });
    }
  }

  eraseAt(x, y) {
    let best = null;
    let bestD = 40;
    for (const part of this.parts) {
      if (!part.alive()) continue;
      const c = part.centre();
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bestD) {
        bestD = d;
        best = part;
      }
    }
    if (best) this.removePart(best);
    return best;
  }

  removePart(part) {
    for (const p of part.particles) p.dead = true;
    for (const c of part.constraints) c.broken = true;
  }

  // --- Undo / clear -------------------------------------------------------
  snapshot() {
    this.undoStack.push(this.serialize());
    if (this.undoStack.length > 24) this.undoStack.shift();
  }

  serialize() {
    // Only solid parts round-trip through undo; ropes, springs and pins are
    // re-placed by hand (their anchors may belong to other parts).
    return JSON.stringify(this.parts.filter((p) => p.alive() && ['beam', 'beamchain', 'ball', 'box', 'wheel', 'crate'].includes(p.kind)).map((p) => ({
      kind: p.kind,
      material: p.material,
      pts: p.particles.map((q) => [Math.round(q.x), Math.round(q.y)]),
      motor: p.motor,
    })));
  }

  restore(json) {
    const data = JSON.parse(json);
    this.clearParts();
    for (const rec of data) {
      let part = null;
      const [x, y] = rec.pts[0];
      if (rec.kind === 'beam' && rec.pts.length >= 2) {
        part = this.makeBeam(rec.pts[0][0], rec.pts[0][1], rec.pts[1][0], rec.pts[1][1], rec.material);
      } else if (rec.kind === 'beamchain' && rec.pts.length >= 2) {
        part = this.makeBeamChain(rec.pts, rec.material);
      } else if (rec.kind === 'ball') part = this.makeBall(x, y, rec.material);
      else if (rec.kind === 'box') part = this.makeBox(x, y, rec.material);
      else if (rec.kind === 'wheel') part = this.makeWheel(x, y, rec.material);
      if (part) {
        part.motor = rec.motor ?? part.motor;
        this.addPart(part);
      }
    }
  }

  undo() {
    const prev = this.undoStack.pop();
    if (prev === undefined) return false;
    this.restore(prev);
    return true;
  }

  clearParts() {
    for (const part of this.parts) this.removePart(part);
    this.engine.sweep();
    this.parts = this.parts.filter((p) => p.alive());
    this.debris.length = 0;
    this.rings.length = 0;
  }

  // --- Simulation ---------------------------------------------------------
  step(dt) {
    // Motor wheels: spin the rim around the hub by nudging rim velocities.
    for (const part of this.parts) {
      if (part.kind !== 'wheel' || !part.motor || !part.alive()) continue;
      const hub = part.particles[0];
      const spin = part.motor;
      for (let i = 1; i < part.particles.length; i += 1) {
        const p = part.particles[i];
        const dx = p.x - hub.x;
        const dy = p.y - hub.y;
        const d = Math.hypot(dx, dy) || 1;
        const tx = -dy / d;
        const ty = dx / d;
        p.px -= tx * spin * 0.9;
        p.py -= ty * spin * 0.9;
      }
    }
    this.engine.step(dt);
    // Breakage bursts.
    this.lastBroken = this.engine.brokenThisStep.length;
    for (const c of this.engine.brokenThisStep) {
      const mx = (c.a.x + (c.b ? c.b.x : c.a.x)) / 2;
      const my = (c.a.y + (c.b ? c.b.y : c.a.y)) / 2;
      for (let i = 0; i < 5; i += 1) {
        this.debris.push({
          x: mx, y: my,
          px: mx - (Math.random() - 0.5) * 8,
          py: my - (Math.random() - 0.5) * 8,
          life: 0.5 + Math.random() * 0.5,
          color: WORLD.material[c.material]?.color ?? '#b07a3e',
          size: 2 + Math.random() * 3,
        });
      }
    }
    this.engine.brokenThisStep.length = 0;
    // Debris and rings age out.
    const g = WORLD.gravity * dt * dt;
    for (const d of this.debris) {
      const nx = d.x + (d.x - d.px) * 0.98;
      const ny = d.y + (d.y - d.py) * 0.98 + g * 0.4;
      d.px = d.x;
      d.py = d.y;
      d.x = nx;
      d.y = ny;
      d.life -= dt;
    }
    this.debris = this.debris.filter((d) => d.life > 0 && d.y < WORLD.height + 40);
    for (const r of this.rings) {
      r.r += 420 * dt;
      r.life -= dt * 1.6;
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    this.engine.sweep();
    this.parts = this.parts.filter((p) => p.alive());
    this.time += dt;
    this.checkChallenges(dt);
  }

  // --- Challenges ---------------------------------------------------------
  checkChallenges(dt) {
    for (const ch of this.challenges) {
      if (ch.done) continue;
      const ok = this.challengeHolds(ch.id);
      if (ok) {
        ch.progress += dt;
        if (ch.progress >= ch.hold) {
          ch.done = true;
          this.score += ch.score;
          this.onChallengeDone?.(ch);
        }
      } else {
        ch.progress = Math.max(0, ch.progress - dt * 2);
      }
    }
  }

  challengeHolds(id) {
    if (id === 'bridge') {
      // A live part above the chasm floor, and the crate resting on something
      // over the gap (not on the ground, not fallen in).
      const crate = this.parts.find((p) => p.kind === 'crate');
      if (!crate || !crate.alive()) return false;
      const c = crate.centre();
      if (c.x < STAGE.chasm.x0 - 20 || c.x > STAGE.chasm.x1 + 20) return false;
      // The deck sags under the crate, so the bar is "not in the pit", not
      // "above the ground line": a crate in the chasm is dead and gone.
      if (c.y > WORLD.groundY + 60) return false;
      if (crate.centreSpeed() > 30) return false;
      return true;
    }
    if (id === 'tower') {
      // Any live particle above the flag height near the flag post.
      for (const p of this.engine.particles) {
        if (p.dead) continue;
        if (p.x > STAGE.flag.x - 90 && p.x < STAGE.flag.x + 90 && p.y < STAGE.flag.y + 30) return true;
      }
      return false;
    }
    if (id === 'target') {
      for (const p of this.engine.particles) {
        if (p.dead) continue;
        if (Math.hypot(p.x - STAGE.target.x, p.y - STAGE.target.y) < STAGE.target.r - 6) return true;
      }
      return false;
    }
    return false;
  }

  // The crate is a heavy steel box the bridge challenge spawns.
  spawnCrate(x = STAGE.crate.x, y = STAGE.crate.y) {
    const box = this.makeBox(x, y, 'steel');
    box.kind = 'crate';
    box.shape = { ...box.shape, crate: true };
    // Make the crate heavier so a flimsy bridge sags.
    for (const p of box.particles) p.invMass *= 0.45;
    return this.addPart(box);
  }

  partCount() {
    return this.parts.length;
  }
}

// Centre speed helper, attached to Part by the world (kept here to keep the
// Part class small).
Part.prototype.centreSpeed = function centreSpeed() {
  let vx = 0;
  let vy = 0;
  for (const p of this.particles) {
    vx += p.vx;
    vy += p.vy;
  }
  return Math.hypot(vx, vy) / this.particles.length;
};
