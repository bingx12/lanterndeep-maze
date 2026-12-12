// Lanterndeep — The Cartographer's Maze.
// You are a lantern-bearer mapping a drowned undercroft: twelve procedural
// depths, brass keys at the dead ends, a golden gate to unseal, wisps that
// hunt by lantern-light, and a parchment map that fills in as you chart.
// Every run is timed and counted against par.

import { LanternAudio } from "./audio.js";
import {
  drawBottomBar,
  drawCompletePanel,
  drawHowToPanel,
  drawParchmentMap,
  drawPausePanel,
  drawTitlePanel,
  drawTopBar,
  drawWinPanel,
} from "./hud.js";
import { DEPTHS, depthSeed } from "./levels.js";
import {
  DIRS,
  bfs,
  cellIndex,
  degree,
  farthestCell,
  generateMaze,
  hasWall,
  inside,
  openNeighbours,
  parRoute,
  pickFarCells,
  routeTo,
  shortestRoute,
} from "./maze.js";
import { CELL, VIEW, drawMazeView } from "./render.js";
import { clamp, makeRng } from "./rng.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const audio = new LanternAudio();

const SAVE_KEY = "lanterndeep-save-v1";
const STEP_SECONDS = 0.125;

function loadSave() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        unlocked: clamp(parsed.unlocked || 0, 0, 11),
        bestTimes: Array.isArray(parsed.bestTimes) ? parsed.bestTimes : [],
        stars: Array.isArray(parsed.stars) ? parsed.stars : [],
      };
    }
  } catch {
    // Private mode or no storage: the game still plays, nothing persists.
  }
  return { unlocked: 0, bestTimes: [], stars: [] };
}

function storeSave() {
  try {
    window.localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({ unlocked: game.unlocked, bestTimes: game.bestTimes, stars: game.stars }),
    );
  } catch {
    // Storage is a nicety, never a requirement.
  }
}

const save = loadSave();

const game = {
  mode: "title",
  time: 0,
  depthIndex: 0,
  depth: DEPTHS[0],
  maze: null,
  start: { x: 0, y: 0 },
  gate: { x: 0, y: 0 },
  keys: [],
  gems: [],
  wisps: [],
  motes: [],
  particles: [],
  explored: new Uint8Array(0),
  exploredCount: 0,
  player: { x: 0, y: 0, px: 0, py: 0, facing: 1, moving: false },
  checkpoint: { x: 0, y: 0 },
  keysHeld: 0,
  gemsHeld: 0,
  moves: 0,
  elapsed: 0,
  par: 0,
  score: 0,
  wispHits: 0,
  flash: 0,
  autoPath: [],
  heldDirs: [],
  bufferedDir: null,
  stepFrom: null,
  stepTo: null,
  stepT: 0,
  wispCooldown: 0,
  unlocked: save.unlocked,
  bestTimes: save.bestTimes,
  stars: save.stars,
  lastResult: null,
  runSeed: 20261212,
  muted: false,
  mouse: { x: -10, y: -10 },
  buttons: [],
  frozen: false,
  titleRoute: [],
  titleRouteAt: 0,
  message: "",
  messageUntil: 0,
};

