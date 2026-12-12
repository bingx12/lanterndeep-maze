// Heads-up display and panels: the timed, counted run across the top, the
// parchment cartographer's map filling in on the right, the objective line
// below, and the title / pause / completion panels over the maze.

import { DIRS, cellIndex, hasWall } from "./maze.js";
import { PALETTE, drawGem, drawKey } from "./render.js";
import { cellHash, clamp } from "./rng.js";

export const PANEL = { x: 928, y: 76, w: 336, h: 640 };

export function formatTime(seconds) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const secs = Math.floor(total % 60);
  const tenths = Math.floor((total * 10) % 10);
  return `${minutes}:${String(secs).padStart(2, "0")}.${tenths}`;
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawButton(ctx, game, id, x, y, w, h, label, primary = false) {
  const hovered = game.mouse.x >= x && game.mouse.x <= x + w && game.mouse.y >= y && game.mouse.y <= y + h;
  game.buttons.push({ id, x, y, w, h });
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (primary) {
    grad.addColorStop(0, hovered ? "#ffd98a" : "#f2c063");
    grad.addColorStop(1, hovered ? "#e8a83e" : "#c9842a");
  } else {
    grad.addColorStop(0, hovered ? "#2a5a50" : "#1c453e");
    grad.addColorStop(1, hovered ? "#1c453e" : "#12322c");
  }
  ctx.fillStyle = grad;
  roundedRect(ctx, x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = primary ? "#ffe9b0" : "rgba(232,184,106,0.6)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = primary ? "#3a2408" : PALETTE.text;
  ctx.font = "bold 17px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
}

function statBlock(ctx, x, y, label, value, color = PALETTE.text) {
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PALETTE.muted;
  ctx.font = "bold 11px Georgia, serif";
  ctx.fillText(label, x, y);
  ctx.fillStyle = color;
  ctx.font = "bold 26px Georgia, serif";
  ctx.fillText(value, x, y + 28);
}

export function drawTopBar(ctx, game) {
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, "#143a34");
  grad.addColorStop(1, "#0a2622");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 64);
  ctx.fillStyle = "rgba(232,184,106,0.65)";
  ctx.fillRect(0, 63, 1280, 1.6);

  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = "bold 25px Georgia, serif";
  ctx.fillText("LANTERNDEEP", 18, 32);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = "italic 13px Georgia, serif";
  ctx.fillText(`Depth ${game.depthIndex + 1} of 12 — ${game.depth.name}`, 18, 53);

  statBlock(ctx, 392, 22, "TIME", formatTime(game.elapsed), PALETTE.amberBright);
  statBlock(ctx, 510, 22, "MOVES", String(game.moves));
  statBlock(ctx, 620, 22, "PAR", `${game.par} steps`);
  const efficiency = game.moves > 0 ? Math.min(100, Math.round((game.par / Math.max(game.moves, game.par)) * 100)) : 100;
  statBlock(ctx, 742, 22, "EFFICIENCY", `${efficiency}%`, efficiency >= 90 ? "#9fe8a8" : PALETTE.text);

  // Keys and gems as drawn icons with counts.
  for (let i = 0; i < game.keys.length; i++) {
    const held = i < game.keysHeld;
    ctx.globalAlpha = held ? 1 : 0.28;
    drawKey(ctx, 884 + i * 34, 30, 0.92, game.time, false);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = "bold 15px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText(`Keys ${game.keysHeld}/${game.keys.length}`, 884, 56);
  drawGem(ctx, 1006, 28, 0.95, game.time);
  ctx.fillText(`Gems ${game.gemsHeld}/${game.gems.length}`, 1022, 56);
  statBlock(ctx, 1130, 22, "SCORE", String(game.score), PALETTE.amberBright);
}

export function objectiveText(game) {
  const keysLeft = game.keys.length - game.keysHeld;
  if (keysLeft > 0) {
    return `Objective: find ${keysLeft} brass key${keysLeft === 1 ? "" : "s"} to unseal the golden gate`;
  }
  return "Objective: the gate is open — reach the golden gate and descend";
}

