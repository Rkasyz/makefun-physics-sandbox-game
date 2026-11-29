// Tumbleforge renderer: draws the world on one canvas. Materials get texture
// and weight (grain on wood, rivets on steel, shine on rubber), force shows as
// motion streaks, debris and shockwave rings, so a still frame still reads
// as a physics scene in motion.
import { WORLD, STAGE, COLORS } from './config.js';

export function drawWorld(ctx, world, view, ghost, lift = 0) {
  const { width, height } = view;
  const scale = Math.min(width / WORLD.width, height / WORLD.height);
  const ox = (width - WORLD.width * scale) / 2;
  const oy = (height - WORLD.height * scale) / 2 - lift;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  drawSky(ctx);
  drawHills(ctx);
  drawGround(ctx);
  drawStageMarks(ctx, world);
  drawParts(ctx, world);
  drawDebris(ctx, world);
  drawRings(ctx, world);
  if (ghost) drawGhost(ctx, ghost);
  ctx.restore();
  return { scale, ox, oy };
}

function drawSky(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  g.addColorStop(0, COLORS.skyTop);
  g.addColorStop(0.7, COLORS.skyBottom);
  g.addColorStop(1, '#ffe9b8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  // Sun with a soft halo.
  ctx.fillStyle = 'rgba(255, 236, 160, 0.9)';
  ctx.beginPath();
  ctx.arc(1380, 110, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 236, 160, 0.25)';
  ctx.beginPath();
  ctx.arc(1380, 110, 78, 0, Math.PI * 2);
  ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  cloud(ctx, 220, 120, 1);
  cloud(ctx, 700, 80, 0.7);
  cloud(ctx, 1120, 170, 0.85);
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 26 * s, 0, Math.PI * 2);
  ctx.arc(x + 28 * s, y + 6 * s, 20 * s, 0, Math.PI * 2);
  ctx.arc(x - 30 * s, y + 8 * s, 18 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawHills(ctx) {
  ctx.fillStyle = COLORS.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, WORLD.groundY);
  ctx.quadraticCurveTo(300, 640, 640, WORLD.groundY);
  ctx.quadraticCurveTo(1000, 660, 1600, WORLD.groundY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.hillNear;
  ctx.beginPath();
  ctx.moveTo(0, WORLD.groundY);
  ctx.quadraticCurveTo(500, 720, 900, WORLD.groundY);
  ctx.quadraticCurveTo(1300, 740, 1600, WORLD.groundY);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx) {
  const { x0, x1 } = STAGE.chasm;
  ctx.fillStyle = COLORS.ground;
  ctx.fillRect(0, WORLD.groundY, x0, WORLD.height - WORLD.groundY);
  ctx.fillRect(x1, WORLD.groundY, WORLD.width - x1, WORLD.height - WORLD.groundY);
  // Grassy top edge.
  ctx.fillStyle = COLORS.groundTop;
  ctx.fillRect(0, WORLD.groundY - 6, x0, 10);
  ctx.fillRect(x1, WORLD.groundY - 6, WORLD.width - x1, 10);
  ctx.fillStyle = '#5da24a';
  ctx.fillRect(0, WORLD.groundY - 10, x0, 6);
  ctx.fillRect(x1, WORLD.groundY - 10, WORLD.width - x1, 6);
  // Chasm walls and the dark pit.
  ctx.fillStyle = COLORS.chasm;
  ctx.fillRect(x0, WORLD.groundY, x1 - x0, WORLD.height - WORLD.groundY);
  ctx.fillStyle = '#2a1d10';
  ctx.fillRect(x0 + 8, WORLD.groundY + 30, x1 - x0 - 16, WORLD.height - WORLD.groundY - 30);
  // Warning stripes on the chasm lips.
  stripe(ctx, x0 - 34, WORLD.groundY - 12, 34, 12);
  stripe(ctx, x1, WORLD.groundY - 12, 34, 12);
  // Faint build grid, so placement reads as a sandbox.
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= WORLD.width; x += 80) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD.groundY);
  }
  for (let y = 0; y <= WORLD.groundY; y += 80) {
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD.width, y);
  }
  ctx.stroke();
}

