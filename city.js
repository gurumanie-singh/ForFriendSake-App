/* ForFriendSake: the city behind the home page.

   Central Singapore, from its real streets and buildings. Every dot is a street lamp or
   a window. Two rules hold everywhere:
     1. A light is somebody who is there. An outline is somebody who said they would come.
     2. Colour belongs to people. The city itself has none.

   Drawn with WebGL and no library. It rests when nothing moves, stops when it is covered,
   and cuts instead of flying for people who prefer less motion.
   Streets and buildings: © OpenStreetMap contributors, ODbL. See README.md. */

const root = document.documentElement;
const canvas = document.getElementById("city");
const labels = document.getElementById("labels");
const hint = document.getElementById("hint");
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const CHECK_IN = 250; // metres, the same as in the app
const RAD = Math.PI / 180;

/* ── The people ───────────────────────────────────────────── */

// Homes are metres east and north of the middle of the map.
const PEOPLE = [
  { id: "you", name: "You", home: [-1330, -1150], delay: 0.5 },
  { id: "maya", name: "Maya", home: [-2060, -60], delay: 0 },
  { id: "daniel", name: "Daniel", home: [-1010, 700], delay: 0.25 },
  { id: "priya", name: "Priya", home: [640, -640], delay: 0.7 },
  { id: "jo", name: "Jo", home: [-1290, -440], delay: 0 },
];
const JO = 4;

// What they say, and when. Everyone knows a Jo.
const SAY = {
  tonight: { maya: "on my way", daniel: "5 minutes", priya: "here already", jo: "leaving now" },
  tuesday: { maya: "we should hang out", daniel: "yesss", priya: "so down", you: "when though", jo: "for real this time" },
  wednesday: { maya: "I’m in", daniel: "in", priya: "in!", you: "I’m in", jo: "100%" },
  thursday: { jo: "leaving now" },
  friday: {},
  end: { jo: "told you I’d come" },
};

const PLACES = [
  ["Maxwell Food Centre", -811, -714],
  ["Haji Lane", 771, 1543],
  ["Tiong Bahru Market", -2165, -223],
  ["Merlion Park", 240, -60],
  ["Golden Mile Food Centre", 1321, 1821],
  ["Lau Pa Sat", -169, -688],
  ["Fort Canning Park", -640, 830],
  ["Gardens by the Bay", 1328, -534],
  ["Tekka Centre", -160, 2180],
  ["Clarke Quay", -612, 400],
  ["National Gallery", -59, 384],
  ["Hong Lim Park", -667, -51],
  ["Amoy Street Food Centre", -593, -829],
  ["Marina Bay Sands", 808, -400],
  ["Esplanade", 400, 316],
];

// Other squads, out on other nights. The ranks are the ones in the app's own demo.
const SQUADS = [
  { name: "Sunday Runners", rank: 1, at: [1210, -330] },
  { name: "Trail Crew", rank: 2, at: [-640, 830] },
  { name: "Board Game Night", rank: 3, at: [771, 1543] },
  { name: "Supper Club", rank: 5, at: [1321, 2320] },
  { name: "Pickleball Pals", rank: 6, at: [-2330, 640] },
];

/* ── Reading the city ─────────────────────────────────────── */

// Varints with zigzag steps from the point before. README.md says how it is made.
function readCity(bytes) {
  let at = 0, x = 0, y = 0;
  const number = () => {
    let value = 0, scale = 1, byte;
    do { byte = bytes[at++]; value += (byte & 127) * scale; scale *= 128; } while (byte & 128);
    return value;
  };
  const step = () => { const n = number(); return n & 1 ? -(n + 1) / 2 : n / 2; };
  const line = () => {
    const n = number(), out = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { x += step(); y += step(); out[i * 2] = x; out[i * 2 + 1] = y; }
    return out;
  };
  const many = (one) => Array.from({ length: number() }, one);
  const streets = many(() => ({ kind: bytes[at++], name: number(), line: line() }));
  const shore = many(line);
  const towers = many(() => ({ height: number() * 2, line: line() }));
  const size = number();
  const names = new TextDecoder().decode(bytes.subarray(at, at + size)).split("\n");
  return { streets, shore, towers, names };
}

/* ── Lamps, windows and walls ─────────────────────────────── */

const LIGHT = [0.85, 0.95, 0.95, 0.82, 0.72, 0.52, 0.55, 0.6]; // motorway … footbridge
let dots, trail, walls, edges, lines, lampCount, dotCount;
const streets = [], grid = new Map(), nodes = [], nodeAt = new Map();

const cell = (x, y) => Math.round(x / 120) * 1000 + Math.round(y / 120);

function build(city) {
  const p = [];
  const dot = (x, y, z, light, size) => p.push(x, y, z, light, size);
  const along = (line, gap, each) => {
    let carry = 0, before = 0;
    for (let i = 0; i + 3 < line.length; i += 2) {
      const x = line[i], y = line[i + 1], dx = line[i + 2] - x, dy = line[i + 3] - y, length = Math.hypot(dx, dy);
      let t = carry;
      for (; t < length; t += gap) each(x + (dx * t) / length, y + (dy * t) / length, before + t);
      carry = t - length;
      before += length;
    }
    return before;
  };
  const thread = [];
  const node = (x, y) => {
    const key = x * 20000 + y;
    if (!nodeAt.has(key)) { nodeAt.set(key, nodes.length); nodes.push({ x, y, ways: [] }); }
    return nodeAt.get(key);
  };

  city.streets.forEach(({ kind, name, line }, index) => {
    const far = Math.hypot(line[0], line[1]) > 4200;
    const street = { kind, line, name: name ? city.names[name - 1] : "", first: p.length / 5, at: [], length: 0, from: 0, to: 0 };
    street.length = along(line, far ? 34 : kind < 5 ? 13 : 15, (x, y, t) => {
      const lamp = p.length / 5, key = cell(x, y);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push([x, y, index, t]);
      street.at.push(t);
      dot(x, y, 0, LIGHT[kind], kind < 4 ? 1.25 : 1);
      return lamp;
    });
    if (!far) for (let i = 0; i + 3 < line.length; i += 2) thread.push(line[i], line[i + 1], 0, line[i + 2], line[i + 3], 0);
    if (kind !== 0) { // nobody walks along a motorway
      street.from = node(line[0], line[1]);
      street.to = node(line[line.length - 2], line[line.length - 1]);
      nodes[street.from].ways.push([street.to, index]);
      nodes[street.to].ways.push([street.from, index]);
    }
    streets.push(street);
  });
  lampCount = p.length / 5;
  city.shore.forEach((line) => along(line, 17, (x, y) => dot(x, y, 0, 0.3, 0.8)));

  // Windows are lit in the same places every time.
  let seed = 7;
  const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const wall = [], edge = [];
  for (const { height: h, line: a } of city.towers) {
    const n = a.length / 2, far = Math.hypot(a[0], a[1]) > 2600, floor = far ? 14 : 9, bay = far ? 13 : 8.5;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x = a[i * 2], y = a[i * 2 + 1], X = a[j * 2], Y = a[j * 2 + 1], length = Math.hypot(X - x, Y - y) || 1;
      wall.push(x, y, 0, X, Y, 0, X, Y, h, x, y, 0, X, Y, h, x, y, h);
      if (i > 0 && i < n - 1) wall.push(a[0], a[1], h, x, y, h, X, Y, h);
      edge.push(x, y, 0, x, y, h, x, y, h, X, Y, h);
      if (length < 6) continue;
      const bays = Math.max(1, Math.round(length / bay)), out = [((Y - y) / length) * 0.8, (-(X - x) / length) * 0.8];
      for (let k = 0; k < bays; k++) {
        const s = (k + 0.5) / bays;
        for (let z = floor * 0.7; z < h - 3; z += floor) {
          if (chance() < 0.42) dot(x + (X - x) * s + out[0], y + (Y - y) * s + out[1], z, 0.3 + chance() * 0.55, 0.72);
        }
      }
    }
  }
  dots = new Float32Array(p);
  dotCount = dots.length / 5;
  trail = new Float32Array(lampCount * 2);
  walls = new Float32Array(wall);
  edges = new Float32Array(edge);
  lines = new Float32Array(thread);
}

