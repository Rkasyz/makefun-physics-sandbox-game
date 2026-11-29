// The screenshot scenes behind ?shot=build|collapse|flight|play. Each one
// builds a real scene with the game's own builders, then plays the real
// physics forward a fixed number of steps, so the frame is what a short
// session of play really looks like — and the same seed always gives the
// same frame.
import { WORLD, STAGE } from './config.js';
import { makeRng } from './random.js';

const STEP = WORLD.step;

/** Run the world forward `seconds` of simulation. */
function play(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP);
}

function addBeam(world, x0, y0, x1, y1, material) {
  const part = world.makeBeam(x0, y0, x1, y1, material);
  if (part) world.addPart(part);
  return part;
}

function addBall(world, x, y, material) {
  const part = world.makeBall(x, y, material);
  world.addPart(part);
  return part;
}

function addBox(world, x, y, material) {
  const part = world.makeBox(x, y, material);
  world.addPart(part);
  return part;
}

function addWheel(world, x, y, material) {
  const part = world.makeWheel(x, y, material);
  world.addPart(part);
  return part;
}

/** A little two-wheel cart: one connected chassis (an A-frame chain with a
 * deck link), two motor wheels welded to its hubs, a ball passenger. */
function addCart(world, x, y, material) {
  const w1 = addWheel(world, x - 46, y + 26, material);
  const w2 = addWheel(world, x + 46, y + 26, material);
  const chassis = world.makeBeamChain([[x - 46, y + 26], [x, y - 18], [x + 46, y + 26]], material);
  if (chassis) {
    world.addPart(chassis);
    const deck = world.linkParticles(chassis.joints[0], chassis.joints[2], material);
    if (deck) world.addPart(deck);
    for (const [hub, joint] of [[w1.particles[0], chassis.joints[0]], [w2.particles[0], chassis.joints[2]]]) {
      const weld = world.linkParticles(hub, joint, material, false);
      if (weld) world.addPart(weld);
    }
  }
  const ball = addBall(world, x, y - 34, 'rubber');
  return ball;
}

/** A plank bridge across the chasm: one connected deck with a truss peak,
 * pinned at both ends so it holds the crate. The truss is skipped when a
 * heavy load will be dropped dead-centre on the deck (the peak particle
 * would take the whole impact and drag the deck down with it). */
function buildBridge(world, material, withTruss = true) {
  const { x0, x1 } = STAGE.chasm;
  const y = WORLD.groundY - 14;
  const deck = [];
  const n = 5;
  for (let i = 0; i <= n; i += 1) {
    deck.push([x0 - 20 + ((x1 - x0 + 40) * i) / n, y]);
  }
  const chain = world.makeBeamChain(deck, material);
  if (!chain) return;
  world.addPart(chain);
  if (withTruss) {
    const truss = world.makeTruss(chain, 2, 3, (x0 + x1) / 2, y - 56, material);
    if (truss) world.addPart(truss);
  }
  world.pinAt(deck[0][0], deck[0][1]);
  world.pinAt(deck[n][0], deck[n][1]);
}

/** A lattice tower: two steel posts with wooden rungs and diagonals, pinned
 * at its base so it stands while the screenshot is staged. */
function buildTower(world, rng, x, baseY, floors) {
  const left = [];
  const right = [];
  for (let f = 0; f <= floors; f += 1) {
    left.push([x, baseY - f * 48]);
    right.push([x + 56, baseY - f * 48]);
  }
  const postL = world.makeBeamChain(left, 'steel');
  const postR = world.makeBeamChain(right, 'steel');
  if (!postL || !postR) return;
  world.addPart(postL);
  world.addPart(postR);
  for (let f = 0; f < floors; f += 1) {
    const rung = world.linkParticles(postL.joints[f], postR.joints[f], 'wood');
    if (rung) world.addPart(rung);
    const diag = world.linkParticles(postL.joints[f], postR.joints[f + 1], 'wood');
    if (diag) world.addPart(diag);
  }
  world.pinAt(x, baseY);
  world.pinAt(x + 56, baseY);
  void rng;
}

/**
 * Set `world` to the named scene and return the overlay text to show over it.
 * Unknown names stage the cover scene.
 */
export function stageShot(name, world) {
  const rng = makeRng(20261129);
  if (name === 'collapse') {
    // A tall tower, settled, then a gentler bomb at its foot: caught mid-collapse.
    buildTower(world, rng, 700, WORLD.groundY - 24, 6);
    addBox(world, 300, WORLD.groundY - 24, 'rubber');
    addBall(world, 420, 500, 'rubber');
    addBall(world, 480, 380, 'wood');
    play(world, 1.2);
    world.bomb(740, WORLD.groundY - 120, 13);
    play(world, 0.35);
    return { banner: 'BOOM! The tower comes down' };
  }
  if (name === 'flight') {
    // A cart launched off a beam ramp, flying over the chasm.
    addBeam(world, 380, WORLD.groundY - 10, 620, WORLD.groundY - 150, 'steel');
    world.pinAt(620, WORLD.groundY - 150);
    const cart = addCart(world, 540, WORLD.groundY - 230, 'steel');
    // Give the cart a running start up the ramp.
    for (const p of cart.particles) {
      p.px = p.x - 9;
      p.py = p.y + 1;
    }
    for (const part of world.parts) {
      if (part.kind === 'wheel') {
        for (const p of part.particles) {
          p.px = p.x - 9;
          p.py = p.y + 1;
        }
      }
    }
    addBall(world, 900, 300, 'rubber');
    addBall(world, 1020, 420, 'wood');
    play(world, 0.5);
    return { banner: 'Full send over the gap!' };
  }
  if (name === 'play') {
    // The bridge challenge, solved: crate resting on a triangulated bridge,
    // a ball dropping into the target ring, wheels rolling in.
    buildBridge(world, 'wood', false);
    // Set the crate down gently, just above the deck, so it settles on the bridge.
    world.spawnCrate(STAGE.chasm.x0 + (STAGE.chasm.x1 - STAGE.chasm.x0) / 2, WORLD.groundY - 70);
    // A small shelf under the target ring, so a dropped ball can rest in it.
    world.ledges.push({ x0: 1360, y0: 748, x1: 1480, y1: 762 });
    addBall(world, 1400, 480, 'rubber');
    addBall(world, 1340, 380, 'wood');
    addWheel(world, 300, WORLD.groundY - 40, 'rubber');
    addWheel(world, 420, WORLD.groundY - 40, 'wood');
    addBox(world, 180, WORLD.groundY - 24, 'wood');
    play(world, 3.2);
    return { banner: 'Bridge held — crate safe!' };
  }
  // Cover: a busy sandbox mid-play — bridge, tower reaching for the flag,
  // a rolling cart, balls in the air.
  buildBridge(world, 'wood');
  buildTower(world, rng, 1240, WORLD.groundY - 24, 5);
  addCart(world, 300, WORLD.groundY - 60, 'steel');
  addBall(world, 520, 260, 'rubber');
  addBall(world, 580, 180, 'wood');
  addBall(world, 1080, 300, 'rubber');
  addBox(world, 180, WORLD.groundY - 24, 'wood');
  addBox(world, 240, WORLD.groundY - 24, 'steel');
  play(world, 2.6);
  return { banner: 'Build it. Break it. Launch it.' };
}
