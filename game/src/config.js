// Tumbleforge: world and simulation constants. One place for every number the
// physics, the tools and the renderer agree on, so a tweak here stays consistent.
export const WORLD = {
  width: 1600,
  height: 900,
  groundY: 820,
  gravity: 1500,
  // Verlet step: fixed 1/60 s, 3 constraint passes keep beams stiff.
  step: 1 / 60,
  iterations: 3,
  // A constraint snaps when stretched past this fraction of its rest length.
  // Steel holds the hardest, wood gives a little, rubber stretches far.
  breakStrain: { wood: 0.28, steel: 0.2, rubber: 0.6 },
  // Density (mass per unit area) and bounce per material.
  material: {
    wood: { density: 0.00045, restitution: 0.25, color: '#b07a3e', dark: '#8a5a26', name: 'Wood' },
    steel: { density: 0.0011, restitution: 0.1, color: '#8d99ae', dark: '#5d6b82', name: 'Steel' },
    rubber: { density: 0.00035, restitution: 0.72, color: '#e94f64', dark: '#b02a3e', name: 'Rubber' },
  },
  beamThickness: 10,
  ballRadius: 18,
  boxSize: 44,
  wheelRadius: 34,
  maxParts: 400,
};

export const TOOLS = {
  grab: { id: 'grab', label: 'Grab', key: '1', hint: 'Drag parts · flick to throw' },
  beam: { id: 'beam', label: 'Beam', key: '2', hint: 'Drag to lay a beam' },
  ball: { id: 'ball', label: 'Ball', key: '3', hint: 'Click to drop a ball' },
  box: { id: 'box', label: 'Box', key: '4', hint: 'Click to drop a box' },
  wheel: { id: 'wheel', label: 'Wheel', key: '5', hint: 'Click to drop a motor wheel' },
  rope: { id: 'rope', label: 'Rope', key: '6', hint: 'Drag between two points' },
  spring: { id: 'spring', label: 'Spring', key: '7', hint: 'Drag between two points' },
  pin: { id: 'pin', label: 'Pin', key: '8', hint: 'Click a part to pin it down' },
  bomb: { id: 'bomb', label: 'Bomb', key: '9', hint: 'Click to detonate' },
  erase: { id: 'erase', label: 'Erase', key: '0', hint: 'Click a part to remove it' },
};

export const MATERIALS = ['wood', 'steel', 'rubber'];

// The three build goals. Each is checked every step; a goal that stays true for
// its hold time completes and pays its score once.
export const CHALLENGES = [
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    blurb: 'Span the chasm and hold the crate up for 5 s',
    score: 300,
    hold: 5,
  },
  {
    id: 'tower',
    name: 'Touch the Sky',
    blurb: 'Build anything that reaches the golden flag',
    score: 250,
    hold: 3,
  },
  {
    id: 'target',
    name: 'Bullseye Launch',
    blurb: 'Get a ball to rest inside the target ring',
    score: 200,
    hold: 2,
  },
];

// Chasm and target geometry, in world coordinates.
export const STAGE = {
  chasm: { x0: 640, x1: 960, y: WORLD.groundY },
  crate: { x: 790, y: 300 },
  flag: { x: 1330, y: 250 },
  target: { x: 1420, y: 700, r: 52 },
  spawn: { x: 220, y: 200 },
};

export const COLORS = {
  skyTop: '#7ec8f7',
  skyBottom: '#d8f0ff',
  hillFar: '#9ccb8f',
  hillNear: '#7fb069',
  ground: '#6b4a2b',
  groundTop: '#8a6238',
  chasm: '#3b2a1a',
  grid: 'rgba(255,255,255,0.10)',
};