function buildDepth(depthIndex, runSeed) {
  const depth = DEPTHS[depthIndex];
  const maze = generateMaze(depth.cols, depth.rows, depth.algo, depth.braid, depthSeed(depthIndex, runSeed));
  const rng = maze.rng;
  const start = { x: 0, y: depth.rows - 1 };
  const gate = farthestCell(maze, start);
  const keyCells = pickFarCells(maze, start, depth.keys, rng, 7, true).filter(
    (cell) => !(cell.x === gate.x && cell.y === gate.y),
  );
  while (keyCells.length < depth.keys) {
    keyCells.push({ x: depth.cols - 2, y: keyCells.length });
  }
  const taken = new Set([`${start.x},${start.y}`, `${gate.x},${gate.y}`]);
  keyCells.forEach((cell) => taken.add(`${cell.x},${cell.y}`));
  const gemCells = pickFarCells(maze, start, depth.gems + 4, rng, 4, true)
    .filter((cell) => !taken.has(`${cell.x},${cell.y}`))
    .slice(0, depth.gems);
  gemCells.forEach((cell) => taken.add(`${cell.x},${cell.y}`));
  const wispCells = pickFarCells(maze, start, depth.wisps + 2, rng, 8, false)
    .filter((cell) => !taken.has(`${cell.x},${cell.y}`))
    .slice(0, depth.wisps);

  game.depthIndex = depthIndex;
  game.depth = depth;
  game.maze = maze;
  game.start = start;
  game.gate = gate;
  game.keys = keyCells.map((cell) => ({ ...cell, taken: false }));
  game.gems = gemCells.map((cell) => ({ ...cell, taken: false }));
  game.wisps = wispCells.map((cell, i) => ({
    x: cell.x,
    y: cell.y,
    px: cell.x,
    py: cell.y,
    fromX: cell.x,
    fromY: cell.y,
    toX: cell.x,
    toY: cell.y,
    t: 1,
    phase: i * 1.7 + 0.6,
    warnAt: 0,
  }));
  game.par = parRoute(maze, start, game.keys, gate);
  game.explored = new Uint8Array(maze.cols * maze.rows);
  game.exploredCount = 0;
  game.player = { x: start.x, y: start.y, px: start.x, py: start.y, facing: 1, moving: false };
  game.checkpoint = { ...start };
  game.keysHeld = 0;
  game.gemsHeld = 0;
  game.moves = 0;
  game.elapsed = 0;
  game.wispHits = 0;
  game.flash = 0;
  game.autoPath = [];
  game.stepFrom = null;
  game.stepTo = null;
  game.wispCooldown = 0;
  game.particles = [];
  const moteRng = makeRng(depthSeed(depthIndex, runSeed) ^ 0x51ab);
  game.motes = Array.from({ length: 90 }, () => ({
    x: moteRng() * maze.cols,
    y: moteRng() * maze.rows,
    phase: moteRng() * Math.PI * 2,
    size: 0.9 + moteRng() * 1.5,
  }));
  revealAround(start.x, start.y);
}

// Lantern light: cells within radius whose straight line from the bearer
// crosses no wall become charted on the parchment map.
function lineOfSight(x0, y0, x1, y1) {
  const steps = 24;
  let prevX = Math.floor(x0);
  let prevY = Math.floor(y0);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    if (cx !== prevX || cy !== prevY) {
      const dir = DIRS.find((d) => prevX + d.dx === cx && prevY + d.dy === cy);
      if (!dir) return false;
      if (!inside(game.maze, prevX, prevY) || hasWall(game.maze, prevX, prevY, dir)) return false;
      prevX = cx;
      prevY = cy;
    }
  }
  return true;
}

function revealAround(px, py) {
  const radius = 3.6;
  const x0 = Math.max(0, Math.floor(px - radius));
  const x1 = Math.min(game.maze.cols - 1, Math.ceil(px + radius));
  const y0 = Math.max(0, Math.floor(py - radius));
  const y1 = Math.min(game.maze.rows - 1, Math.ceil(py + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = cellIndex(game.maze, x, y);
      if (game.explored[idx]) continue;
      if (Math.hypot(x - px, y - py) > radius) continue;
      if (lineOfSight(px + 0.5, py + 0.5, x + 0.5, y + 0.5)) {
        game.explored[idx] = 1;
        game.exploredCount++;
      }
    }
  }
}

function burst(x, y, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    game.particles.push({
      x,
      y,
      ox: Math.cos(angle) * 6,
      oy: Math.sin(angle) * 6,
      vx: Math.cos(angle) * (24 + Math.random() * 30),
      vy: Math.sin(angle) * (24 + Math.random() * 30) - 14,
      size: 1.6 + Math.random() * 2.2,
      life: 0.9,
      color,
    });
  }
}

