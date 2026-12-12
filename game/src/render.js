// Rendering the undercroft: ink-teal stone lit by a warm amber lantern.
// Floors carry per-cell wear from a stable hash, walls are bevelled stone
// segments with moss, and light falls off with distance from the bearer.
// Explored cells stay dimly charted; the unexplored is honest darkness.

import { DIRS, cellIndex, hasWall, inside } from "./maze.js";
import { cellHash, clamp, lerp } from "./rng.js";

export const VIEW = { x: 16, y: 76, w: 896, h: 640 };
export const CELL = 46;

export const PALETTE = {
  ink: "#04100f",
  deepTeal: "#0b2b28",
  stoneDark: "#2a6b5e",
  stone: "#3d9682",
  stoneLight: "#7fc9b2",
  floorA: "#357a6a",
  floorB: "#2b6a5c",
  parchment: "#e8d5a8",
  parchmentDark: "#c9ab6d",
  amber: "#ffb84d",
  amberBright: "#ffd98a",
  brass: "#e8b86a",
  gateGold: "#ffcf5e",
  wisp: "#9fe8ff",
  gem: "#ff7ab8",
  text: "#f3e9cf",
  muted: "#a8c4b8",
};

function parseColor(color) {
  if (color.startsWith("#")) {
    const value = parseInt(color.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }
  const parts = color.match(/\d+/g).map(Number);
  return [parts[0], parts[1], parts[2]];
}

function mix(colorA, colorB, t) {
  const a = parseColor(colorA);
  const b = parseColor(colorB);
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r},${g},${bl})`;
}

export function cameraFor(game) {
  const mazeW = game.maze.cols * CELL;
  const mazeH = game.maze.rows * CELL;
  let camX = game.player.px * CELL + CELL / 2 - VIEW.w / 2;
  let camY = game.player.py * CELL + CELL / 2 - VIEW.h / 2;
  camX = mazeW <= VIEW.w ? (mazeW - VIEW.w) / 2 : clamp(camX, 0, mazeW - VIEW.w);
  camY = mazeH <= VIEW.h ? (mazeH - VIEW.h) / 2 : clamp(camY, 0, mazeH - VIEW.h);
  return { camX, camY };
}

export function cellToScreen(game, cam, x, y) {
  return {
    sx: VIEW.x + x * CELL - cam.camX,
    sy: VIEW.y + y * CELL - cam.camY,
  };
}

// Light at a cell: 1 beside the lantern, fading to the charted dimness of
// explored stone, 0 in the unexplored dark.
export function lightAt(game, x, y) {
  const idx = cellIndex(game.maze, x, y);
  if (!game.explored[idx]) return 0;
  const dx = x - game.player.px;
  const dy = y - game.player.py;
  const dist = Math.hypot(dx, dy);
  const lantern = clamp(1.15 - dist / 4.6, 0, 1);
  return Math.max(0.82, lantern);
}

function drawFloorCell(ctx, game, x, y, sx, sy, light) {
  const checker = (x + y) % 2 === 0;
  const base = checker ? PALETTE.floorA : PALETTE.floorB;
  const warm = mix(base, "#8a6a35", light * 0.38);
  ctx.fillStyle = mix("#071a17", warm, 0.25 + light * 0.75);
  ctx.fillRect(sx, sy, CELL, CELL);
  // Grout lines and worn flagstone corners.
  ctx.strokeStyle = `rgba(3,16,14,${0.35 + light * 0.3})`;
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 0.5, sy + 0.5, CELL - 1, CELL - 1);
  const wear = cellHash(x, y, 7);
  if (wear > 0.55) {
    ctx.fillStyle = `rgba(0,0,0,${0.1 + light * 0.12})`;
    ctx.beginPath();
    ctx.ellipse(
      sx + CELL * (0.25 + wear * 0.5),
      sy + CELL * (0.3 + cellHash(x, y, 8) * 0.4),
      CELL * 0.22,
      CELL * 0.13,
      wear * 3,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  // Speckles and a crack or two, fixed by hash so they never shimmer.
  ctx.fillStyle = `rgba(255,240,200,${light * 0.16})`;
  for (let i = 0; i < 3; i++) {
    const hx = cellHash(x, y, 20 + i);
    const hy = cellHash(x, y, 40 + i);
    ctx.fillRect(sx + 4 + hx * (CELL - 8), sy + 4 + hy * (CELL - 8), 2, 2);
  }
  if (cellHash(x, y, 99) > 0.78) {
    ctx.strokeStyle = `rgba(2,10,9,${0.25 + light * 0.35})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    let px = sx + CELL * cellHash(x, y, 101);
    let py = sy + 4;
    ctx.moveTo(px, py);
    for (let s = 0; s < 3; s++) {
      px += (cellHash(x, y, 110 + s) - 0.5) * 16;
      py += CELL / 3.4;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // Standing water sheen on the lowest stones.
  if (cellHash(x, y, 55) > 0.82) {
    ctx.fillStyle = `rgba(120,220,210,${0.05 + light * 0.13})`;
    ctx.beginPath();
    ctx.ellipse(sx + CELL / 2, sy + CELL * 0.68, CELL * 0.34, CELL * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWallSegment(ctx, x, y, dir, sx, sy, light) {
  const t = 13;
  let rx = sx;
  let ry = sy;
  let rw = CELL;
  let rh = t;
  if (dir.wall === 2) ry = sy + CELL - t;
  if (dir.wall === 1) {
    rx = sx + CELL - t;
    rw = t;
    rh = CELL;
  }
  if (dir.wall === 3) {
    rw = t;
    rh = CELL;
  }
  const face = mix(PALETTE.stoneDark, PALETTE.stoneLight, light * 0.85);
  ctx.fillStyle = mix("#0a2420", face, 0.3 + light * 0.7);
  ctx.fillRect(rx, ry, rw, rh);
  // Bevel highlight on the lantern side, shadow on the far side.
  ctx.fillStyle = `rgba(255,214,140,${light * 0.4})`;
  if (dir.wall === 0) ctx.fillRect(rx, ry + rh - 2.5, rw, 2.5);
  if (dir.wall === 2) ctx.fillRect(rx, ry, rw, 2.5);
  if (dir.wall === 3) ctx.fillRect(rx + rw - 2.5, ry, 2.5, rh);
  if (dir.wall === 1) ctx.fillRect(rx, ry, 2.5, rh);
  ctx.fillStyle = `rgba(0,0,0,${0.28 + light * 0.2})`;
  if (dir.wall === 0) ctx.fillRect(rx, ry, rw, 2);
  if (dir.wall === 2) ctx.fillRect(rx, ry + rh - 2, rw, 2);
  if (dir.wall === 3) ctx.fillRect(rx, ry, 2, rh);
  if (dir.wall === 1) ctx.fillRect(rx + rw - 2, ry, 2, rh);
  // Brick joints along the segment.
  ctx.strokeStyle = `rgba(4,20,17,${0.3 + light * 0.35})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < 3; i++) {
    if (rw > rh) {
      const bx = rx + (rw / 3) * i + (cellHash(x, y, dir.wall * 7 + i) - 0.5) * 4;
      ctx.moveTo(bx, ry + 1);
      ctx.lineTo(bx, ry + rh - 1);
    } else {
      const by = ry + (rh / 3) * i + (cellHash(x, y, dir.wall * 7 + i) - 0.5) * 4;
      ctx.moveTo(rx + 1, by);
      ctx.lineTo(rx + rw - 1, by);
    }
  }
  ctx.stroke();
  // Moss creeping over damp stone.
  if (cellHash(x, y, 300 + dir.wall) > 0.62) {
    ctx.fillStyle = `rgba(84,160,90,${0.12 + light * 0.3})`;
    const mx = rx + rw * cellHash(x, y, 310 + dir.wall);
    const my = ry + rh * cellHash(x, y, 320 + dir.wall);
    ctx.beginPath();
    ctx.ellipse(mx, my, rw > rh ? 9 : 4, rw > rh ? 3.4 : 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- Sprites, all drawn in canvas: no images, no emoji -------------------

export function drawKey(ctx, cx, cy, scale, time, taken) {
  if (taken) return;
  const bob = Math.sin(time * 2.6 + cx * 0.05) * 2.4;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(scale, scale);
  ctx.rotate(-0.5);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 22);
  glow.addColorStop(0, "rgba(255,205,90,0.55)");
  glow.addColorStop(1, "rgba(255,205,90,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(-7, 0, 6.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.amberBright;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-7, 0, 6.5, Math.PI * 0.9, Math.PI * 1.7);
  ctx.stroke();
  ctx.fillStyle = PALETTE.brass;
  ctx.fillRect(-1, -2, 15, 4);
  ctx.fillRect(9, 2, 3.4, 6);
  ctx.fillRect(14.5, 2, 3.4, 8);
  ctx.restore();
}

export function drawGem(ctx, cx, cy, scale, time) {
  const bob = Math.sin(time * 3.1 + cy * 0.07) * 2;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(scale, scale);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 18);
  glow.addColorStop(0, "rgba(255,122,184,0.5)");
  glow.addColorStop(1, "rgba(255,122,184,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.gem;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7, -2);
  ctx.lineTo(0, 11);
  ctx.lineTo(-7, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffd3e8";
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7, -2);
  ctx.lineTo(-7, -2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-7, -2);
  ctx.lineTo(7, -2);
  ctx.moveTo(0, -10);
  ctx.lineTo(0, 11);
  ctx.stroke();
  ctx.restore();
}

export function drawGate(ctx, sx, sy, unlocked, time, keysLeft) {
  const cx = sx + CELL / 2;
  const base = sy + CELL - 3;
  const pulse = 0.5 + Math.sin(time * 2.2) * 0.5;
  ctx.save();
  // Light spilling from the gate onto the floor.
  const spill = ctx.createRadialGradient(cx, sy + CELL * 0.55, 2, cx, sy + CELL * 0.55, CELL * 1.15);
  spill.addColorStop(0, unlocked ? `rgba(255,214,110,${0.5 + pulse * 0.25})` : "rgba(255,190,90,0.28)");
  spill.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = spill;
  ctx.fillRect(sx - CELL * 0.6, sy - CELL * 0.6, CELL * 2.2, CELL * 2.2);
  // Stone arch with a golden door.
  ctx.fillStyle = "#2b2118";
  ctx.beginPath();
  ctx.moveTo(cx - 17, base);
  ctx.lineTo(cx - 17, sy + 16);
  ctx.quadraticCurveTo(cx - 17, sy + 2, cx, sy + 2);
  ctx.quadraticCurveTo(cx + 17, sy + 2, cx + 17, sy + 16);
  ctx.lineTo(cx + 17, base);
  ctx.closePath();
  ctx.fill();
  const doorGrad = ctx.createLinearGradient(cx, sy, cx, base);
  if (unlocked) {
    doorGrad.addColorStop(0, "#fff3c4");
    doorGrad.addColorStop(0.55, PALETTE.gateGold);
    doorGrad.addColorStop(1, "#d98a1f");
  } else {
    doorGrad.addColorStop(0, "#8a6a2f");
    doorGrad.addColorStop(1, "#5d451c");
  }
  ctx.fillStyle = doorGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 12.5, base);
  ctx.lineTo(cx - 12.5, sy + 17);
  ctx.quadraticCurveTo(cx - 12.5, sy + 6, cx, sy + 6);
  ctx.quadraticCurveTo(cx + 12.5, sy + 6, cx + 12.5, sy + 17);
  ctx.lineTo(cx + 12.5, base);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(90,55,10,0.75)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx, sy + 7);
  ctx.lineTo(cx, base);
  ctx.moveTo(cx - 12.5, sy + 24);
  ctx.lineTo(cx + 12.5, sy + 24);
  ctx.stroke();
  if (unlocked) {
    ctx.fillStyle = "rgba(255,255,240,0.9)";
    ctx.fillRect(cx - 1.6, sy + 8, 3.2, base - sy - 8);
  } else {
    // Padlock with the number of keys still owed.
    ctx.fillStyle = "#3a2c14";
    ctx.fillRect(cx - 7, sy + 22, 14, 11);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, sy + 22, 5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = PALETTE.amberBright;
    ctx.font = "bold 10px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(keysLeft), cx, sy + 28);
  }
  ctx.restore();
}

export function drawWisp(ctx, cx, cy, time, seedPhase) {
  const sway = Math.sin(time * 2.4 + seedPhase) * 3;
  const bob = Math.sin(time * 3.3 + seedPhase * 2) * 2.6;
  ctx.save();
  ctx.translate(cx + sway, cy + bob);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 30);
  glow.addColorStop(0, "rgba(159,232,255,0.65)");
  glow.addColorStop(0.45, "rgba(90,190,235,0.28)");
  glow.addColorStop(1, "rgba(90,190,235,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();
  // Tattered flame body.
  const grad = ctx.createRadialGradient(0, -3, 1, 0, 0, 15);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.45, PALETTE.wisp);
  grad.addColorStop(1, "rgba(70,160,220,0.15)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.quadraticCurveTo(10, -6, 8.5, 4);
  ctx.quadraticCurveTo(7, 11, 3, 9);
  ctx.quadraticCurveTo(1, 15, -1.5, 10);
  ctx.quadraticCurveTo(-5, 14, -6.5, 8);
  ctx.quadraticCurveTo(-10, 10, -8.5, 2);
  ctx.quadraticCurveTo(-9, -7, 0, -15);
  ctx.fill();
  // Hollow eyes.
  ctx.fillStyle = "#06304a";
  ctx.beginPath();
  ctx.ellipse(-3.4, -2, 1.7, 2.6, 0, 0, Math.PI * 2);
  ctx.ellipse(3.4, -2, 1.7, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawBearer(ctx, cx, cy, time, facing, moving) {
  const bob = moving ? Math.abs(Math.sin(time * 11)) * 2.6 : Math.sin(time * 2) * 0.9;
  const sway = Math.sin(time * 2.3) * 2.2;
  ctx.save();
  ctx.translate(cx, cy - bob);
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(0, 17 + bob, 13, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  const cloak = ctx.createLinearGradient(0, -16, 0, 18);
  cloak.addColorStop(0, "#7a4a2b");
  cloak.addColorStop(0.55, "#5d3720");
  cloak.addColorStop(1, "#3d2415");
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.quadraticCurveTo(11, -14, 12, -2);
  ctx.quadraticCurveTo(14, 10, 11, 17);
  ctx.quadraticCurveTo(5, 14.5, 0, 17);
  ctx.quadraticCurveTo(-5, 14.5, -11, 17);
  ctx.quadraticCurveTo(-14, 10, -12, -2);
  ctx.quadraticCurveTo(-11, -14, 0, -17);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,190,110,0.5)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-10, 14);
  ctx.quadraticCurveTo(0, 17.5, 10, 14);
  ctx.stroke();
  // Hood and face in lantern light.
  ctx.fillStyle = "#8a5a34";
  ctx.beginPath();
  ctx.arc(0, -11, 8.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f0c08a";
  ctx.beginPath();
  ctx.arc(facing * 1.6, -10, 5.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4a2c18";
  ctx.beginPath();
  ctx.arc(facing * 1.6, -13.4, 5.8, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#2b1a0e";
  ctx.beginPath();
  ctx.arc(facing * 1.6 - 2, -10, 0.9, 0, Math.PI * 2);
  ctx.arc(facing * 1.6 + 2, -10, 0.9, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out to one side and swaying as she walks.
  const lx = 14 + sway;
  const ly = 3 + Math.abs(sway) * 0.6;
  ctx.strokeStyle = "#2b1a0e";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(lx, ly - 7);
  ctx.stroke();
  const flame = ctx.createRadialGradient(lx, ly, 1, lx, ly, 17);
  flame.addColorStop(0, "rgba(255,240,190,0.95)");
  flame.addColorStop(0.4, "rgba(255,184,77,0.55)");
  flame.addColorStop(1, "rgba(255,150,40,0)");
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.arc(lx, ly, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#241708";
  ctx.fillRect(lx - 4.6, ly - 7, 9.2, 13);
  ctx.fillStyle = "#ffe9a8";
  ctx.fillRect(lx - 3, ly - 4.6, 6, 8.4);
  ctx.fillStyle = "#fffbe8";
  ctx.beginPath();
  ctx.ellipse(lx, ly, 1.8, 3.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// The maze viewport: floors, walls, pickups, wisps, the bearer, then the
// lantern's radial light and a vignette over everything.
export function drawMazeView(ctx, game, time) {
  const cam = cameraFor(game);
  ctx.save();
  ctx.beginPath();
  ctx.rect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  ctx.clip();
  ctx.fillStyle = "#030d0c";
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);

  const x0 = Math.max(0, Math.floor(cam.camX / CELL) - 1);
  const y0 = Math.max(0, Math.floor(cam.camY / CELL) - 1);
  const x1 = Math.min(game.maze.cols - 1, Math.ceil((cam.camX + VIEW.w) / CELL) + 1);
  const y1 = Math.min(game.maze.rows - 1, Math.ceil((cam.camY + VIEW.h) / CELL) + 1);

  // Faint uncharted stone texture so darkness still reads as a place.
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (game.explored[cellIndex(game.maze, x, y)]) continue;
      const { sx, sy } = cellToScreen(game, cam, x, y);
      ctx.fillStyle = (x + y) % 2 === 0 ? "#061512" : "#05120f";
      ctx.fillRect(sx, sy, CELL, CELL);
    }
  }

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const light = lightAt(game, x, y);
      if (light <= 0) continue;
      const { sx, sy } = cellToScreen(game, cam, x, y);
      drawFloorCell(ctx, game, x, y, sx, sy, light);
    }
  }

  // Entrance marker: a worn stair where the bearer came down.
  if (game.explored[cellIndex(game.maze, game.start.x, game.start.y)]) {
    const { sx, sy } = cellToScreen(game, cam, game.start.x, game.start.y);
    ctx.fillStyle = "rgba(232,213,168,0.28)";
    for (let i = 0; i < 3; i++) ctx.fillRect(sx + 8 + i * 3, sy + 12 + i * 8, CELL - 16 - i * 6, 4.5);
    ctx.fillStyle = "rgba(243,233,207,0.75)";
    ctx.font = "bold 9px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("ENTRANCE", sx + CELL / 2, sy + CELL - 5);
  }

  // Auto-walk route the player asked for, drawn as chalk dots.
  if (game.autoPath && game.autoPath.length > 0) {
    ctx.fillStyle = "rgba(255,240,200,0.75)";
    for (const step of game.autoPath) {
      const { sx, sy } = cellToScreen(game, cam, step.x, step.y);
      ctx.beginPath();
      ctx.arc(sx + CELL / 2, sy + CELL / 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const gateSeen = game.explored[cellIndex(game.maze, game.gate.x, game.gate.y)];
  if (gateSeen) {
    const { sx, sy } = cellToScreen(game, cam, game.gate.x, game.gate.y);
    drawGate(ctx, sx, sy, game.keysHeld >= game.keys.length, time, game.keys.length - game.keysHeld);
  }

  for (const gem of game.gems) {
    if (gem.taken || !game.explored[cellIndex(game.maze, gem.x, gem.y)]) continue;
    const { sx, sy } = cellToScreen(game, cam, gem.x, gem.y);
    drawGem(ctx, sx + CELL / 2, sy + CELL / 2, 1, time);
  }
  for (const key of game.keys) {
    if (key.taken || !game.explored[cellIndex(game.maze, key.x, key.y)]) continue;
    const { sx, sy } = cellToScreen(game, cam, key.x, key.y);
    drawKey(ctx, sx + CELL / 2, sy + CELL / 2, 1.15, time, false);
  }

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const light = lightAt(game, x, y);
      if (light <= 0) continue;
      const { sx, sy } = cellToScreen(game, cam, x, y);
      for (const dir of DIRS) {
        if (!hasWall(game.maze, x, y, dir)) continue;
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        // Draw each shared wall once, from the brighter side.
        if (inside(game.maze, nx, ny) && game.explored[cellIndex(game.maze, nx, ny)]) {
          if (dir.wall === 2 || dir.wall === 1) continue;
        }
        drawWallSegment(ctx, x, y, dir, sx, sy, light);
      }
    }
  }

  // Corner posts where walls meet, so junctions read as carved stone.
  ctx.fillStyle = "#1d4f46";
  for (let y = y0; y <= y1 + 1; y++) {
    for (let x = x0; x <= x1 + 1; x++) {
      const near = [
        [x - 1, y - 1],
        [x, y - 1],
        [x - 1, y],
        [x, y],
      ].some(([cx, cy]) => inside(game.maze, cx, cy) && game.explored[cellIndex(game.maze, cx, cy)]);
      if (!near) continue;
      const sx = VIEW.x + x * CELL - cam.camX;
      const sy = VIEW.y + y * CELL - cam.camY;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const wisp of game.wisps) {
    const wx = Math.round(wisp.px);
    const wy = Math.round(wisp.py);
    if (!inside(game.maze, wx, wy)) continue;
    if (Math.hypot(wisp.px - game.player.px, wisp.py - game.player.py) > 5.2) continue;
    const sx = VIEW.x + (wisp.px + 0.5) * CELL - cam.camX;
    const sy = VIEW.y + (wisp.py + 0.5) * CELL - cam.camY;
    drawWisp(ctx, sx, sy, time, wisp.phase);
  }

  const playerSx = VIEW.x + (game.player.px + 0.5) * CELL - cam.camX;
  const playerSy = VIEW.y + (game.player.py + 0.5) * CELL - cam.camY;
  drawBearer(ctx, playerSx, playerSy, time, game.player.facing, game.player.moving);

  // Dust motes drifting in the lantern light.
  ctx.fillStyle = "rgba(255,230,180,0.5)";
  for (const mote of game.motes) {
    const mx = VIEW.x + (mote.x + 0.5) * CELL - cam.camX + Math.sin(time * 0.7 + mote.phase) * 9;
    const my = VIEW.y + (mote.y + 0.5) * CELL - cam.camY + Math.cos(time * 0.5 + mote.phase) * 7;
    if (mx < VIEW.x || mx > VIEW.x + VIEW.w || my < VIEW.y || my > VIEW.y + VIEW.h) continue;
    const d = Math.hypot(mote.x - game.player.px, mote.y - game.player.py);
    if (d > 4) continue;
    ctx.globalAlpha = clamp(0.75 - d * 0.16, 0, 0.75);
    ctx.beginPath();
    ctx.arc(mx, my, mote.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Pickup sparkles.
  for (const p of game.particles) {
    const sx = VIEW.x + (p.x + 0.5) * CELL - cam.camX;
    const sy = VIEW.y + (p.y + 0.5) * CELL - cam.camY;
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(sx + p.ox, sy + p.oy, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Lantern light: warm centre, teal falloff, dark corners.
  const flicker = 1 + Math.sin(time * 9.3) * 0.012 + Math.sin(time * 23.7) * 0.008;
  const lightGrad = ctx.createRadialGradient(
    playerSx + 14,
    playerSy,
    10,
    playerSx + 14,
    playerSy,
    CELL * 4.9 * flicker,
  );
  lightGrad.addColorStop(0, "rgba(255,196,96,0.22)");
  lightGrad.addColorStop(0.45, "rgba(255,170,80,0.06)");
  lightGrad.addColorStop(0.78, "rgba(4,24,24,0.13)");
  lightGrad.addColorStop(1, "rgba(2,10,10,0.34)");
  ctx.fillStyle = lightGrad;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);

  if (game.flash > 0) {
    ctx.fillStyle = `rgba(140,220,255,${game.flash * 0.4})`;
    ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  }
  ctx.restore();

  // View frame.
  ctx.strokeStyle = "rgba(232,184,106,0.55)";
  ctx.lineWidth = 2;
  ctx.strokeRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = 1;
  ctx.strokeRect(VIEW.x + 3, VIEW.y + 3, VIEW.w - 6, VIEW.h - 6);
}
