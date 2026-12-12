// Maze generation and route-finding. A maze is a grid of cells; each cell
// keeps four wall flags (N, E, S, W). Three generators rotate by depth:
// recursive backtracker (long winding rivers), Prim's (bushy, many short
// branches) and Kruskal (even, impartial). Braiding then knocks through a
// share of dead ends so deeper levels loop and reward route choice.

import { makeRng, rngInt, shuffle } from "./rng.js";

export const DIRS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2, name: "north" },
  { dx: 1, dy: 0, wall: 1, opposite: 3, name: "east" },
  { dx: 0, dy: 1, wall: 2, opposite: 0, name: "south" },
  { dx: -1, dy: 0, wall: 3, opposite: 1, name: "west" },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inside(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

function blankMaze(cols, rows) {
  const walls = new Uint8Array(cols * rows);
  walls.fill(0b1111);
  return { cols, rows, walls };
}

function carve(maze, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  maze.walls[cellIndex(maze, x, y)] &= ~(1 << dir.wall);
  maze.walls[cellIndex(maze, nx, ny)] &= ~(1 << dir.opposite);
}

export function hasWall(maze, x, y, dir) {
  return (maze.walls[cellIndex(maze, x, y)] & (1 << dir.wall)) !== 0;
}

export function openNeighbours(maze, x, y) {
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (inside(maze, nx, ny) && !hasWall(maze, x, y, dir)) out.push({ x: nx, y: ny, dir });
  }
  return out;
}

export function degree(maze, x, y) {
  return openNeighbours(maze, x, y).length;
}

function generateBacktracker(maze, rng) {
  const seen = new Uint8Array(maze.cols * maze.rows);
  const stack = [{ x: 0, y: 0 }];
  seen[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      return inside(maze, nx, ny) && !seen[cellIndex(maze, nx, ny)];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[rngInt(rng, options.length)];
    carve(maze, cur.x, cur.y, dir);
    const next = { x: cur.x + dir.dx, y: cur.y + dir.dy };
    seen[cellIndex(maze, next.x, next.y)] = 1;
    stack.push(next);
  }
}

function generatePrim(maze, rng) {
  const inMaze = new Uint8Array(maze.cols * maze.rows);
  const frontier = [];
  const startX = rngInt(rng, maze.cols);
  const startY = rngInt(rng, maze.rows);
  inMaze[cellIndex(maze, startX, startY)] = 1;
  const addFrontier = (x, y) => {
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (inside(maze, nx, ny) && !inMaze[cellIndex(maze, nx, ny)]) {
        frontier.push({ x: nx, y: ny });
      }
    }
  };
  addFrontier(startX, startY);
  while (frontier.length > 0) {
    const pick = rngInt(rng, frontier.length);
    const cell = frontier[pick];
    frontier.splice(pick, 1);
    if (inMaze[cellIndex(maze, cell.x, cell.y)]) continue;
    const links = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return inside(maze, nx, ny) && inMaze[cellIndex(maze, nx, ny)];
    });
    if (links.length === 0) continue;
    carve(maze, cell.x, cell.y, links[rngInt(rng, links.length)]);
    inMaze[cellIndex(maze, cell.x, cell.y)] = 1;
    addFrontier(cell.x, cell.y);
  }
}

function generateKruskal(maze, rng) {
  const parent = new Int32Array(maze.cols * maze.rows);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const find = (a) => {
    let root = a;
    while (parent[root] !== root) root = parent[root];
    while (parent[a] !== root) {
      const next = parent[a];
      parent[a] = root;
      a = next;
    }
    return root;
  };
  const edges = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (x + 1 < maze.cols) edges.push({ x, y, dir: DIRS[1] });
      if (y + 1 < maze.rows) edges.push({ x, y, dir: DIRS[2] });
    }
  }
  shuffle(rng, edges);
  for (const edge of edges) {
    const a = cellIndex(maze, edge.x, edge.y);
    const b = cellIndex(maze, edge.x + edge.dir.dx, edge.y + edge.dir.dy);
    if (find(a) !== find(b)) {
      parent[find(a)] = find(b);
      carve(maze, edge.x, edge.y, edge.dir);
    }
  }
}