/* ── Finding the way ──────────────────────────────────────── */

// The closest lamp to a spot: { x, y, street, t }, or null out at sea.
function nearest(x, y, reach = 260, walkable = true) {
  const cx = Math.round(x / 120), cy = Math.round(y / 120), span = Math.ceil(reach / 120) + 1;
  let best = null, distance = reach;
  for (let i = -span; i <= span; i++) {
    for (let j = -span; j <= span; j++) {
      for (const lamp of grid.get((cx + i) * 1000 + cy + j) || []) {
        const d = Math.hypot(lamp[0] - x, lamp[1] - y);
        const street = streets[lamp[2]];
        if (d < distance && (!walkable || (street.kind !== 0 && nodes[street.from].cost !== Infinity))) {
          distance = d;
          best = { x: lamp[0], y: lamp[1], street: lamp[2], t: lamp[3] };
        }
      }
    }
  }
  return best;
}

// Walking distance from the pin to every junction, worked out once for each plan.
function measureFrom(spot) {
  for (const n of nodes) { n.cost = Infinity; n.back = -1; }
  const heap = [];
  const push = (cost, id) => {
    let i = heap.push([cost, id]) - 1;
    while (i && heap[(i - 1) >> 1][0] > heap[i][0]) { const up = (i - 1) >> 1; [heap[i], heap[up]] = [heap[up], heap[i]]; i = up; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        let low = i;
        for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k][0] < heap[low][0]) low = k;
        if (low === i) break;
        [heap[i], heap[low]] = [heap[low], heap[i]];
        i = low;
      }
    }
    return top;
  };
  const reach = (id, cost, street) => { if (cost < nodes[id].cost) { nodes[id].cost = cost; nodes[id].back = street; push(cost, id); } };
  const start = streets[spot.street];
  reach(start.from, spot.t, spot.street);
  reach(start.to, start.length - spot.t, spot.street);
  while (heap.length) {
    const [cost, id] = pop();
    if (cost > nodes[id].cost) continue;
    for (const [next, street] of nodes[id].ways) reach(next, cost + streets[street].length, street);
  }
}

// A walk is a list of [street, from, to] pieces. This one leads to the measured spot.
function walkTo(start, spot) {
  const pieces = [];
  if (start.street === spot.street) { pieces.push([spot.street, start.t, spot.t]); return pieces; }
  const s = streets[start.street];
  const viaFrom = nodes[s.from].cost + start.t, viaTo = nodes[s.to].cost + s.length - start.t;
  let at = viaFrom < viaTo ? s.from : s.to;
  pieces.push([start.street, start.t, viaFrom < viaTo ? 0 : s.length]);
  for (let guard = 0; guard < 4000; guard++) {
    const index = nodes[at].back, street = streets[index];
    if (index === spot.street && Math.abs(nodes[at].cost - (at === street.from ? spot.t : street.length - spot.t)) < 0.01) {
      pieces.push([index, at === street.from ? 0 : street.length, spot.t]);
      break;
    }
    const forward = at === street.from;
    pieces.push([index, forward ? 0 : street.length, forward ? street.length : 0]);
    at = forward ? street.to : street.from;
  }
  return pieces;
}

const lengthOf = (pieces) => pieces.reduce((sum, [, a, b]) => sum + Math.abs(b - a), 0);

function pointOn(street, t) {
  const line = streets[street].line;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const dx = line[i + 2] - line[i], dy = line[i + 3] - line[i + 1], length = Math.hypot(dx, dy);
    if (t <= length || i + 5 >= line.length) { const k = length ? Math.min(1, t / length) : 0; return [line[i] + dx * k, line[i + 1] + dy * k]; }
    t -= length;
  }
  return [line[0], line[1]];
}

/* ── Drawing ──────────────────────────────────────────────── */

let gl, dotProgram, flatProgram, glowProgram, buffers;