export function drawBottomBar(ctx, game) {
  ctx.fillStyle = "#0a2622";
  ctx.fillRect(0, 728, 1280, 72);
  ctx.fillStyle = "rgba(232,184,106,0.65)";
  ctx.fillRect(0, 728, 1280, 1.6);
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = "bold 19px Georgia, serif";
  ctx.fillText(objectiveText(game), 18, 758);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = "14px Georgia, serif";
  const exploredPct = Math.round((game.exploredCount / (game.maze.cols * game.maze.rows)) * 100);
  ctx.fillText(
    `WASD / arrows to walk · click a charted cell to auto-walk · P pause · R restart · M mute · map charted ${exploredPct}%`,
    18,
    782,
  );
  drawButton(ctx, game, "pause", 1012, 742, 78, 42, game.mode === "paused" ? "Resume" : "Pause");
  drawButton(ctx, game, "restart", 1098, 742, 78, 42, "Restart");
  drawButton(ctx, game, "mute", 1184, 742, 78, 42, game.muted ? "Unmute" : "Mute");
}

// The parchment map: ink corridors appear as the bearer charts them, with
// the gate, keys and bearer marked once seen. A compass rose and a charted
// percentage make the filling-in legible at a glance.
export function drawParchmentMap(ctx, game) {
  const { x, y, w, h } = PANEL;
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, "#efdcb2");
  grad.addColorStop(0.55, PALETTE.parchment);
  grad.addColorStop(1, "#d9bd85");
  ctx.fillStyle = grad;
  roundedRect(ctx, x, y, w, h, 12);
  ctx.fill();
  // Age spots on the parchment.
  for (let i = 0; i < 26; i++) {
    const px = x + cellHash(i, 3, 71) * w;
    const py = y + cellHash(i, 9, 73) * h;
    ctx.fillStyle = `rgba(150,110,55,${0.05 + cellHash(i, 5, 79) * 0.09})`;
    ctx.beginPath();
    ctx.ellipse(px, py, 8 + cellHash(i, 7, 83) * 26, 5 + cellHash(i, 11, 89) * 14, i, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#8a6a35";
  ctx.lineWidth = 2.4;
  roundedRect(ctx, x + 3, y + 3, w - 6, h - 6, 10);
  ctx.stroke();
  ctx.strokeStyle = "rgba(138,106,53,0.55)";
  ctx.lineWidth = 1;
  roundedRect(ctx, x + 9, y + 9, w - 18, h - 18, 8);
  ctx.stroke();

  ctx.fillStyle = "#4a3418";
  ctx.textAlign = "center";
  ctx.font = "bold 21px Georgia, serif";
  ctx.fillText("CARTOGRAPHER'S MAP", x + w / 2, y + 38);
  ctx.font = "italic 14px Georgia, serif";
  ctx.fillStyle = "#6d5024";
  const exploredPct = Math.round((game.exploredCount / (game.maze.cols * game.maze.rows)) * 100);
  ctx.fillText(`${game.depth.name} · ${exploredPct}% charted`, x + w / 2, y + 60);

  const mapX = x + 22;
  const mapY = y + 76;
  const mapW = w - 44;
  const mapH = 372;
  const cellX = mapW / game.maze.cols;
  const cellY = mapH / game.maze.rows;
  const cell = Math.min(cellX, cellY);
  const originX = mapX;
  const originY = mapY;
  ctx.fillStyle = "rgba(120,88,40,0.16)";
  ctx.fillRect(originX - 6, originY - 6, mapW + 12, mapH + 12);
  ctx.strokeStyle = "rgba(90,64,28,0.6)";
  ctx.lineWidth = 1.4;
  ctx.strokeRect(originX - 6, originY - 6, mapW + 12, mapH + 12);

  // Charted floors first, in pale ink wash.
  for (let cy = 0; cy < game.maze.rows; cy++) {
    for (let cx = 0; cx < game.maze.cols; cx++) {
      if (!game.explored[cellIndex(game.maze, cx, cy)]) continue;
      ctx.fillStyle = "rgba(255,248,225,0.78)";
      ctx.fillRect(originX + cx * cellX, originY + cy * cellY, cellX, cellY);
    }
  }
  // Ink walls of charted cells.
  ctx.strokeStyle = "#3d2c12";
  ctx.lineWidth = Math.max(1.8, cell * 0.18);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let cy = 0; cy < game.maze.rows; cy++) {
    for (let cx = 0; cx < game.maze.cols; cx++) {
      if (!game.explored[cellIndex(game.maze, cx, cy)]) continue;
      const px = originX + cx * cellX;
      const py = originY + cy * cellY;
      for (const dir of DIRS) {
        if (!hasWall(game.maze, cx, cy, dir)) continue;
        if (dir.wall === 0) {
          ctx.moveTo(px, py);
          ctx.lineTo(px + cellX, py);
        } else if (dir.wall === 2) {
          ctx.moveTo(px, py + cellY);
          ctx.lineTo(px + cellX, py + cellY);
        } else if (dir.wall === 3) {
          ctx.moveTo(px, py);
          ctx.lineTo(px, py + cellY);
        } else {
          ctx.moveTo(px + cellX, py);
          ctx.lineTo(px + cellX, py + cellY);
        }
      }
    }
  }
  ctx.stroke();

  const mark = (cx, cy) => ({
    mx: originX + (cx + 0.5) * cellX,
    my: originY + (cy + 0.5) * cellY,
  });
  // Entrance, keys, gems and gate once charted.
  const entrance = mark(game.start.x, game.start.y);
  ctx.fillStyle = "#6d5024";
  ctx.beginPath();
  ctx.arc(entrance.mx, entrance.my, Math.max(3, cell * 0.22), 0, Math.PI * 2);
  ctx.fill();
  for (const gem of game.gems) {
    if (gem.taken || !game.explored[cellIndex(game.maze, gem.x, gem.y)]) continue;
    const p = mark(gem.x, gem.y);
    ctx.fillStyle = "#c94f8d";
    ctx.beginPath();
    ctx.moveTo(p.mx, p.my - cell * 0.3);
    ctx.lineTo(p.mx + cell * 0.24, p.my);
    ctx.lineTo(p.mx, p.my + cell * 0.3);
    ctx.lineTo(p.mx - cell * 0.24, p.my);
    ctx.closePath();
    ctx.fill();
  }
  for (const key of game.keys) {
    if (key.taken || !game.explored[cellIndex(game.maze, key.x, key.y)]) continue;
    const p = mark(key.x, key.y);
    drawKey(ctx, p.mx, p.my, Math.max(0.55, cell / 26), game.time, false);
  }
  if (game.explored[cellIndex(game.maze, game.gate.x, game.gate.y)]) {
    const p = mark(game.gate.x, game.gate.y);
    const unlocked = game.keysHeld >= game.keys.length;
    const pulse = 0.6 + Math.sin(game.time * 3) * 0.4;
    ctx.fillStyle = unlocked ? `rgba(255,180,40,${0.35 + pulse * 0.3})` : "rgba(190,140,50,0.35)";
    ctx.beginPath();
    ctx.arc(p.mx, p.my, cell * (0.85 + pulse * 0.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = unlocked ? "#e8960f" : "#8a6a2f";
    ctx.fillRect(p.mx - cell * 0.32, p.my - cell * 0.4, cell * 0.64, cell * 0.8);
    ctx.fillStyle = "#fff3c4";
    ctx.font = `bold ${Math.max(9, cell * 0.55)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("EXIT", p.mx, p.my + cell * 0.72);
  }
  // The bearer, as a lantern dot with a halo.
  const bearer = mark(game.player.px, game.player.py);
  const halo = ctx.createRadialGradient(bearer.mx, bearer.my, 1, bearer.mx, bearer.my, cell * 1.5);
  halo.addColorStop(0, "rgba(255,170,60,0.65)");
  halo.addColorStop(1, "rgba(255,170,60,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(bearer.mx, bearer.my, cell * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#b33a1e";
  ctx.beginPath();
  ctx.arc(bearer.mx, bearer.my, Math.max(3.4, cell * 0.26), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff3d0";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawCompass(ctx, x + w - 52, y + 492, 26);
  ctx.textAlign = "left";
  ctx.fillStyle = "#4a3418";
  ctx.font = "bold 15px Georgia, serif";
  ctx.fillText("Legend", x + 24, y + 478);
  ctx.font = "14px Georgia, serif";
  ctx.fillStyle = "#5d451c";
  const legend = [
    ["#b33a1e", "You, the lantern-bearer"],
    ["#e8b86a", "Brass key (unseals the gate)"],
    ["#c94f8d", "Gem (+150 score)"],
    ["#e8960f", "Golden gate — the way out"],
    ["#7ec8e8", "Wisp: touch costs +10s"],
  ];
  legend.forEach(([color, label], i) => {
    const ly = y + 502 + i * 23;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + 32, ly - 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(74,52,24,0.7)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#5d451c";
    ctx.fillText(label, x + 48, ly);
  });
  const best = game.bestTimes[game.depthIndex];
  ctx.fillStyle = "#4a3418";
  ctx.font = "bold 15px Georgia, serif";
  ctx.fillText(
    best ? `Best on this depth: ${formatTime(best)}` : "No clear time yet on this depth",
    x + 24,
    y + h - 22,
  );
}

function drawCompass(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = "#8a6a35";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.fillStyle = i === 0 ? "#b33a1e" : "#6d5024";
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(4.5, 0);
    ctx.lineTo(-4.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#4a3418";
  ctx.font = "bold 13px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("N", 0, -r - 5);
  ctx.restore();
}

// ---- Panels ---------------------------------------------------------------

function dimBackdrop(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(3,14,13,${alpha})`;
  ctx.fillRect(0, 0, 1280, 800);
}

function panelBox(ctx, x, y, w, h) {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, "#17453d");
  grad.addColorStop(1, "#0b2b26");
  ctx.fillStyle = grad;
  roundedRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = "rgba(232,184,106,0.8)";
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(232,184,106,0.3)";
  ctx.lineWidth = 1;
  roundedRect(ctx, x + 6, y + 6, w - 12, h - 12, 12);
  ctx.stroke();
}

export function drawStars(ctx, cx, cy, stars, size = 30) {
  for (let i = 0; i < 3; i++) {
    const sx = cx + (i - 1) * (size * 2.3);
    ctx.save();
    ctx.translate(sx, cy);
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const radius = p % 2 === 0 ? size : size * 0.45;
      const angle = -Math.PI / 2 + (p * Math.PI) / 5;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (p === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (i < stars) {
      const grad = ctx.createRadialGradient(0, -size * 0.3, 2, 0, 0, size);
      grad.addColorStop(0, "#fff3c4");
      grad.addColorStop(1, "#e8960f");
      ctx.fillStyle = grad;
      ctx.shadowColor = "rgba(255,190,80,0.8)";
      ctx.shadowBlur = 18;
    } else {
      ctx.fillStyle = "rgba(120,140,130,0.35)";
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(90,55,10,0.8)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
}

export function drawTitlePanel(ctx, game) {
  dimBackdrop(ctx, 0.42);
  const x = 196;
  const y = 118;
  const w = 560;
  const h = 512;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = PALETTE.muted;
  ctx.font = "bold 15px Georgia, serif";
  ctx.fillText("T H E   C A R T O G R A P H E R ' S   M A Z E", x + w / 2, y + 52);
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = "bold 64px Georgia, serif";
  ctx.fillText("LANTERNDEEP", x + w / 2, y + 116);
  ctx.fillStyle = PALETTE.text;
  ctx.font = "italic 18px Georgia, serif";
  ctx.fillText("Twelve drowned depths. One lantern. A map only you can draw.", x + w / 2, y + 150);
  ctx.strokeStyle = "rgba(232,184,106,0.55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x + 90, y + 172);
  ctx.lineTo(x + w - 90, y + 172);
  ctx.stroke();

  const lines = [
    "Chart each maze as your lantern reveals it — the parchment",
    "map fills in behind you. Gather the brass keys hidden at the",
    "dead ends, dodge the wisps (a touch costs +10 seconds), and",
    "escape through the golden gate. Every run is timed and counted",
    "against par, the shortest key-and-gate route.",
  ];
  ctx.font = "17px Georgia, serif";
  ctx.fillStyle = "#e6dcc0";
  lines.forEach((line, i) => ctx.fillText(line, x + w / 2, y + 204 + i * 26));

  ctx.font = "bold 15px Georgia, serif";
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText("WASD / ARROWS — walk      CLICK — auto-walk to a charted cell", x + w / 2, y + 356);
  ctx.fillText("P — pause      R — restart      M — mute", x + w / 2, y + 382);

  const nextDepth = Math.min(game.unlocked, 11);
  drawButton(ctx, game, "start", x + w / 2 - 150, y + 404, 300, 54, `Descend to Depth ${nextDepth + 1}`, true);
  if (game.unlocked > 0) {
    drawButton(ctx, game, "restartRun", x + w / 2 - 150, y + 466, 300, 38, "Start again from Depth 1");
  } else {
    ctx.font = "italic 14px Georgia, serif";
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText("Sound begins with your first click or key press.", x + w / 2, y + 486);
  }
}

export function drawHowToPanel(ctx, game) {
  dimBackdrop(ctx, 0.55);
  const x = 286;
  const y = 150;
  const w = 560;
  const h = 440;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = "bold 34px Georgia, serif";
  ctx.fillText("How to play", x + w / 2, y + 56);
  ctx.textAlign = "left";
  ctx.font = "17px Georgia, serif";
  ctx.fillStyle = PALETTE.text;
  const rows = [
    ["Walk", "WASD or arrow keys (hold to keep going)"],
    ["Auto-walk", "Click any charted cell; chalk dots show the route"],
    ["Keys", "Brass keys at dead ends unseal the golden gate"],
    ["Gems", "Optional, +150 score each"],
    ["Wisps", "They hunt by lantern-light; a touch is +10s"],
    ["Par", "Shortest route through every key to the gate"],
    ["Stars", "Beat par for 3 stars; gems and speed add score"],
  ];
  rows.forEach(([label, text], i) => {
    const ry = y + 104 + i * 40;
    ctx.fillStyle = PALETTE.amberBright;
    ctx.font = "bold 17px Georgia, serif";
    ctx.fillText(label, x + 42, ry);
    ctx.fillStyle = PALETTE.text;
    ctx.font = "16px Georgia, serif";
    ctx.fillText(text, x + 150, ry);
  });
  drawButton(ctx, game, "closeHowTo", x + w / 2 - 110, y + h - 66, 220, 46, "Back to the depths", true);
}

export function drawPausePanel(ctx, game) {
  dimBackdrop(ctx, 0.6);
  const x = 386;
  const y = 238;
  const w = 420;
  const h = 300;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = "bold 40px Georgia, serif";
  ctx.fillText("Paused", x + w / 2, y + 66);
  ctx.fillStyle = PALETTE.text;
  ctx.font = "17px Georgia, serif";
  ctx.fillText(`Depth ${game.depthIndex + 1} — ${game.depth.name}`, x + w / 2, y + 102);
  ctx.fillText(`Time ${formatTime(game.elapsed)} · Moves ${game.moves} · Par ${game.par}`, x + w / 2, y + 130);
  drawButton(ctx, game, "resume", x + w / 2 - 130, y + 156, 260, 48, "Resume", true);
  drawButton(ctx, game, "howTo", x + w / 2 - 130, y + 214, 124, 42, "How to play");
  drawButton(ctx, game, "quitTitle", x + w / 2 + 6, y + 214, 124, 42, "Title");
}

export function drawCompletePanel(ctx, game) {
  dimBackdrop(ctx, 0.5);
  const result = game.lastResult;
  const x = 306;
  const y = 122;
  const w = 560;
  const h = 510;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = PALETTE.muted;
  ctx.font = "bold 15px Georgia, serif";
  ctx.fillText(`DEPTH ${game.depthIndex + 1} CHARTED`, x + w / 2, y + 46);
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = "bold 40px Georgia, serif";
  ctx.fillText(game.depth.name, x + w / 2, y + 92);
  drawStars(ctx, x + w / 2, y + 148, result.stars, 30);

  const rows = [
    ["Time", formatTime(result.time)],
    ["Moves", `${result.moves}  (par ${result.par})`],
    ["Efficiency", `${result.efficiency}%`],
    ["Keys", `${result.keys}  ·  Gems ${result.gems}/${result.gemsTotal}`],
    ["Wisp touches", `${result.wispHits}  (+${result.wispHits * 10}s)`],
    ["Map charted", `${result.charted}%`],
    ["Depth score", `+${result.depthScore}`],
    ["Total score", String(game.score)],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 204 + i * 30;
    ctx.textAlign = "left";
    ctx.fillStyle = PALETTE.muted;
    ctx.font = "16px Georgia, serif";
    ctx.fillText(label, x + 120, ry);
    ctx.textAlign = "right";
    ctx.fillStyle = PALETTE.text;
    ctx.font = "bold 17px Georgia, serif";
    ctx.fillText(value, x + w - 120, ry);
  });

  const isLast = game.depthIndex >= 11;
  drawButton(
    ctx,
    game,
    "nextDepth",
    x + w / 2 - 150,
    y + h - 62,
    300,
    48,
    isLast ? "See the final chart" : `Descend to Depth ${game.depthIndex + 2}`,
    true,
  );
}

export function drawWinPanel(ctx, game) {
  dimBackdrop(ctx, 0.55);
  const x = 276;
  const y = 128;
  const w = 620;
  const h = 500;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = PALETTE.muted;
  ctx.font = "bold 15px Georgia, serif";
  ctx.fillText("ALL TWELVE DEPTHS CHARTED", x + w / 2, y + 50);
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = "bold 46px Georgia, serif";
  ctx.fillText("The Map Is Complete", x + w / 2, y + 104);
  const totalStars = game.stars.reduce((sum, s) => sum + s, 0);
  drawStars(ctx, x + w / 2, y + 156, clamp(Math.round(totalStars / 12), 1, 3), 28);
  ctx.fillStyle = PALETTE.text;
  ctx.font = "18px Georgia, serif";
  ctx.fillText(`Stars ${totalStars} of 36 · Final score ${game.score}`, x + w / 2, y + 208);
  ctx.font = "italic 16px Georgia, serif";
  ctx.fillStyle = "#e6dcc0";
  ctx.fillText("The undercroft is inked, every gate thrown open,", x + w / 2, y + 244);
  ctx.fillText("and the lantern-bearer climbs back toward daylight.", x + w / 2, y + 270);
  ctx.font = "15px Georgia, serif";
  ctx.fillStyle = PALETTE.muted;
  game.bestTimes.forEach((best, i) => {
    if (!best) return;
    const col = i < 6 ? 0 : 1;
    const row = i % 6;
    ctx.textAlign = "left";
    ctx.fillText(
      `Depth ${i + 1}: ${formatTime(best)}  ${"★".repeat(game.stars[i] || 0)}`,
      x + 110 + col * 250,
      y + 308 + row * 24,
    );
  });
  drawButton(ctx, game, "playAgain", x + w / 2 - 150, y + h - 62, 300, 48, "Chart a new undercroft", true);
}
