// Tumbleforge: the game loop, the toolbar, and the mouse. The physics lives
// in physics.js, the parts in world.js, the drawing in render.js; this file
// wires them together and owns the DOM.
import { WORLD, TOOLS, MATERIALS, CHALLENGES } from './config.js';
import { World } from './world.js';
import { Input } from './input.js';
import { drawWorld } from './render.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const scoreEl = document.getElementById('score');
const partsEl = document.getElementById('parts');
const bannerEl = document.getElementById('banner');
const challengeListEl = document.getElementById('challenge-list');

const world = new World();
const sounds = new SoundBank();
// Exposed for play-testing and debugging from the browser console.
window.__tumbleforge = { world, input: null };
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seedParam = params.get('seed');

let view = { scale: 1, ox: 0, oy: 0 };
let paused = false;
let gravityOn = true;
let windOn = false;
let bannerTimer = 0;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function toWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  return {
    x: (x - view.ox) / view.scale,
    y: (y - view.oy) / view.scale,
  };
}

const input = new Input(canvas, toWorld);

// --- Toolbar ---------------------------------------------------------------
const TOOL_ICONS = {
  grab: '✋', beam: '📏', ball: '🔴', box: '🟧', wheel: '🛞',
  rope: '🪢', spring: '🌀', pin: '📌', bomb: '💣', erase: '🧽',
};
const toolbarEl = document.getElementById('toolbar');
for (const tool of Object.values(TOOLS)) {
  const btn = document.createElement('button');
  btn.className = 'tool';
  btn.id = `tool-${tool.id}`;
  btn.title = `${tool.label} (${tool.key}) — ${tool.hint}`;
  btn.innerHTML = `<span class="icon">${TOOL_ICONS[tool.id] ?? '•'}</span><span class="tlabel">${tool.label}</span><span class="tkey">${tool.key}</span>`;
  btn.addEventListener('click', () => input.setTool(tool.id));
  toolbarEl.appendChild(btn);
}
const sep = document.createElement('div');
sep.className = 'sep';
toolbarEl.appendChild(sep);
for (const material of MATERIALS) {
  const m = WORLD.material[material];
  const sw = document.createElement('button');
  sw.className = 'swatch';
  sw.id = `mat-${material}`;
  sw.title = m.name;
  sw.style.background = m.color;
  sw.addEventListener('click', () => input.setMaterial(material));
  toolbarEl.appendChild(sw);
}
function refreshToolbar() {
  for (const tool of Object.values(TOOLS)) {
    document.getElementById(`tool-${tool.id}`)?.classList.toggle('active', input.tool === tool.id);
  }
  for (const material of MATERIALS) {
    document.getElementById(`mat-${material}`)?.classList.toggle('active', input.material === material);
  }
  const tool = TOOLS[input.tool];
  statusEl.textContent = `${tool.label}: ${tool.hint}`;
}
input.on('tool', refreshToolbar);
input.on('material', refreshToolbar);
refreshToolbar();

// --- Challenge panel -------------------------------------------------------
const challengeEls = new Map();
for (const ch of CHALLENGES) {
  const el = document.createElement('div');
  el.className = 'challenge';
  el.innerHTML = `<div class="cname">${ch.name} · ${ch.score} pts</div><div class="cblurb">${ch.blurb}</div><div class="cbar"><i></i></div>`;
  challengeListEl.appendChild(el);
  challengeEls.set(ch.id, el);
}
function refreshChallenges() {
  for (const ch of world.challenges) {
    const el = challengeEls.get(ch.id);
    if (!el) continue;
    el.classList.toggle('done', ch.done);
    el.querySelector('.cbar i').style.width = `${Math.min(100, (ch.progress / ch.hold) * 100)}%`;
  }
}
world.onChallengeDone = (ch) => {
  sounds.chime();
  showBanner(`${ch.name} complete! +${ch.score} pts`);
};

