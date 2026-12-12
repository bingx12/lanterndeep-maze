// The twelve depths of the drowned undercroft. Each depth grows, asks for
// more brass keys, adds patrolling wisps and rotates its maze algorithm so
// later depths braid into loops instead of pure dead-end trees.

export const DEPTHS = [
  { name: "The Sunken Vestibule", cols: 15, rows: 11, keys: 1, gems: 4, wisps: 0, braid: 0.0, algo: "backtracker" },
  { name: "Chapel of Low Water", cols: 17, rows: 12, keys: 1, gems: 5, wisps: 1, braid: 0.05, algo: "prim" },
  { name: "The Cartographer's Vault", cols: 19, rows: 13, keys: 2, gems: 6, wisps: 1, braid: 0.08, algo: "kruskal" },
  { name: "Gallery of Drowned Bells", cols: 21, rows: 14, keys: 2, gems: 6, wisps: 1, braid: 0.12, algo: "backtracker" },
  { name: "The Flooded Scriptory", cols: 23, rows: 15, keys: 2, gems: 7, wisps: 2, braid: 0.15, algo: "prim" },
  { name: "Stair of the Ninth Tide", cols: 25, rows: 17, keys: 2, gems: 8, wisps: 2, braid: 0.18, algo: "kruskal" },
  { name: "The Ossuary Maze", cols: 27, rows: 18, keys: 3, gems: 8, wisps: 2, braid: 0.2, algo: "backtracker" },
  { name: "Hall of the Brass Choir", cols: 29, rows: 19, keys: 3, gems: 9, wisps: 3, braid: 0.24, algo: "prim" },
  { name: "The Lanternless Deep", cols: 31, rows: 21, keys: 3, gems: 10, wisps: 3, braid: 0.27, algo: "kruskal" },
  { name: "Vault of the Last Map", cols: 33, rows: 22, keys: 3, gems: 10, wisps: 3, braid: 0.3, algo: "backtracker" },
  { name: "The Undertow Galleries", cols: 37, rows: 25, keys: 3, gems: 12, wisps: 4, braid: 0.34, algo: "prim" },
  { name: "Heart of the Undercroft", cols: 41, rows: 29, keys: 3, gems: 14, wisps: 4, braid: 0.38, algo: "kruskal" },
];

export function depthSeed(depthIndex, runSeed) {
  return (runSeed * 2654435761 + (depthIndex + 1) * 40503 + 12345) >>> 0;
}