function stripe(ctx, x, y, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#f7c948';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#222';
  for (let i = -h; i < w; i += 14) {
    ctx.beginPath();
    ctx.moveTo(x + i, y + h);
    ctx.lineTo(x + i + 7, y);
    ctx.lineTo(x + i + 14, y);
    ctx.lineTo(x + i + 7, y + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawStageMarks(ctx, world) {
  // Ledges.
  for (const ledge of world.ledges) {
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(ledge.x0, ledge.y0, ledge.x1 - ledge.x0, ledge.y1 - ledge.y0);
    ctx.fillStyle = '#9c7648';
    ctx.fillRect(ledge.x0, ledge.y0, ledge.x1 - ledge.x0, 4);
  }
  // Golden flag for the tower challenge.
  const flag = STAGE.flag;
  const towerDone = world.challenges.find((c) => c.id === 'tower')?.done;
  ctx.strokeStyle = '#5d4a2a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(flag.x, flag.y + 130);
  ctx.lineTo(flag.x, flag.y);
  ctx.stroke();
  ctx.fillStyle = towerDone ? '#37c978' : '#f7c948';
  ctx.beginPath();
  ctx.moveTo(flag.x, flag.y);
  ctx.lineTo(flag.x + 52, flag.y + 14);
  ctx.lineTo(flag.x, flag.y + 28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5d4a2a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('SKY FLAG', flag.x - 14, flag.y - 12);
  // Target ring for the launch challenge.
  const t = STAGE.target;
  const targetDone = world.challenges.find((c) => c.id === 'target')?.done;
  ctx.lineWidth = 6;
  ctx.strokeStyle = targetDone ? '#37c978' : '#e94f64';
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.r - 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = targetDone ? '#37c978' : '#e94f64';
  ctx.beginPath();
  ctx.arc(t.x, t.y, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#3a2c1c';
  ctx.fillText('TARGET', t.x - 32, t.y + t.r + 22);
  // Chasm label.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText('THE GAP — bridge it!', (STAGE.chasm.x0 + STAGE.chasm.x1) / 2 - 78, WORLD.groundY + 46);
}

function drawParts(ctx, world) {
  for (const part of world.parts) {
    if (!part.alive()) continue;
    if (part.kind === 'beam') drawBeam(ctx, part);
    else if (part.kind === 'beamchain') drawBeamChain(ctx, part);
    else if (part.kind === 'link' || part.kind === 'truss') drawLink(ctx, part);
    else if (part.kind === 'ball') drawBall(ctx, part);
    else if (part.kind === 'box' || part.kind === 'crate') drawBox(ctx, part);
    else if (part.kind === 'wheel') drawWheel(ctx, part);
    else if (part.kind === 'rope') drawRope(ctx, part);
    else if (part.kind === 'spring') drawSpring(ctx, part);
  }
  // Pins: small steel bolts drawn over whatever they hold.
  ctx.fillStyle = '#3d4451';
  for (const c of world.engine.constraints) {
    if (c.kind !== 'pin' || c.broken) continue;
    ctx.beginPath();
    ctx.arc(c.ax, c.ay, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d7dee8';
    ctx.beginPath();
    ctx.arc(c.ax, c.ay, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d4451';
  }
}

function materialColors(part) {
  const m = WORLD.material[part.material] ?? WORLD.material.wood;
  return m;
}

function drawLink(ctx, part) {
  for (const c of part.constraints) {
    if (c.broken || !c.b || c.b.dead || c.a.dead) continue;
    drawBeamSegment(ctx, c.a, c.b, part.material);
  }
}

function drawBeam(ctx, part) {
  const pts = part.particles;
  for (let i = 0; i < pts.length - 1; i += 1) {
    drawBeamSegment(ctx, pts[i], pts[i + 1], part.material);
  }
}

function drawBeamChain(ctx, part) {
  const pts = part.particles;
  for (let i = 0; i < pts.length - 1; i += 1) {
    drawBeamSegment(ctx, pts[i], pts[i + 1], part.material);
  }
  // Diagonal braces are drawn as thinner struts between the linked particles.
  for (const c of part.constraints) {
    if (c.broken) continue;
    const ia = pts.indexOf(c.a);
    const ib = pts.indexOf(c.b);
    if (ia === -1 || ib === -1 || Math.abs(ia - ib) === 1) continue;
    ctx.save();
    ctx.globalAlpha = 0.85;
    drawBeamSegment(ctx, c.a, c.b, part.material);
    ctx.restore();
  }
}

function drawBeamSegment(ctx, a, b, material) {
  const m = WORLD.material[material] ?? WORLD.material.wood;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(ang);
  const t = WORLD.beamThickness;
  ctx.fillStyle = m.color;
  roundRect(ctx, 0, -t / 2, len, t, t / 2);
  ctx.fill();
  // Grain lines and end caps give the beam weight.
  ctx.strokeStyle = m.dark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(6, -t / 4);
  ctx.lineTo(len - 6, -t / 4);
  ctx.moveTo(6, t / 4);
  ctx.lineTo(len - 6, t / 4);
  ctx.stroke();
  ctx.fillStyle = m.dark;
  ctx.beginPath();
  ctx.arc(0, 0, t / 2 - 1, 0, Math.PI * 2);
  ctx.arc(len, 0, t / 2 - 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(2, -t / 2 + 1, len - 4, 2);
  ctx.restore();
}

function drawBall(ctx, part) {
  const p = part.particles[0];
  const m = materialColors(part);
  const r = part.shape.radius;
  const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
  g.addColorStop(0, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.35, m.color);
  g.addColorStop(1, m.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  // Motion streak when it flies fast.
  const speed = p.speed();
  if (speed > 14) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x - p.vx * 1.6, p.y - p.vy * 1.6);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
}

function drawBox(ctx, part) {
  const pts = part.particles;
  const m = materialColors(part);
  // A box whose corners have flown far apart is breaking up: draw its corners
  // as scattered chunks instead of one stretched quad.
  const s = part.shape.size;
  let stretched = false;
  for (let i = 0; i < 4; i += 1) {
    if (Math.hypot(pts[(i + 1) % 4].x - pts[i].x, pts[(i + 1) % 4].y - pts[i].y) > s * 1.9) stretched = true;
  }
  if (stretched) {
    ctx.fillStyle = m.color;
    for (const p of pts) ctx.fillRect(p.x - 8, p.y - 8, 16, 16);
    ctx.strokeStyle = m.dark;
    ctx.lineWidth = 2;
    for (const p of pts) ctx.strokeRect(p.x - 8, p.y - 8, 16, 16);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = m.color;
  ctx.fill();
  ctx.strokeStyle = m.dark;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Cross brace and rivets.
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.moveTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.stroke();
  if (part.kind === 'crate') {
    const c = part.centre();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CRATE', c.x, c.y + 7);
    ctx.textAlign = 'left';
  }
}

function drawWheel(ctx, part) {
  const hub = part.particles[0];
  const rim = part.particles.slice(1);
  const m = materialColors(part);
  const r = part.shape.radius;
  // Tyre.
  ctx.fillStyle = '#2b2f36';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = m.color;
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, r - 9, 0, Math.PI * 2);
  ctx.fill();
  // Spokes.
  ctx.strokeStyle = m.dark;
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (const p of rim) {
    ctx.moveTo(hub.x, hub.y);
    ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  // Hub cap and a spin marker so rotation reads in a still frame.
  ctx.fillStyle = '#f7c948';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, 9, 0, Math.PI * 2);
  ctx.fill();
  const marker = rim[0];
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(marker.x, marker.y, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawRope(ctx, part) {
  const a = part.anchorA;
  const b = part.anchorB;
  if (!a || !b) return;
  ctx.strokeStyle = '#8a6b3f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  // A rope sags: quadratic curve dipping below the straight line.
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2 + Math.hypot(b.x - a.x, b.y - a.y) * 0.08;
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(mx, my, b.x, b.y);
  ctx.stroke();
}

function drawSpring(ctx, part) {
  const a = part.anchorA;
  const b = part.anchorB;
  if (!a || !b) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.strokeStyle = '#5d6b82';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const coils = 7;
  ctx.moveTo(a.x, a.y);
  for (let i = 1; i < coils; i += 1) {
    const t = i / coils;
    const off = (i % 2 === 0 ? 1 : -1) * 9;
    ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
  }
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function drawDebris(ctx, world) {
  for (const d of world.debris) {
    ctx.globalAlpha = Math.max(0, Math.min(1, d.life));
    ctx.fillStyle = d.color;
    ctx.fillRect(d.x - d.size / 2, d.y - d.size / 2, d.size, d.size);
  }
  ctx.globalAlpha = 1;
}

function drawRings(ctx, world) {
  for (const r of world.rings) {
    ctx.globalAlpha = Math.max(0, r.life) * 0.7;
    ctx.strokeStyle = '#ff9f1c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r * 0.85, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, ghost) {
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  if (ghost.type === 'beam') {
    ctx.beginPath();
    ctx.moveTo(ghost.x0, ghost.y0);
    ctx.lineTo(ghost.x1, ghost.y1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ghost.x0, ghost.y0, 5, 0, Math.PI * 2);
    ctx.arc(ghost.x1, ghost.y1, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (ghost.type === 'circle') {
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (ghost.type === 'box') {
    ctx.strokeRect(ghost.x - ghost.s / 2, ghost.y - ghost.s / 2, ghost.s, ghost.s);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