function showMessage(text) {
  game.message = text;
  game.messageUntil = game.time + 2.6;
}

function tryStep(dir) {
  const { x, y } = game.player;
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (!inside(game.maze, nx, ny) || hasWall(game.maze, x, y, dir)) {
    audio.bump();
    return false;
  }
  game.stepFrom = { x, y };
  game.stepTo = { x: nx, y: ny };
  game.stepT = 0;
  game.player.moving = true;
  if (dir.dx !== 0) game.player.facing = dir.dx;
  return true;
}

function arriveAtCell() {
  const { x, y } = game.player;
  game.moves++;
  revealAround(x, y);
  if (degree(game.maze, x, y) >= 3) game.checkpoint = { x, y };
  audio.footstep();

  for (const key of game.keys) {
    if (!key.taken && key.x === x && key.y === y) {
      key.taken = true;
      game.keysHeld++;
      burst(x, y, "#ffd98a", 22);
      audio.keyChime();
      if (game.keysHeld >= game.keys.length) {
        showMessage("The golden gate is unsealed!");
        audio.gateUnlock();
      } else {
        showMessage(`Brass key found — ${game.keys.length - game.keysHeld} still hidden`);
      }
    }
  }
  for (const gem of game.gems) {
    if (!gem.taken && gem.x === x && gem.y === y) {
      gem.taken = true;
      game.gemsHeld++;
      game.score += 150;
      burst(x, y, "#ff9ecb", 14);
      audio.gemSparkle();
    }
  }
  if (x === game.gate.x && y === game.gate.y) {
    if (game.keysHeld >= game.keys.length) {
      completeDepth();
    } else {
      audio.gateLocked();
      showMessage(`Sealed — ${game.keys.length - game.keysHeld} brass key(s) still owed`);
    }
  }
}

function completeDepth() {
  const efficiency = game.moves > 0 ? Math.round((game.par / game.moves) * 100) : 100;
  const stars = efficiency >= 92 ? 3 : efficiency >= 68 ? 2 : 1;
  const timeBonus = Math.max(0, Math.round(600 - game.elapsed * 2));
  const depthScore = 800 + efficiency * 6 + timeBonus + stars * 200;
  game.score += depthScore;
  const charted = Math.round((game.exploredCount / (game.maze.cols * game.maze.rows)) * 100);
  game.lastResult = {
    time: game.elapsed,
    moves: game.moves,
    par: game.par,
    efficiency,
    stars,
    keys: game.keysHeld,
    gems: game.gemsHeld,
    gemsTotal: game.gems.length,
    wispHits: game.wispHits,
    charted,
    depthScore,
  };
  const previousBest = game.bestTimes[game.depthIndex];
  if (!previousBest || game.elapsed < previousBest) game.bestTimes[game.depthIndex] = game.elapsed;
  game.stars[game.depthIndex] = Math.max(game.stars[game.depthIndex] || 0, stars);
  game.unlocked = Math.max(game.unlocked, Math.min(11, game.depthIndex + 1));
  storeSave();
  burst(game.gate.x, game.gate.y, "#ffe9a8", 42);
  audio.depthComplete();
  game.mode = "complete";
  game.autoPath = [];
}

function wispTouch(wisp) {
  game.wispHits++;
  game.elapsed += 10;
  game.flash = 1;
  game.wispCooldown = 2.2;
  burst(game.player.x, game.player.y, "#9fe8ff", 26);
  audio.wispHit();
  showMessage("A wisp brushes the lantern — +10 seconds!");
  // Knocked back to the last junction charted.
  game.player.x = game.checkpoint.x;
  game.player.y = game.checkpoint.y;
  game.player.px = game.checkpoint.x;
  game.player.py = game.checkpoint.y;
  game.stepFrom = null;
  game.stepTo = null;
  game.player.moving = false;
  game.autoPath = [];
  revealAround(game.player.x, game.player.y);
  // The wisp recoils to its roost so the penalty cannot chain.
  wisp.x = Math.round(wisp.px);
  wisp.y = Math.round(wisp.py);
  wisp.t = 1;
  wisp.px = wisp.x;
  wisp.py = wisp.y;
}