const DOT_VERTEX = `
attribute vec3 p; attribute vec2 look; attribute vec2 trail;
uniform vec3 eye, right, up, ahead; uniform vec4 view; uniform vec4 lens;
uniform vec4 shade; uniform float shadeBy; uniform vec4 spot[7]; uniform vec3 base, warm, who[5];
uniform float now, lit, trails, most; uniform vec2 pin;
varying vec4 c;
void main() {
  vec3 v = p - eye; float z = dot(v, ahead);
  if (z < 24.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 1.0; c = vec4(0.0); return; }
  vec2 s = vec2(dot(v, right) * view.x, dot(v, up) * view.y) + view.zw * z;
  gl_Position = vec4(s, z - 42.0, z);
  float size = min(lens.x / z * 5.0 * look.y, 3.4) * lens.y, least = 1.15 * lens.y, b = look.x;
  if (size < least) { b *= size / least; size = least; }
  b *= exp(-z / lens.z) * lens.w;
  b *= smoothstep(0.0, 1.0, (lit - distance(p.xy, pin)) / 420.0);
  b *= mix(1.0 - shadeBy, 1.0, smoothstep(0.45, 1.1, length((s / z - shade.xy) / shade.zw)));
  float w = 0.0;
  for (int i = 0; i < 7; i++) w = max(w, spot[i].w * (1.0 - smoothstep(spot[i].z - 12.0, spot[i].z + 12.0, distance(p.xy, spot[i].xy))));
  vec3 tint = mix(base, warm, min(w * 1.6, 1.0));
  b *= 1.0 + w * 2.3;
  float h = trail.x > 0.0 ? trails * mix(0.42, 1.0, exp((trail.x - now) * 0.7)) : 0.0;
  if (h > 0.0) { tint = mix(tint, who[int(trail.y)], h); b = max(b, h * 0.95); }
  gl_PointSize = size * (1.0 + 0.5 * w + 0.75 * h);
  b = min(b, most);
  c = vec4(tint * b, b);
}`;
const DOT_FRAGMENT = `
precision mediump float; varying vec4 c;
void main() { gl_FragColor = c * smoothstep(0.52, 0.3, distance(gl_PointCoord, vec2(0.5))); }`;

const FLAT_VERTEX = `
attribute vec3 p; uniform vec3 eye, right, up, ahead; uniform vec4 view; uniform vec4 lens; uniform float nudge, lit; uniform vec2 pin;
uniform vec4 shade; uniform float shadeBy; varying float g;
void main() {
  vec3 v = p - eye; float z = dot(v, ahead); vec2 s = vec2(dot(v, right) * view.x, dot(v, up) * view.y) + view.zw * z;
  gl_Position = vec4(s, z - 40.0 - nudge, z);
  g = exp(-z / lens.z) * smoothstep(0.0, 1.0, (lit - distance(p.xy, pin)) / 420.0)
    * mix(1.0 - shadeBy, 1.0, smoothstep(0.45, 1.1, length((s / z - shade.xy) / shade.zw)));
}`;
const FLAT_FRAGMENT = `
precision mediump float; uniform vec4 colour; varying float g; void main() { gl_FragColor = colour * g; }`;

// Glows, discs and outlines: the people, the pin and the circle.
const GLOW_VERTEX = `
attribute vec3 p; attribute vec2 kind; attribute vec4 colour; uniform vec3 eye, right, up, ahead; uniform vec4 view; uniform float dpr;
varying vec4 c; varying float k, px;
void main() {
  vec3 v = p - eye; float z = dot(v, ahead);
  gl_Position = z < 24.0 ? vec4(0.0, 0.0, 2.0, 1.0) : vec4(vec2(dot(v, right) * view.x, dot(v, up) * view.y) + view.zw * z, 0.0, z);
  px = kind.x * dpr; gl_PointSize = px; c = colour; k = kind.y;
}`;
const GLOW_FRAGMENT = `
precision mediump float; varying vec4 c; varying float k, px;
void main() {
  float d = distance(gl_PointCoord, vec2(0.5)) * 2.0, soft = 2.5 / px, a;
  if (k < 0.5) { a = max(0.0, 1.0 - d); a = a * a * a; }
  else if (k < 1.5) a = px < 5.0 ? 1.0 - smoothstep(0.75, 1.1, d) : 1.0 - smoothstep(1.0 - soft, 1.0, d);
  else a = smoothstep(0.66 - soft, 0.66, d) * (1.0 - smoothstep(1.0 - soft, 1.0, d));
  gl_FragColor = c * a;
}`;

function program(vertex, fragment) {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.bindAttribLocation(made, 0, "p");
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) || "WebGL");
  const spots = {};
  return { made, at: (name) => (name in spots ? spots[name] : (spots[name] = gl.getUniformLocation(made, name))) };
}

function prepare() {
  dotProgram = program(DOT_VERTEX, DOT_FRAGMENT);
  flatProgram = program(FLAT_VERTEX, FLAT_FRAGMENT);
  glowProgram = program(GLOW_VERTEX, GLOW_FRAGMENT);
  const store = (data, use) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, use);
    return buffer;
  };
  const padded = new Float32Array(dotCount * 2);
  padded.set(trail);
  buffers = {
    dots: store(dots, gl.STATIC_DRAW),
    trail: store(padded, gl.DYNAMIC_DRAW),
    walls: store(walls, gl.STATIC_DRAW),
    edges: store(edges, gl.STATIC_DRAW),
    lines: store(lines, gl.STATIC_DRAW),
    glow: gl.createBuffer(),
  };
}

// Points an attribute at a buffer and switches off the ones the last program used.
let inUse = [];
function feed(made, list) {
  const next = [];
  for (const [name, buffer, size, stride, offset] of list) {
    const at = gl.getAttribLocation(made, name);
    if (at < 0) continue;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, offset);
    next.push(at);
  }
  for (const at of inUse) if (!next.includes(at)) gl.disableVertexAttribArray(at);
  inUse = next;
}

/* ── The camera ───────────────────────────────────────────── */

let width = 0, height = 0, dpr = 1, focal = 1;
let shot = null;          // where the camera is now
let eye, right, up, ahead; // and the same thing as vectors

/* Where to look from in each part of the page, measured from the pin:
   heading and pitch in degrees, distance in metres, then where the pin sits on the screen
   (-1 to 1), and the patch that is dimmed so that words stay readable. */
