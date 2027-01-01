// The LiDAR race car drawing: its track, and what the car's laser sees at any point of a lap.
// Lap.astro uses it twice, once at build time for the still picture and then live in the browser.
// The loop is the centre line of the project's own Circuit track, on a 160 x 110 grid.
const LINE = '50.8,21 44.1,21 34.8,21.6 27,24.1 20.3,28.7 15.1,35 11.9,42.5 10.7,50.8 10.6,56.4 10.6,63.4 10.7,69.3 11.7,77.9 14.7,85.5 19.7,91.9 26.3,96.7 34,99.5 42.9,100.2 49.2,100.2 57.2,100.2 66.9,100.2 76.7,100.2 86.4,100.2 94.7,100.2 101.2,100.2 110.2,100.2 115.7,100.2 121.2,99.5 125.7,95.1 125.5,88.8 120.6,84.7 114.6,84.1 108.5,84.1 98.4,84.1 91.9,84.1 82.7,84.1 77.2,83.8 71.8,81.8 67.7,77.8 65.6,72.5 65.8,66.9 68.3,61.8 72.7,58.1 78.4,56.5 84.6,56.3 90.6,56.3 96.1,55.6 101.9,51.7 105.3,46.3 108.6,41.5 114.7,38 120.6,37.6 127.4,37.6 134.3,37.5 140.4,36 144.9,32.6 147.6,27.7 148.1,22 146.3,16.6 142.4,12.5 137.2,10.3 128.6,9.7 120.5,10.4 113.3,12.9 105.1,17.4 98,20.1 90,21 77.8,21 69,21 59.3,21'
  .split(' ').map((p) => p.split(',').map(Number));
const W = 160, H = 110, HALF = 4.9, RANGE = 23; // half the road's width, and 12 m of laser range
const RAYS = 24;

// walk the loop in steps of about half a cell
const path = LINE.flatMap(([x, y], i) => {
  const [u, v] = LINE[(i + 1) % LINE.length], n = Math.ceil(Math.hypot(u - x, v - y) * 2);
  return Array.from({ length: n }, (_, j) => [x + ((u - x) * j) / n, y + ((v - y) * j) / n]);
});
const road = new Uint8Array(W * H);
for (const [x, y] of path)
  for (let j = Math.floor(y - HALF); j <= y + HALF; j++)
    for (let i = Math.floor(x - HALF); i <= x + HALF; i++)
      if (Math.hypot(i + 0.5 - x, j + 0.5 - y) <= HALF) road[j * W + i] = 1;
const on = (x, y) => road[Math.floor(y) * W + Math.floor(x)] === 1;

// walls: the cells just off the road, joined into runs
const wall = (x, y) => !on(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => on(x + a, y + b));
export let walls = '';
for (let y = 1; y < H - 1; y++)
  for (let x = 1; x < W - 1; x++) {
    let n = 0;
    while (x + n < W - 1 && wall(x + n, y)) n++;
    if (n) { walls += `M${x} ${y}h${n}v1h-${n}z`; x += n; }
  }

// grass: a sparse dot pattern everywhere off the road
export let grass = '';
for (let y = 2; y < H - 1; y += 4)
  for (let x = 2 + (y % 8 === 2 ? 0 : 2); x < W - 1; x += 4)
    if (!on(x, y) && ![-2, -1, 1, 2].some((k) => on(Math.min(W - 1, Math.max(0, x + k)), y) || on(x, Math.min(H - 1, Math.max(0, y + k))))) grass += `M${x} ${y}h1v1h-1z`;

// the start line: a checkered strip across the road
const [sx, sy] = LINE[0].map(Math.round);
export const start = Array.from({ length: 10 }, (_, i) => `M${sx + (i % 2)} ${sy - 5 + i}h1v1h-1z`).join('');

export const length = path.length;
const ahead = (at, n) => path[(at + n) % length];
const heading = (at) => { const [x, y] = ahead(at, 0), [u, v] = ahead(at, 6); return Math.atan2(v - y, u - x); };

// the next spot on the lap: it brakes for corners and speeds up on the straights
export const next = (at) => {
  const bend = Math.abs(Math.sin(heading((at + 14) % length) - heading(at)));
  return (at + (bend > 0.35 ? 4 : bend > 0.12 ? 6 : 9)) % length;
};

// at one spot on the lap: the car, its laser beams, and where they hit a wall
// (beams and hits are drawn as strokes, which keeps them short)
export const look = (at) => {
  const [x, y] = path[at], turn = heading(at);
  let beams = '', hits = '';
  for (let r = 0; r < RAYS; r++) {
    const a = turn + ((r + 0.5) / RAYS) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
    let d = 0;
    while (d < RANGE && on(x + dx * d, y + dy * d)) d += 0.25;
    for (let s = 5; s < d - 1; s += 3) beams += `M${Math.floor(x + dx * s)} ${Math.floor(y + dy * s)}h1`;
    if (d < RANGE) hits += `M${Math.floor(x + dx * d) - 1} ${Math.floor(y + dy * d)}h3`;
  }
  const [w, h] = Math.abs(Math.cos(turn)) > 0.8 ? [7, 4] : Math.abs(Math.sin(turn)) > 0.8 ? [4, 7] : [5, 5];
  return { beams, hits, car: `M${Math.round(x - w / 2)} ${Math.round(y - h / 2)}h${w}v${h}h-${w}z` };
};