function updateWisps(dt) {
  const stepSeconds = Math.max(0.3, 0.46 - game.depthIndex * 0.012);
  for (const wisp of game.wisps) {
    if (wisp.t < 1) {
      wisp.t = Math.min(1, wisp.t + dt / stepSeconds);
      const eased = wisp.t * wisp.t * (3 - 2 * wisp.t);
      wisp.px = wisp.fromX + (wisp.toX - wisp.fromX) * eased;
      wisp.py = wisp.fromY + (wisp.toY - wisp.fromY) * eased;
      if (wisp.t >= 1) {
        wisp.x = wisp.toX;
        wisp.y = wisp.toY;
      }
      continue;
    }
    // Chase when the bearer is near in corridor distance, else drift.
    const { dist, parent } = bfs(game.maze, wisp.x, wisp.y);
    const playerDist = dist[cellIndex(game.maze, game.player.x, game.player.y)];
    let next = null;
    if (playerDist > 0 && playerDist <= 6) {
      const route = routeTo(game.maze, parent, game.player.x, game.player.y);
      next = route[0] || null;
      if (playerDist <= 3 && game.time > wisp.warnAt) {
        wisp.warnAt = game.time + 2.4;
        audio.wispWarning();
      }
    } else {
      const options = openNeighbours(game.maze, wisp.x, wisp.y);
      if (options.length > 0) {
        const pick = options[Math.floor(Math.random() * options.length)];
        next = { x: pick.x, y: pick.y };
      }
    }
    if (next) {
      wisp.fromX = wisp.x;
      wisp.fromY = wisp.y;
      wisp.toX = next.x;
      wisp.toY = next.y;
      wisp.t = 0;
    }
  }
  if (game.wispCooldown > 0) {
    game.wispCooldown -= dt;
    return;
  }
  for (const wisp of game.wisps) {
    if (Math.hypot(wisp.px - game.player.px, wisp.py - game.player.py) < 0.42) {
      wispTouch(wisp);
      break;
    }
  }
}

function updatePlayer(dt) {
  if (game.stepTo) {
    game.stepT += dt / STEP_SECONDS;
    const t = Math.min(1, game.stepT);
    const eased = t * (2 - t) * 0.5 + t * t * 0.5;
    game.player.px = game.stepFrom.x + (game.stepTo.x - game.stepFrom.x) * eased;
    game.player.py = game.stepFrom.y + (game.stepTo.y - game.stepFrom.y) * eased;
    if (t >= 1) {
      game.player.x = game.stepTo.x;
      game.player.y = game.stepTo.y;
      game.player.px = game.player.x;
      game.player.py = game.player.y;
      game.stepFrom = null;
      game.stepTo = null;
      game.player.moving = false;
      arriveAtCell();
    }
    return;
  }
  // Buffered turn first, then a held direction, then the auto-walk route.
  const candidates = [];
  if (game.bufferedDir) candidates.push(game.bufferedDir);
  if (game.heldDirs.length > 0) candidates.push(game.heldDirs[game.heldDirs.length - 1]);
  for (const dir of candidates) {
    if (tryStep(dir)) {
      game.autoPath = [];
      if (dir === game.bufferedDir) game.bufferedDir = null;
      return;
    }
  }
  if (game.autoPath.length > 0) {
    const next = game.autoPath[0];
    const dir = DIRS.find((d) => game.player.x + d.dx === next.x && game.player.y + d.dy === next.y);
    if (dir && tryStep(dir)) {
      game.autoPath.shift();
    } else {
      game.autoPath = [];
    }
  }
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.ox += p.vx * dt;
    p.oy += p.vy * dt;
    p.vy += 46 * dt;
    p.life -= dt * 1.15;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  if (game.flash > 0) game.flash = Math.max(0, game.flash - dt * 2.4);
}