const isWide = () => width >= 860 || width > height * 1.3; // a phone on its side counts as wide
function shots() {
  const wide = isWide(), tall = height / width;
  if (wide) {
    const x = width > 1500 ? 0.34 : width < 1000 ? 0.48 : 0.38; // clear of the words beside it
    return {
      tonight: { turn: 128, tilt: 15.5, far: 2350, x, y: -0.42, dx: 0, dy: 0, shade: [-0.85, -0.55, 0.95, 1.0], dim: 0.88 },
      tuesday: { turn: 118, tilt: 34, far: 4300, x: 0.34, y: -0.1, dx: 100, dy: 350, shade: [-0.85, 0, 0.8, 1.3], dim: 0.85 },
      wednesday: { turn: 140, tilt: 27, far: 1500, x: 0.36, y: -0.3, dx: 0, dy: 0, shade: [-0.85, 0, 0.8, 1.3], dim: 0.85 },
      thursday: { turn: 158, tilt: 56, far: 1180, x: 0.36, y: -0.06, dx: 0, dy: 0, shade: [-0.85, 0, 0.75, 1.3], dim: 0.85 },
      friday: { turn: 172, tilt: 30, far: 6100, x: 0.3, y: -0.12, dx: 900, dy: 900, shade: [-0.9, 0, 0.7, 1.3], dim: 0.85 },
      end: { turn: 128, tilt: 13, far: 2700, x: 0.3, y: -0.46, dx: 0, dy: 0, shade: [-0.85, -0.5, 0.95, 0.9], dim: 0.8 },
    };
  }
  const k = Math.max(1, Math.min(1.35, tall / 1.9));
  return {
    tonight: { turn: 128, tilt: 17, far: 2500 * k, x: 0.12, y: -0.52, dx: 0, dy: 0, shade: [0, 0.9, 1.6, 0.95], dim: 0.9 },
    tuesday: { turn: 118, tilt: 40, far: 6400 * k, x: 0.02, y: 0.44, dx: 100, dy: 350, shade: [0, -0.95, 1.7, 0.85], dim: 0.92 },
    wednesday: { turn: 140, tilt: 30, far: 1900 * k, x: 0.02, y: 0.22, dx: 0, dy: 0, shade: [0, -0.95, 1.7, 0.85], dim: 0.92 },
    thursday: { turn: 158, tilt: 58, far: 1750 * k, x: 0, y: 0.36, dx: 0, dy: 0, shade: [0, -0.95, 1.7, 0.85], dim: 0.92 },
    friday: { turn: 172, tilt: 34, far: 9300 * k, x: -0.05, y: 0.36, dx: 700, dy: 900, shade: [0, -0.95, 1.7, 0.85], dim: 0.92 },
    end: { turn: 128, tilt: 14, far: 2900 * k, x: 0.1, y: -0.56, dx: 0, dy: 0, shade: [0, 0.8, 1.6, 0.95], dim: 0.85 },
  };
}

const mix = (a, b, k) => a + (b - a) * k;
function blend(a, b, k) {
  const out = {};
  for (const key of ["turn", "tilt", "x", "y", "dx", "dy", "dim"]) out[key] = mix(a[key], b[key], k);
  out.far = Math.exp(mix(Math.log(a.far), Math.log(b.far), k));
  out.shade = a.shade.map((n, i) => mix(n, b.shade[i], k));
  return out;
}

function aim(centre, sway) {
  const turn = (shot.turn + sway[0]) * RAD, tilt = (shot.tilt + sway[1]) * RAD;
  ahead = [Math.sin(turn) * Math.cos(tilt), Math.cos(turn) * Math.cos(tilt), -Math.sin(tilt)];
  right = [Math.cos(turn), -Math.sin(turn), 0];
  up = [Math.sin(turn) * Math.sin(tilt), Math.cos(turn) * Math.sin(tilt), Math.cos(tilt)];
  const target = [centre[0] + shot.dx, centre[1] + shot.dy, 0];
  eye = target.map((n, i) => n - ahead[i] * shot.far);
}

function onScreen(x, y, z = 0) {
  const v = [x - eye[0], y - eye[1], z - eye[2]];
  const along = v[0] * ahead[0] + v[1] * ahead[1] + v[2] * ahead[2];
  const h = v[0] * right[0] + v[1] * right[1], u = v[0] * up[0] + v[1] * up[1] + v[2] * up[2];
  return { x: width / 2 + shot.x * width / 2 + (h * focal) / along, y: height / 2 - shot.y * height / 2 - (u * focal) / along, z: along, in: along > 30 };
}

// The spot on the ground under a point on the screen, or null for the sky.
function onGround(px, py) {
  const h = (px - width / 2 - shot.x * width / 2) / focal, u = -(py - height / 2 + shot.y * height / 2) / focal;
  const d = ahead.map((n, i) => n + right[i] * h + up[i] * u);
  if (d[2] > -0.02) return null;
  const t = -eye[2] / d[2];
  return [eye[0] + d[0] * t, eye[1] + d[1] * t];
}

/* ── The plan ─────────────────────────────────────────────── */

const people = [];
let spot = null, place = "", centre = [0, 0];
let phase = "tonight", clock = 0, started = false;
const now = { lit: 0, ring: 0, here: 0, reach: CHECK_IN, squads: 0, trails: 0, pin: 0 };  // eased
const goal = { lit: 0, ring: 0, here: 0, reach: CHECK_IN, squads: 0, trails: 0, pin: 0 };
const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
const colours = {};

function placeName(x, y) {
  let best = null, distance = 150;
  for (const [name, a, b] of PLACES) { const d = Math.hypot(a - x, b - y); if (d < distance) { distance = d; best = name; } }
  if (best) return best;
  distance = 220;
  const cx = Math.round(x / 120), cy = Math.round(y / 120);
  for (let i = -3; i <= 3; i++) {
    for (let j = -3; j <= 3; j++) {
      for (const [a, b, street] of grid.get((cx + i) * 1000 + cy + j) || []) {
        const d = Math.hypot(a - x, b - y), name = streets[street].name;
        if (name && d < distance) { distance = d; best = name; }
      }
    }
  }
  return best || "This corner";
}

function say(person, words, seconds = 3.4) {
  person.words = words || "";
  person.wordsUntil = words ? clock + seconds : 0;
  write(person.tag.lastChild, person.words);
}

// Sets somebody walking. They leave from wherever they are.
function send(person, pieces, seconds, wait = 0, marks = true) {
  person.walk = pieces;
  person.glide = null;
  person.length = lengthOf(pieces);
  person.gone = 0;
  person.wait = wait;
  person.time = Math.max(0.01, seconds);
  person.elapsed = 0;
  person.marks = marks;
}

function locate(person) {
  if (person.glide) {
    person.x = mix(person.glide[0], person.home.x, person.gone);
    person.y = mix(person.glide[1], person.home.y, person.gone);
    return;
  }
  let left = person.gone;
  for (const [street, a, b] of person.walk) {
    const length = Math.abs(b - a);
    if (left <= length || person.walk[person.walk.length - 1][0] === street && person.walk[person.walk.length - 1][1] === a) {
      const t = a + Math.sign(b - a) * Math.min(left, length);
      [person.x, person.y] = pointOn(street, t);
      person.on = { x: person.x, y: person.y, street, t };
      return;
    }
    left -= length;
  }
}