// --- Top bar buttons ---------------------------------------------------------
const pauseBtn = document.getElementById('btn-pause');
const gravityBtn = document.getElementById('btn-gravity');
const windBtn = document.getElementById('btn-wind');
const soundBtn = document.getElementById('btn-sound');

function setPaused(value) {
  paused = value;
  pauseBtn.textContent = paused ? '▶ Play' : '⏸ Pause';
}
function setGravity(value) {
  gravityOn = value;
  world.engine.gravity = gravityOn ? WORLD.gravity : 0;
  gravityBtn.textContent = `🌍 Gravity: ${gravityOn ? 'on' : 'off'}`;
  gravityBtn.classList.toggle('active', !gravityOn);
}
function setWind(value) {
  windOn = value;
  world.engine.wind = windOn ? 260 : 0;
  windBtn.textContent = `💨 Wind: ${windOn ? 'on' : 'off'}`;
  windBtn.classList.toggle('active', windOn);
}
function setMuted(value) {
  sounds.setMuted(value);
  soundBtn.textContent = value ? '🔇 Muted' : '🔊 Sound';
}
pauseBtn.addEventListener('click', () => setPaused(!paused));
document.getElementById('btn-undo').addEventListener('click', () => world.undo());
document.getElementById('btn-clear').addEventListener('click', () => {
  world.snapshot();
  world.clearParts();
});
gravityBtn.addEventListener('click', () => setGravity(!gravityOn));
windBtn.addEventListener('click', () => setWind(!windOn));
soundBtn.addEventListener('click', () => setMuted(!sounds.muted));
input.on('pause', () => setPaused(!paused));
input.on('undo', () => world.undo());
input.on('clear', () => {
  world.snapshot();
  world.clearParts();
});
input.on('gravity', () => setGravity(!gravityOn));
input.on('mute', () => setMuted(!sounds.muted));

// --- Mouse tools ---------------------------------------------------------------
let grabbed = null; // {particle}
let dragFrom = null;

input.on('down', (p) => {
  sounds.ensure();
  const tool = input.tool;
  if (tool === 'grab') {
    const particle = world.particleAt(p.x, p.y);
    if (particle) grabbed = { particle };
    return;
  }
  if (tool === 'beam' || tool === 'rope' || tool === 'spring') {
    dragFrom = p;
    return;
  }
  world.snapshot();
  if (tool === 'ball') {
    world.addPart(world.makeBall(p.x, p.y, input.material));
    sounds.pop();
  } else if (tool === 'box') {
    world.addPart(world.makeBox(p.x, p.y, input.material));
    sounds.pop();
  } else if (tool === 'wheel') {
    world.addPart(world.makeWheel(p.x, p.y, input.material));
    sounds.pop();
  } else if (tool === 'pin') {
    if (world.pinAt(p.x, p.y)) sounds.click();
  } else if (tool === 'bomb') {
    world.bomb(p.x, p.y);
    sounds.boom();
  } else if (tool === 'erase') {
    if (world.eraseAt(p.x, p.y)) sounds.click();
  }
});

input.on('move', (p) => {
  const tool = input.tool;
  if (dragFrom && (tool === 'beam' || tool === 'rope' || tool === 'spring')) {
    const dist = Math.hypot(p.x - dragFrom.x, p.y - dragFrom.y);
    input.ghost = dist < 20 ? null : { type: 'beam', x0: dragFrom.x, y0: dragFrom.y, x1: p.x, y1: p.y };
    return;
  }
  if (tool === 'ball' || tool === 'wheel') {
    input.ghost = { type: 'circle', x: p.x, y: p.y, r: tool === 'wheel' ? WORLD.wheelRadius : WORLD.ballRadius };
  } else if (tool === 'box') {
    input.ghost = { type: 'box', x: p.x, y: p.y, s: WORLD.boxSize };
  } else {
    input.ghost = null;
  }
});