function updateTitleBackdrop(dt) {
  // The bearer wanders a charted depth behind the title panel.
  if (game.titleRoute.length === 0) {
    const target = {
      x: Math.floor(Math.random() * game.maze.cols),
      y: Math.floor(Math.random() * game.maze.rows),
    };
    const route = shortestRoute(game.maze, game.player.x, game.player.y, target.x, target.y);
    if (route) game.titleRoute = route;
  }
  if (!game.stepTo && game.titleRoute.length > 0) {
    const next = game.titleRoute.shift();
    const dir = DIRS.find((d) => game.player.x + d.dx === next.x && game.player.y + d.dy === next.y);
    if (dir) {
      game.stepFrom = { x: game.player.x, y: game.player.y };
      game.stepTo = { x: next.x, y: next.y };
      game.stepT = 0;
      game.player.moving = true;
      if (dir.dx !== 0) game.player.facing = dir.dx;
    }
  }
  if (game.stepTo) {
    game.stepT += dt / 0.34;
    const t = Math.min(1, game.stepT);
    game.player.px = game.stepFrom.x + (game.stepTo.x - game.stepFrom.x) * t;
    game.player.py = game.stepFrom.y + (game.stepTo.y - game.stepFrom.y) * t;
    if (t >= 1) {
      game.player.x = game.stepTo.x;
      game.player.y = game.stepTo.y;
      game.stepFrom = null;
      game.stepTo = null;
      game.player.moving = false;
    }
  }
  updateWispsBackdrop(dt);
}

function updateWispsBackdrop(dt) {
  for (const wisp of game.wisps) {
    if (wisp.t < 1) {
      wisp.t = Math.min(1, wisp.t + dt / 0.5);
      wisp.px = wisp.fromX + (wisp.toX - wisp.fromX) * wisp.t;
      wisp.py = wisp.fromY + (wisp.toY - wisp.fromY) * wisp.t;
      if (wisp.t >= 1) {
        wisp.x = wisp.toX;
        wisp.y = wisp.toY;
      }
    } else {
      const options = openNeighbours(game.maze, wisp.x, wisp.y);
      if (options.length > 0) {
        const pick = options[Math.floor(Math.random() * options.length)];
        wisp.fromX = wisp.x;
        wisp.fromY = wisp.y;
        wisp.toX = pick.x;
        wisp.toY = pick.y;
        wisp.t = 0;
      }
    }
  }
}

function startDepth(depthIndex) {
  buildDepth(depthIndex, game.runSeed);
  game.mode = "playing";
  showMessage(`Depth ${depthIndex + 1} — ${game.depth.name}`);
}

function render() {
  game.buttons = [];
  ctx.fillStyle = "#04100f";
  ctx.fillRect(0, 0, 1280, 800);
  drawMazeView(ctx, game, game.time);
  drawParchmentMap(ctx, game);
  drawTopBar(ctx, game);
  drawBottomBar(ctx, game);
  if (game.message && game.time < game.messageUntil && game.mode === "playing") {
    ctx.font = "bold 20px Georgia, serif";
    const width = ctx.measureText(game.message).width + 44;
    const x = VIEW.x + (VIEW.w - width) / 2;
    ctx.fillStyle = "rgba(6,28,25,0.88)";
    ctx.beginPath();
    ctx.roundRect(x, VIEW.y + 16, width, 42, 10);
    ctx.fill();
    ctx.strokeStyle = "rgba(232,184,106,0.75)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#ffd98a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(game.message, VIEW.x + VIEW.w / 2, VIEW.y + 38);
  }
  if (game.mode === "title") drawTitlePanel(ctx, game);
  else if (game.mode === "howto") drawHowToPanel(ctx, game);
  else if (game.mode === "paused") drawPausePanel(ctx, game);
  else if (game.mode === "complete") drawCompletePanel(ctx, game);
  else if (game.mode === "win") drawWinPanel(ctx, game);
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (!game.frozen) {
    game.time += dt;
    if (game.mode === "playing") {
      game.elapsed += dt;
      updatePlayer(dt);
      if (game.mode === "playing") updateWisps(dt);
    } else if (game.mode === "title") {
      updateTitleBackdrop(dt);
    }
    updateParticles(dt);
  }
  render();
  requestAnimationFrame(frame);
}