// Lights the lamps that somebody has just walked past.
let trailDirty = null;
function markTrail(person, from, to) {
  let base = 0;
  for (const [index, a, b] of person.walk) {
    const length = Math.abs(b - a), low = Math.max(from - base, 0), high = Math.min(to - base, length);
    if (high > low) {
      const street = streets[index], A = a + Math.sign(b - a) * low, B = a + Math.sign(b - a) * high;
      const min = Math.min(A, B), max = Math.max(A, B);
      street.at.forEach((t, i) => {
        if (t < min || t > max) return;
        const lamp = street.first + i;
        trail[lamp * 2] = Math.max(0.001, clock);
        trail[lamp * 2 + 1] = person.index;
        trailDirty = trailDirty ? [Math.min(trailDirty[0], lamp), Math.max(trailDirty[1], lamp)] : [lamp, lamp];
      });
    }
    base += length;
    if (base > to) break;
  }
}
function clearTrails() { trail.fill(0); trailDirty = [0, lampCount - 1]; }

// Everyone stops a little apart, so that each light can be seen.
function toPin(person) {
  const pieces = walkTo(person.on, spot), stop = 26 + person.index * 17, length = lengthOf(pieces);
  let cut = Math.min(stop, length * 0.5);
  while (cut > 0 && pieces.length) {
    const last = pieces[pieces.length - 1], size = Math.abs(last[2] - last[1]);
    if (size > cut) { last[2] -= Math.sign(last[2] - last[1]) * cut; break; }
    cut -= size;
    if (pieces.length === 1) break;
    pieces.pop();
  }
  return pieces;
}
function goThere(person, seconds, wait) {
  const near = Math.hypot(person.x - spot.x, person.y - spot.y) < CHECK_IN * 0.6;
  if (near && !person.glide && person.gone >= person.length) return;
  person.here = false;
  send(person, toPin(person), seconds, wait);
}
// Going home is the story rewinding, so nobody takes the streets for it.
function goHome(person, seconds) {
  person.here = false;
  if (person.on === person.home) return;
  send(person, [], seconds, 0, false);
  person.glide = [person.x, person.y];
  person.length = 1;
  person.on = person.home;
}

function drop(target, quiet) {
  spot = target;
  measureFrom(spot);
  place = placeName(spot.x, spot.y);
  document.querySelectorAll("[data-place]").forEach((el) => { el.textContent = place; });
  write(pinLabel.firstChild, place);
  now.ring = 0;
  now.here = 0;
  now.pin = quiet ? 1 : 0;
  goal.pin = 1;
  goal.ring = 1;
  clearTrails();
}

function plan() { // everyone sets off for the pin, except Jo
  people.forEach((person, i) => {
    if (i === JO) { say(person, SAY.tonight.jo, 1e9); return; }
    if (calm.matches) { goThere(person, 0.01, 0); return; }
    goThere(person, 4.6 + person.delay * 2, 0.5 + person.delay);
    say(person, SAY.tonight[person.id]);
  });
}

function moveTo(target) {
  if (phase === "tuesday") return false; // there is no pin yet
  if (!target) { tell("Nobody can check in there. Try dry land."); return false; }
  drop(target);
  if (phase === "tonight" || phase === "thursday") plan();
  else if (phase === "end") people.forEach((p) => goThere(p, 3.5, p.delay));
  else people.forEach((p) => goHome(p, 0.01));
  tell("Now it’s at " + place + ".");
  wake();
  return true;
}
function tell(words) { if (hint) hint.textContent = words; }

function enter(next) {
  if (phase === next) return;
  const before = phase;
  phase = next;
  root.dataset.phase = next;
  const jump = calm.matches ? 0.01 : 1;
  const jo = people[JO];
  goal.squads = next === "friday" ? 1 : 0;
  goal.reach = next === "end" ? 7600 : CHECK_IN;
  goal.pin = next === "tuesday" ? 0 : 1;
  goal.ring = next === "tuesday" ? 0 : 1;
  goal.trails = next === "tuesday" || next === "wednesday" ? 0 : 1;
  if (next === "tuesday" || next === "wednesday") {
    people.forEach((person) => goHome(person, 1.5 * jump));
  } else if (next === "thursday" || next === "friday" || next === "tonight") {
    if (before === "tuesday" || before === "wednesday") clearTrails();
    people.forEach((person, i) => (i === JO ? goHome(person, 1.2 * jump) : goThere(person, (next === "thursday" ? 3.4 : 1.6) * jump, (person.delay * 1.2) * jump)));
  } else if (next === "end") {
    people.forEach((person, i) => goThere(person, (i === JO ? 3.2 : 0.8) * jump, (i === JO ? 0.7 : 0) * jump));
  }
  people.forEach((person, i) => say(person, SAY[next][person.id], next === "tuesday" || next === "wednesday" || (i === JO && next !== "end") ? 1e9 : 3.4));
  if (jo && next === "end") say(jo, "", 0);
}

/* ── Time ─────────────────────────────────────────────────── */

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function move(dt) {
  let busy = false;
  clock += dt;
  const settle = (key, rate) => {
    const gap = goal[key] - now[key];
    if (Math.abs(gap) < 0.002 * Math.max(1, Math.abs(goal[key]))) { now[key] = goal[key]; return; }
    now[key] += gap * (1 - Math.exp(-dt * rate));
    busy = true;
  };
  let here = 0;
  for (const person of people) {
    if (person.gone < person.length) {
      busy = true;
      if (person.wait > 0) person.wait -= dt;
      else {
        person.elapsed += dt;
        const before = person.gone;
        person.gone = person.length * ease(Math.min(1, person.elapsed / person.time));
        if (person.marks) markTrail(person, before, person.gone);
        locate(person);
      }
    }
    const inside = goal.pin === 1 && Math.hypot(person.x - spot.x, person.y - spot.y) < CHECK_IN;
    if (inside && !person.here && person.marks) {
      person.here = true;
      person.flash = 1;
      if (phase === "tonight" || phase === "thursday") {
        for (const other of people) if (other.words === "here!") say(other, "");
        say(person, "here!", 1.5);
      }
      if (phase === "end" && person.index === JO) say(person, SAY.end.jo, 4);
    }
    if (!inside) person.here = false;
    if (person.here) here++;
    const share = person.here ? 1 : 0;
    if (Math.abs(person.lit - share) > 0.005) { person.lit += (share - person.lit) * (1 - Math.exp(-dt * 6)); busy = true; } else person.lit = share;
    if (person.flash > 0) { person.flash = Math.max(0, person.flash - dt * 1.1); busy = true; }
    if (person.wordsUntil && clock < person.wordsUntil && person.wordsUntil < 1e8) busy = true;
  }
  goal.here = here / people.length;
  countLabel(here);
  settle("ring", 4);
  settle("here", 3);
  settle("pin", 7);
  settle("squads", 3);
  settle("trails", 3);
  // The last arrival lights the whole city, so the wave waits for them.
  const reach = phase === "end" && here < people.length ? CHECK_IN : goal.reach;
  if (Math.abs(now.reach - reach) > 1) { now.reach = reach > now.reach ? Math.min(reach, now.reach + dt * (300 + now.reach * 0.9)) : CHECK_IN; busy = true; }
  if (now.lit < goal.lit) { now.lit = Math.min(goal.lit, now.lit + dt * (1500 + now.lit)); busy = true; }
  if (clock < lastStep + 7) busy = true; // trails are still cooling
  if (people.some((p) => p.gone < p.length && p.marks)) lastStep = clock;
  return busy;
}
let lastStep = -10;