input.on('up', (p) => {
  grabbed = null;
  if (!dragFrom) return;
  const start = dragFrom;
  dragFrom = null;
  input.ghost = null;
  const tool = input.tool;
  const dist = Math.hypot(p.x - start.x, p.y - start.y);
  if (dist < 20) return;
  world.snapshot();
  if (tool === 'beam') {
    const part = world.makeBeam(start.x, start.y, p.x, p.y, input.material);
    if (part) {
      world.addPart(part);
      sounds.pop();
    }
  } else if (tool === 'rope') {
    const part = world.makeRope(start.x, start.y, p.x, p.y);
    if (part) {
      world.addPart(part);
      sounds.pop();
    }
  } else if (tool === 'spring') {
    const part = world.makeSpring(start.x, start.y, p.x, p.y);
    if (part) {
      world.addPart(part);
      sounds.pop();
    }
  }
});

// --- Banner --------------------------------------------------------------------
function showBanner(text, seconds = 3) {
  bannerEl.textContent = text;
  bannerEl.style.display = 'block';
  bannerTimer = seconds;
}

// --- Starter scene ---------------------------------------------------------------
function starterScene() {
  // A small welcome build so the first frame already shows a sandbox at work.
  // Everything spawns on solid ground: the crate waits by the chasm's edge
  // for the player to bridge across to it, the wheel rolls on the right.
  const beam = (x0, y0, x1, y1, m) => {
    const part = world.makeBeam(x0, y0, x1, y1, m);
    if (part) world.addPart(part);
  };
  beam(180, 700, 420, 640, 'wood');
  beam(420, 640, 420, 760, 'wood');
  beam(180, 700, 180, 760, 'wood');
  world.addPart(world.makeBall(300, 560, 'rubber'));
  world.addPart(world.makeBox(520, WORLD.groundY - 24, 'wood'));
  world.addPart(world.makeWheel(1120, WORLD.groundY - 40, 'steel'));
  world.spawnCrate(590, WORLD.groundY - 24);
}

// --- Main loop ---------------------------------------------------------------------
let last = performance.now();
let acc = 0;
let frames = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused) {
    acc += dt;
    while (acc >= WORLD.step) {
      // Grabbed particle follows the mouse on a stiff spring.
      if (grabbed && !grabbed.particle.dead) {
        const p = grabbed.particle;
        const mx = input.mouse.x;
        const my = input.mouse.y;
        p.px += (mx - p.x) * 0.35;
        p.py += (my - p.y) * 0.35;
      }
      world.step(WORLD.step);
      acc -= WORLD.step;
    }
    // Sounds for hard impacts and snapped beams.
    for (const hit of world.engine.impacts) sounds.thud(hit.speed);
    if (world.lastBroken > 0) sounds.snap();
  }
  view = drawWorld(ctx, world, { width: canvas.clientWidth, height: canvas.clientHeight }, input.ghost, 46);
  scoreEl.innerHTML = `${world.score} <small>pts</small>`;
  partsEl.textContent = `${world.partCount()} parts`;
  refreshChallenges();
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) bannerEl.style.display = 'none';
  }
  frames += 1;
  if (!shotName) requestAnimationFrame(frame);
}

// --- Boot --------------------------------------------------------------------------
if (shotName) {
  // Screenshot mode: stage the scene synchronously, draw one frame, stop.
  const { banner } = stageShot(shotName, world);
  if (banner) showBanner(banner, 999);
  // Let the banner paint, then freeze on a single rendered frame.
  setPaused(false);
  view = drawWorld(ctx, world, { width: canvas.clientWidth, height: canvas.clientHeight }, null, 70);
  refreshChallenges();
  scoreEl.innerHTML = `${world.score} <small>pts</small>`;
  partsEl.textContent = `${world.partCount()} parts`;
  window.__tumbleforgeReady = true;
  document.title = `Tumbleforge shot ${shotName}`;
  void seedParam;
} else {
  starterScene();
  showBanner('Build it. Break it. Launch it.', 4);
  requestAnimationFrame(frame);
}