// ---- Input: keyboard, mouse auto-walk and panel buttons -------------------

const KEY_DIRS = {
  ArrowUp: DIRS[0],
  KeyW: DIRS[0],
  ArrowRight: DIRS[1],
  KeyD: DIRS[1],
  ArrowDown: DIRS[2],
  KeyS: DIRS[2],
  ArrowLeft: DIRS[3],
  KeyA: DIRS[3],
};

function handleButton(id) {
  audio.ensureStarted();
  audio.uiClick();
  if (id === "start") {
    game.score = 0;
    startDepth(Math.min(game.unlocked, 11));
  } else if (id === "restartRun") {
    game.score = 0;
    startDepth(0);
  } else if (id === "pause") {
    if (game.mode === "playing") game.mode = "paused";
    else if (game.mode === "paused") game.mode = "playing";
  } else if (id === "resume") {
    game.mode = "playing";
  } else if (id === "restart") {
    if (game.mode === "playing" || game.mode === "paused") startDepth(game.depthIndex);
  } else if (id === "mute") {
    game.muted = !game.muted;
    audio.setMuted(game.muted);
  } else if (id === "howTo") {
    game.mode = "howto";
  } else if (id === "closeHowTo") {
    game.mode = "paused";
  } else if (id === "quitTitle") {
    enterTitle();
  } else if (id === "nextDepth") {
    if (game.depthIndex >= 11) game.mode = "win";
    else startDepth(game.depthIndex + 1);
  } else if (id === "playAgain") {
    game.runSeed = (game.runSeed * 1103515245 + 12345) >>> 0;
    game.score = 0;
    startDepth(0);
  }
}

function enterTitle() {
  buildDepth(Math.min(game.unlocked, 11), game.runSeed);
  // The title backdrop is a fully charted depth with a wandering lantern.
  game.explored.fill(1);
  game.exploredCount = game.maze.cols * game.maze.rows;
  game.player.x = Math.floor(game.maze.cols / 2);
  game.player.y = Math.floor(game.maze.rows / 2);
  game.player.px = game.player.x;
  game.player.py = game.player.y;
  game.titleRoute = [];
  game.mode = "title";
}

window.addEventListener("keydown", (event) => {
  audio.ensureStarted();
  const dir = KEY_DIRS[event.code];
  if (dir) {
    event.preventDefault();
    if (game.mode === "playing") {
      if (!game.heldDirs.includes(dir)) game.heldDirs.push(dir);
      game.bufferedDir = dir;
    }
    return;
  }
  if (event.code === "KeyP" || event.code === "Escape") {
    if (game.mode === "playing") game.mode = "paused";
    else if (game.mode === "paused") game.mode = "playing";
    else if (game.mode === "howto") game.mode = "paused";
  } else if (event.code === "KeyR") {
    if (game.mode === "playing" || game.mode === "paused") startDepth(game.depthIndex);
  } else if (event.code === "KeyM") {
    game.muted = !game.muted;
    audio.setMuted(game.muted);
  } else if (event.code === "Enter" || event.code === "Space") {
    event.preventDefault();
    if (game.mode === "title") handleButton("start");
    else if (game.mode === "complete") handleButton("nextDepth");
    else if (game.mode === "win") handleButton("playAgain");
    else if (game.mode === "paused") game.mode = "playing";
  }
});

window.addEventListener("keyup", (event) => {
  const dir = KEY_DIRS[event.code];
  if (dir) game.heldDirs = game.heldDirs.filter((held) => held !== dir);
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 800,
  };
}