/* ── What the page shows on top ───────────────────────────── */

function tag(className, first, second) {
  const el = document.createElement("p");
  el.className = className;
  const b = document.createElement("b"), span = document.createElement("span");
  b.textContent = first;
  span.textContent = second || "";
  el.append(b, span);
  labels.append(el);
  return el;
}
let pinLabel, metres, counted = -1;
function countLabel(here) {
  const words = phase === "tuesday" ? "" : phase === "wednesday" ? "Thursday, 8 pm" : phase === "friday" ? "Your squad, up to 4th" : here === people.length ? "Everyone’s here" : here ? here + " of " + people.length + (here === 1 ? " is here" : " are here") : "Thursday, 8 pm";
  if (words !== counted) { counted = words; write(pinLabel.lastChild, words); }
}
function write(part, words) {
  part.textContent = words;
  part.parentNode.wide = 0; // measured again when it is next put on the map
}

/* No label covers the words on the page, or another label. Whoever is put first gets the room. */
let taken = [];
function put(el, at, shown) {
  if (!el.wide) { el.wide = el.offsetWidth; el.tall = el.offsetHeight; }
  const above = el === pinLabel, flip = !above && at.x + 20 + el.wide > width;
  const left = above ? at.x - el.wide / 2 : flip ? at.x - 15 - el.wide : at.x + 15;
  const top = above ? at.y - 6 - el.tall : at.y - el.tall / 2;
  const box = { left: left - 6, right: left + el.wide + 6, top, bottom: top + el.tall };
  const on = shown && at.in && box.left > 0 && box.right < width + 2 && top > 68 && box.bottom < height - 4
    && !taken.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top);
  if (on) taken.push(box);
  if (el.flip !== flip) { el.flip = flip; el.classList.toggle("flip", flip); }
  if (el.shown !== on) { el.shown = on; el.classList.toggle("on", on); }
  if (on || el.fading > performance.now()) el.style.transform = "translate(" + at.x.toFixed(1) + "px," + at.y.toFixed(1) + "px)";
  if (on) el.fading = performance.now() + 400;
}

function readColours() {
  const style = getComputedStyle(root);
  const read = (name) => {
    const hex = style.getPropertyValue("--" + name).trim();
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255 || 0);
  };
  colours.day = root.dataset.theme === "light";
  colours.base = read("lamp");
  colours.warm = read("warm");
  colours.who = ["you", "maya", "daniel", "priya", "jo"].map(read);
}

const glow = [];
function light(x, y, z, size, kind, colour, alpha) {
  // In daylight colours are mixed over the page. At night they add up.
  glow.push(x, y, z, size, kind, colour[0] * alpha, colour[1] * alpha, colour[2] * alpha, alpha);
}