// Knock through walls at dead ends so the maze gains loops: a wrong turn
// can be recovered from, and wisps can be dodged around a block.
function braidMaze(maze, rng, fraction) {
  if (fraction <= 0) return;
  const deadEnds = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (degree(maze, x, y) === 1) deadEnds.push({ x, y });
    }
  }
  shuffle(rng, deadEnds);
  const target = Math.floor(deadEnds.length * fraction);
  let opened = 0;
  for (const cell of deadEnds) {
    if (opened >= target) break;
    if (degree(maze, cell.x, cell.y) !== 1) continue;
    const walled = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return inside(maze, nx, ny) && hasWall(maze, cell.x, cell.y, dir);
    });
    if (walled.length === 0) continue;
    carve(maze, cell.x, cell.y, walled[rngInt(rng, walled.length)]);
    opened++;
  }
}

export function generateMaze(cols, rows, algo, braid, seed) {
  const rng = makeRng(seed);
  const maze = blankMaze(cols, rows);
  if (algo === "prim") generatePrim(maze, rng);
  else if (algo === "kruskal") generateKruskal(maze, rng);
  else generateBacktracker(maze, rng);
  braidMaze(maze, rng, braid);
  maze.rng = rng;
  return maze;
}

// Breadth-first distances from one cell, plus the parent tree for routes.
export function bfs(maze, startX, startY) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const parent = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [cellIndex(maze, startX, startY)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % maze.cols;
    const cy = Math.floor(cur / maze.cols);
    for (const next of openNeighbours(maze, cx, cy)) {
      const ni = cellIndex(maze, next.x, next.y);
      if (dist[ni] === -1) {
        dist[ni] = dist[cur] + 1;
        parent[ni] = cur;
        queue.push(ni);
      }
    }
  }
  return { dist, parent };
}

export function routeTo(maze, parent, targetX, targetY) {
  const route = [];
  let cur = cellIndex(maze, targetX, targetY);
  if (parent[cur] === -1 && cur !== -1) {
    // The start cell itself has no parent; that is a route of length zero.
    return route;
  }
  while (cur !== -1) {
    route.push({ x: cur % maze.cols, y: Math.floor(cur / maze.cols) });
    cur = parent[cur];
  }
  route.reverse();
  route.shift();
  return route;
}

export function shortestRoute(maze, fromX, fromY, toX, toY) {
  const { parent, dist } = bfs(maze, fromX, fromY);
  if (dist[cellIndex(maze, toX, toY)] === -1) return null;
  return routeTo(maze, parent, toX, toY);
}

// Par for a depth: the shortest walk that starts at the entrance, collects
// every brass key in its best order and finishes at the golden gate. With
// at most three keys every order is tried exactly.
export function parRoute(maze, start, keys, gate) {
  const stops = [...keys];
  let best = null;
  const permutations = [];
  const build = (rest, acc) => {
    if (rest.length === 0) {
      permutations.push(acc);
      return;
    }
    for (let i = 0; i < rest.length; i++) {
      build([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, rest[i]]);
    }
  };
  build(stops, []);
  for (const order of permutations) {
    let at = start;
    let steps = 0;
    let ok = true;
    for (const stop of [...order, gate]) {
      const leg = shortestRoute(maze, at.x, at.y, stop.x, stop.y);
      if (!leg) {
        ok = false;
        break;
      }
      steps += leg.length;
      at = stop;
    }
    if (ok && (best === null || steps < best)) best = steps;
  }
  return best === null ? 0 : best;
}

// Pick spread-out far cells for keys, gems and wisp roosts: candidates are
// ranked by distance from the entrance and chosen with a minimum spacing.
export function pickFarCells(maze, start, count, rng, minSpacing, preferDeadEnds) {
  const { dist } = bfs(maze, start.x, start.y);
  const candidates = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[cellIndex(maze, x, y)];
      if (d < 6) continue;
      const dead = degree(maze, x, y) === 1;
      candidates.push({ x, y, d, score: d + (preferDeadEnds && dead ? 14 : 0) + rng() * 10 });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const chosen = [];
  for (const cand of candidates) {
    if (chosen.length >= count) break;
    const tooClose = chosen.some(
      (other) => Math.abs(other.x - cand.x) + Math.abs(other.y - cand.y) < minSpacing,
    );
    if (!tooClose) chosen.push({ x: cand.x, y: cand.y });
  }
  return chosen;
}

export function farthestCell(maze, start) {
  const { dist } = bfs(maze, start.x, start.y);
  let best = { x: maze.cols - 1, y: maze.rows - 1 };
  let bestDist = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > bestDist) {
        bestDist = d;
        best = { x, y };
      }
    }
  }
  return best;
}