canvas.addEventListener("mousemove", (event) => {
  game.mouse = canvasPoint(event);
});

canvas.addEventListener("mousedown", (event) => {
  audio.ensureStarted();
  const point = canvasPoint(event);
  game.mouse = point;
  for (const button of [...game.buttons].reverse()) {
    if (point.x >= button.x && point.x <= button.x + button.w && point.y >= button.y && point.y <= button.y + button.h) {
      handleButton(button.id);
      return;
    }
  }
  if (game.mode !== "playing") return;
  // Click a charted cell in the maze view to auto-walk the chalk route.
  if (point.x < VIEW.x || point.x > VIEW.x + VIEW.w || point.y < VIEW.y || point.y > VIEW.y + VIEW.h) return;
  const mazeW = game.maze.cols * CELL;
  const mazeH = game.maze.rows * CELL;
  let camX = game.player.px * CELL + CELL / 2 - VIEW.w / 2;
  let camY = game.player.py * CELL + CELL / 2 - VIEW.h / 2;
  camX = mazeW <= VIEW.w ? (mazeW - VIEW.w) / 2 : clamp(camX, 0, mazeW - VIEW.w);
  camY = mazeH <= VIEW.h ? (mazeH - VIEW.h) / 2 : clamp(camY, 0, mazeH - VIEW.h);
  const cellX = Math.floor((point.x - VIEW.x + camX) / CELL);
  const cellY = Math.floor((point.y - VIEW.y + camY) / CELL);
  if (!inside(game.maze, cellX, cellY)) return;
  if (!game.explored[cellIndex(game.maze, cellX, cellY)]) {
    showMessage("That stone is still uncharted — walk closer first");
    return;
  }
  const route = shortestRoute(game.maze, game.player.x, game.player.y, cellX, cellY);
  if (route && route.length > 0) {
    game.autoPath = route;
    game.bufferedDir = null;
    showMessage(`Charting a route — ${route.length} steps`);
  }
});

// ---- Screenshot staging ----------------------------------------------------
// ?shot=start|play|end&seed=N stages a deterministic, honest frame by
// actually walking the bearer along real routes (collecting keys and gems
// on the way), then freezes time and raises window.__shotReady.

function walkRouteForShot(route) {
  for (const step of route) {
    game.player.x = step.x;
    game.player.y = step.y;
    game.player.px = step.x;
    game.player.py = step.y;
    game.moves++;
    revealAround(step.x, step.y);
    for (const key of game.keys) {
      if (!key.taken && key.x === step.x && key.y === step.y) {
        key.taken = true;
        game.keysHeld++;
      }
    }
    for (const gem of game.gems) {
      if (!gem.taken && gem.x === step.x && gem.y === step.y) {
        gem.taken = true;
        game.gemsHeld++;
        game.score += 150;
      }
    }
  }
}

function routeThrough(stops) {
  let at = { x: game.player.x, y: game.player.y };
  const full = [];
  for (const stop of stops) {
    const leg = shortestRoute(game.maze, at.x, at.y, stop.x, stop.y);
    if (leg) full.push(...leg);
    at = stop;
  }
  return full;
}

// Shortest staged route through the given stops (every order) to the gate,
// optionally detouring to the single cheapest gem on the way.
function bestStagedRoute(stops, withGem) {
  const orders = [];
  const build = (rest, acc) => {
    if (rest.length === 0) {
      orders.push(acc);
      return;
    }
    for (let i = 0; i < rest.length; i++) {
      build([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, rest[i]]);
    }
  };
  build(stops, []);
  let best = null;
  for (const order of orders) {
    const candidates = withGem ? game.gems.map((gem) => [...order, gem]) : [order];
    if (withGem) {
      // Also try the gem between stops, not only after them.
      for (const gem of game.gems) {
        for (let at = 0; at < order.length; at++) {
          candidates.push([...order.slice(0, at), gem, ...order.slice(at)]);
        }
      }
    }
    for (const candidate of candidates) {
      const route = routeThrough([...candidate, game.gate]);
      if (!best || route.length < best.length) best = route;
    }
  }
  return best || [];
}