function draw() {
  const sway = calm.matches ? [0, 0] : [pointer.sx * 2.4, pointer.sy * 1.1];
  aim(centre, sway);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.depthMask(true);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  const view = [focal / (width / 2), focal / (height / 2), shot.x, shot.y];
  const reach = shot.far > 3000 ? 5200 + (shot.far - 3000) * 1.1 : 5200;
  const lens = [focal, dpr, reach, colours.day ? 1.05 : 1.12];
  const camera = (p) => {
    gl.useProgram(p.made);
    gl.uniform3fv(p.at("eye"), eye);
    gl.uniform3fv(p.at("right"), right);
    gl.uniform3fv(p.at("up"), up);
    gl.uniform3fv(p.at("ahead"), ahead);
    gl.uniform4fv(p.at("view"), view);
    gl.uniform4fv(p.at("lens"), lens);
    gl.uniform4fv(p.at("shade"), shot.shade);
    gl.uniform1f(p.at("shadeBy"), shot.dim);
    gl.uniform1f(p.at("lit"), now.lit);
    gl.uniform2f(p.at("pin"), centre[0], centre[1]);
  };

  // Walls are drawn into the depth only. They hide what is behind them and show the page.
  camera(flatProgram);
  gl.colorMask(false, false, false, false);
  gl.uniform1f(flatProgram.at("nudge"), 0);
  feed(flatProgram.made, [["p", buffers.walls, 3, 12, 0]]);
  gl.drawArrays(gl.TRIANGLES, 0, walls.length / 3);
  gl.colorMask(true, true, true, true);
  gl.depthMask(false);
  gl.blendFunc(gl.ONE, colours.day ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
  const thin = colours.day ? 0.34 : 0.22;
  gl.uniform1f(flatProgram.at("nudge"), 1.5);
  gl.uniform4f(flatProgram.at("colour"), colours.base[0] * thin, colours.base[1] * thin, colours.base[2] * thin, thin);
  feed(flatProgram.made, [["p", buffers.edges, 3, 12, 0]]);
  gl.drawArrays(gl.LINES, 0, edges.length / 3);
  const close = Math.min(1, Math.max(0, (2900 - shot.far) / 1500)) * (colours.day ? 0.4 : 0.26);
  if (close > 0) {
    gl.uniform4f(flatProgram.at("colour"), colours.base[0] * close, colours.base[1] * close, colours.base[2] * close, close);
    feed(flatProgram.made, [["p", buffers.lines, 3, 12, 0]]);
    gl.drawArrays(gl.LINES, 0, lines.length / 3);
  }

  camera(dotProgram);
  const spots = new Float32Array(28);
  spots.set([spot.x, spot.y, now.reach, now.here * now.pin * mix(1, 0.62, Math.min(1, (now.reach - CHECK_IN) / 2500))]);
  SQUADS.forEach((squad, i) => spots.set([squad.at[0], squad.at[1], CHECK_IN * 1.15, now.squads * 0.8], (i + 1) * 4));
  gl.uniform4fv(dotProgram.at("spot"), spots);
  gl.uniform3fv(dotProgram.at("base"), colours.base);
  gl.uniform3fv(dotProgram.at("warm"), colours.warm);
  gl.uniform3fv(dotProgram.at("who"), colours.who.flat());
  gl.uniform1f(dotProgram.at("now"), clock);
  gl.uniform1f(dotProgram.at("trails"), now.trails);
  gl.uniform1f(dotProgram.at("most"), colours.day ? 1 : 3); // ink can't be darker than ink
  if (trailDirty) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.trail);
    gl.bufferSubData(gl.ARRAY_BUFFER, trailDirty[0] * 8, trail.subarray(trailDirty[0] * 2, trailDirty[1] * 2 + 2));
    trailDirty = null;
  }
  feed(dotProgram.made, [["p", buffers.dots, 3, 20, 0], ["look", buffers.dots, 2, 20, 12], ["trail", buffers.trail, 2, 8, 0]]);
  gl.drawArrays(gl.POINTS, 0, dotCount);

  // People, the pin and its circle are never hidden behind a tower.
  gl.disable(gl.DEPTH_TEST);
  glow.length = 0;
  const ink = colours.who[0], lit = Math.min(1, now.lit / 900);
  const near = Math.min(1.35, Math.max(1, 1900 / shot.far));
  if (now.pin > 0.01) {
    const radius = CHECK_IN * now.ring, steps = 180;
    for (let i = 0; i < steps * now.ring; i++) {
      const a = (i / steps) * Math.PI * 2, person = people[Math.floor((i / steps) * people.length)];
      const own = person.lit, colour = own > 0.02 ? colours.who[person.index].map((n, k) => mix(ink[k], n, own)) : ink;
      light(spot.x + Math.sin(a) * radius, spot.y + Math.cos(a) * radius, 0, mix(2.1, 3, own) * near, 1, colour, now.pin * mix(0.72, 1, own) * lit);
    }
    const fall = 1 - Math.pow(1 - now.pin, 3);
    for (let i = 0; i < 70; i++) light(spot.x, spot.y, (i / 70) * 215 * fall + (1 - fall) * 500, 1.5, 1, ink, now.pin * lit * mix(0.8, 0.12, i / 70));
    light(spot.x, spot.y, 0, 40, 0, ink, 0.5 * now.pin * lit);
    light(spot.x, spot.y, 0, 7, 1, ink, now.pin * lit);
  }
  if (now.squads > 0.01) for (const squad of SQUADS) { light(squad.at[0], squad.at[1], 0, 34, 0, ink, 0.5 * now.squads); light(squad.at[0], squad.at[1], 0, 6, 1, ink, now.squads); }
  for (const person of people) {
    // They light up as the lamps around them do.
    const reached = Math.min(1, Math.max(0, (now.lit - Math.hypot(person.x - centre[0], person.y - centre[1])) / 420));
    const colour = colours.who[person.index], show = reached * (phase === "friday" ? 0.8 : 1);
    if (person.index === JO && person.lit < 0.5 && phase !== "end") {
      light(person.x, person.y, 0, 13 * near, 2, ink, show);
    } else {
      light(person.x, person.y, 0, (colours.day ? 44 : 64) * near * (1 + person.flash * 1.6), 0, colour, (colours.day ? 0.4 : 0.55) * show);
      light(person.x, person.y, 0, 9.5 * near, 1, colour, show);
    }
  }
  camera(glowProgram);
  gl.uniform1f(glowProgram.at("dpr"), dpr);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.glow);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(glow), gl.DYNAMIC_DRAW);
  feed(glowProgram.made, [["p", buffers.glow, 3, 36, 0], ["kind", buffers.glow, 2, 36, 12], ["colour", buffers.glow, 4, 36, 20]]);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArrays(gl.POINTS, 0, glow.length / 9);

  taken = pageWords.map((el) => el.getBoundingClientRect()).filter((box) => box.bottom > 0 && box.top < height);
  put(pinLabel, onScreen(spot.x, spot.y, 230), now.pin > 0.6 && now.lit > 900);
  const narrow = !isWide();
  for (const person of [people[JO], ...people.filter((p) => p.index !== JO).sort((a, b) => b.wordsUntil - a.wordsUntil)]) {
    const talking = person.wordsUntil > clock;
    put(person.tag, onScreen(person.x, person.y), now.lit > 900 && talking && !(narrow && phase === "tonight" && person.index !== JO && person.here));
  }
  put(metres, onScreen(spot.x + right[0] * CHECK_IN, spot.y + right[1] * CHECK_IN), now.ring > 0.95 && (phase === "wednesday" || phase === "thursday"));
  SQUADS.forEach((squad) => put(squad.tag, onScreen(squad.at[0], squad.at[1], 60), now.squads > 0.6));
}

/* ── The loop ─────────────────────────────────────────────── */

let frame = 0, last = 0, covered = false, hidden = false;
const open = [...document.querySelectorAll("[data-shot]")]; // the see-through parts of the page
const pageWords = open.flatMap((el) => [...el.querySelectorAll("h1, h2, p, .btn, .message")]);

// Which part of the story is in the middle of the screen, and how far to the next one.
function reading() {
  const middle = innerHeight / 2, marks = open.map((el) => { const box = el.getBoundingClientRect(); return { name: el.dataset.shot, at: box.top + box.height / 2, top: box.top, bottom: box.bottom }; });
  covered = !marks.some((m) => m.bottom > 0 && m.top < innerHeight);
  let i = 0;
  while (i < marks.length - 1 && marks[i + 1].at < middle) i++;
  const a = marks[i], b = marks[i + 1], end = marks[marks.length - 1];
  // Jo waits until the last part is properly on the screen.
  if (end.top < innerHeight) return { from: "end", to: "end", k: 0, near: end.top < innerHeight * 0.5 ? "end" : "tonight" };
  if (!b || a.at > middle || b === end) return { from: a.name, to: a.name, k: 0, near: a.name };
  const k = (middle - a.at) / (b.at - a.at), t = Math.min(1, Math.max(0, (k - 0.24) / 0.5));
  return { from: a.name, to: b.name, k: t * t * (3 - 2 * t), near: k < 0.46 ? a.name : b.name };
}