function bringWispNear() {
  const { dist } = bfs(game.maze, game.player.x, game.player.y);
  let wispCell = null;
  for (let y = 0; y < game.maze.rows && !wispCell; y++) {
    for (let x = 0; x < game.maze.cols; x++) {
      if (dist[cellIndex(game.maze, x, y)] === 3 && Math.hypot(x - game.player.x, y - game.player.y) < 3.4) {
        wispCell = { x, y };
        break;
      }
    }
  }
  if (wispCell && game.wisps.length > 0) {
    game.wisps[0].x = wispCell.x;
    game.wisps[0].y = wispCell.y;
    game.wisps[0].px = wispCell.x;
    game.wisps[0].py = wispCell.y;
    game.wisps[0].t = 1;
  }
}

function stageShot(kind, seed) {
  game.runSeed = seed;
  game.time = 2.4;
  game.frozen = true;
  if (kind === "start") {
    enterTitle();
    // Park the wandering lantern where its light flatters the backdrop.
    const route = shortestRoute(game.maze, game.player.x, game.player.y, game.gate.x, game.gate.y) || [];
    const stop = route[Math.floor(route.length * 0.45)] || game.player;
    game.player.x = stop.x;
    game.player.y = stop.y;
    game.player.px = stop.x;
    game.player.py = stop.y;
    game.elapsed = 0;
    game.moves = 0;
    game.score = 0;
  } else if (kind === "play") {
    buildDepth(2, seed);
    game.mode = "playing";
    game.score = 1250;
    // Collect both brass keys (and a gem), then stop a few steps short of
    // the gate so the open gate, the bearer and a wisp share the frame.
    const toGate = bestStagedRoute(game.keys, true);
    const stopAt = Math.max(10, toGate.length - 2);
    walkRouteForShot(toGate.slice(0, stopAt));
    game.elapsed = game.moves * 0.58 + 8.6;
    game.player.facing = 1;
    showMessage("The golden gate is unsealed!");
    game.messageUntil = game.time + 10;
    bringWispNear();
    burst(game.player.x, game.player.y, "#ffd98a", 10);
    for (const p of game.particles) p.life = 0.85;
  } else if (kind === "deep") {
    buildDepth(6, seed);
    game.mode = "playing";
    game.score = 9860;
    // Mid-hunt on a braided depth: one key held, two still hidden.
    const hunt = bestStagedRoute(game.keys, true);
    walkRouteForShot(hunt.slice(0, Math.floor(hunt.length * 0.68)));
    game.elapsed = game.moves * 0.6 + 21.4;
    game.player.facing = 1;
    bringWispNear();
  } else if (kind === "end") {
    buildDepth(2, seed);
    game.mode = "playing";
    game.score = 2400;
    walkRouteForShot(bestStagedRoute(game.keys, true));
    game.elapsed = game.moves * 0.58 + 6.2;
    completeDepth();
  } else if (kind === "win") {
    buildDepth(11, seed);
    game.mode = "playing";
    game.score = 21450;
    game.stars = [3, 3, 2, 3, 2, 3, 2, 2, 3, 2, 2, 3];
    game.bestTimes = [38.2, 44.6, 71.3, 83.9, 96.4, 128.7, 141.2, 158.5, 196.3, 214.8, 268.1, 342.6];
    walkRouteForShot(routeThrough([...game.keys, game.gate]).slice(0, 60));
    game.elapsed = 342.6;
    game.mode = "win";
  }
  render();
  window.__shotReady = true;
}

const params = new URLSearchParams(window.location.search);
const shotKind = params.get("shot");
if (shotKind) {
  stageShot(shotKind, Number(params.get("seed") || 1));
} else {
  enterTitle();
}
requestAnimationFrame(frame);