/* A slow device draws fewer pixels rather than fewer frames. If that doesn't help, something
   else sets the pace (a phone saving power runs at 30), so the detail comes back for good. */
const pace = { frames: 0, time: 0, before: 0, settled: false };
function keepUp(dt) {
  if (pace.settled) return;
  pace.frames++;
  pace.time += dt;
  if (pace.frames < 40) return;
  const average = pace.time / pace.frames;
  pace.frames = pace.time = 0;
  if (pace.before) {
    if (average > pace.before * 0.85) { limit = 2; pace.settled = true; resize(); return; }
    pace.before = 0;
  }
  if (average > 0.026 && dpr > 1) { pace.before = average; limit = dpr > 1.5 ? 1.5 : 1; resize(); }
}

function tick(time) {
  frame = 0;
  if (!gl || gl.isContextLost()) return;
  const dt = Math.min(0.05, (time - last) / 1000 || 0.016);
  last = time;
  const part = reading();
  if (covered && started) { hidden = true; return; }
  if (started) enter(part.near);
  let busy = move(dt);

  const all = shots(), still = calm.matches;
  const want = still ? all[part.k > 0.5 ? part.to : part.from] : blend(all[part.from], all[part.to], part.k);
  if (!shot || still || hidden) { shot = blend(want, want, 0); hidden = false; }
  else {
    const k = 1 - Math.exp(-dt * 7), gap = Math.abs(want.turn - shot.turn) + Math.abs(want.tilt - shot.tilt) + Math.abs(Math.log(want.far / shot.far)) * 40 + Math.abs(want.y - shot.y) * 40;
    shot = blend(shot, want, k);
    if (gap > 0.02) busy = true;
  }
  const pull = still ? 1 : 1 - Math.exp(-dt * 2.6);
  const away = Math.hypot(spot.x - centre[0], spot.y - centre[1]);
  if (away > 0.5) { centre[0] += (spot.x - centre[0]) * pull; centre[1] += (spot.y - centre[1]) * pull; busy = true; }
  const drift = Math.abs(pointer.x - pointer.sx) + Math.abs(pointer.y - pointer.sy);
  if (drift > 0.002) { pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt * 5)); pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt * 5)); busy = true; }
  draw();

  if (busy) keepUp(dt);
  if (busy) wake();
}
function wake() {
  if (frame || !gl) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

let limit = 2;
function resize() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  dpr = Math.min(devicePixelRatio || 1, limit, width * height > 2.6e6 ? 1.5 : 2);
  const w = Math.round(width * dpr), h = Math.round(height * dpr);
  if (canvas.width === w && canvas.height === h) return;
  canvas.width = w;
  canvas.height = h;
  focal = height / 2 / Math.tan(((isWide() ? 38 : 40) / 2) * RAD);
  wake();
}

/* ── Start ────────────────────────────────────────────────── */

function connect() {
  gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: (devicePixelRatio || 1) < 2, depth: true, powerPreference: "low-power" });
  if (!gl) throw new Error("WebGL is not available");
  prepare();
}

function begin() {
  const first = nearest(PLACES[0][1], PLACES[0][2]);
  measureFrom(first);
  PEOPLE.forEach((data, index) => {
    const home = nearest(data.home[0], data.home[1], 600);
    people.push({ ...data, index, home, on: home, x: home.x, y: home.y, walk: [], glide: null, length: 0, gone: 0, wait: 0, time: 1, elapsed: 0, lit: 0, flash: 0, here: false, marks: false, words: "", wordsUntil: 0, tag: tag("who " + data.id, data.name) });
  });
  SQUADS.forEach((squad) => { squad.tag = tag("squad", String(squad.rank), squad.name); });
  pinLabel = tag("pin", "");
  metres = tag("squad", "", CHECK_IN + " m");
  document.fonts.ready.then(() => { for (const el of labels.children) el.wide = 0; });
  readColours();
  resize();
  const part = reading();
  drop(first, calm.matches);
  centre = [first.x, first.y];
  shot = blend(shots()[part.near], shots()[part.near], 0);
  root.dataset.phase = phase;
  goal.lit = 9000;
  if (calm.matches) now.lit = 9000;
  goal.trails = 1;
  now.pin = 0;
  goal.pin = 0;
  goal.ring = 0;
  root.classList.add("city-on");
  wake();
  // The lamps come on first, then the pin drops, then everyone sets off.
  setTimeout(() => {
    goal.pin = 1;
    goal.ring = 1;
    if (part.near === "tonight") plan();
    started = true;
    wake();
  }, calm.matches ? 0 : 1100);
}

function listen() {
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", resize);
  new MutationObserver(() => { readColours(); if (shot) draw(); }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
  calm.addEventListener("change", wake);
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); root.classList.remove("city-on"); });
  canvas.addEventListener("webglcontextrestored", () => { connect(); root.classList.add("city-on"); trailDirty = [0, lampCount - 1]; wake(); });
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    addEventListener("pointermove", (event) => {
      pointer.x = (event.clientX / innerWidth) * 2 - 1;
      pointer.y = (event.clientY / innerHeight) * 2 - 1;
      if (!covered) wake();
    }, { passive: true });
  }
  // A click on the city moves the plan. Links, buttons and selected words keep working.
  // Each part listens for itself, because iPhones don't report taps on plain areas to the document.
  const tap = (event) => {
    if (!started || event.target.closest("a, button, p, .plain") || String(getSelection())) return;
    const ground = onGround(event.clientX, event.clientY);
    if (ground) moveTo(nearest(ground[0], ground[1], 240));
  };
  for (const part of open) part.addEventListener("click", tap);
  const other = document.getElementById("elsewhere");
  let turn = 0;
  if (other) {
    other.addEventListener("click", () => {
      do turn = (turn + 1) % PLACES.length; while (PLACES[turn][0] === place);
      moveTo(nearest(PLACES[turn][1], PLACES[turn][2], 400));
    });
  }
}

try {
  const answer = await fetch(new URL("assets/city.bin", import.meta.url));
  if (!answer.ok) throw new Error("The map did not load");
  build(readCity(new Uint8Array(await answer.arrayBuffer())));
  connect();
  begin();
  listen();
  for (const el of document.querySelectorAll("[data-needs-city]")) el.hidden = false;
} catch (error) {
  // The page reads the same without it. A still picture takes its place.
  root.classList.add("no-city");
  console.info("Showing a still picture of the city instead:", error.message);
}
