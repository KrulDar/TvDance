// Pure pose processing: no camera, renderer, network, or browser dependencies.
export const BODY = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
export const LINKS = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];
export const JOINTS = [
  "hip",
  "neck",
  "head",
  "ls",
  "le",
  "lw",
  "rs",
  "re",
  "rw",
  "lh",
  "lk",
  "la",
  "rh",
  "rk",
  "ra",
];
const pairs = [
  [1, 4],
  [2, 5],
  [3, 6],
  [7, 8],
  [9, 10],
  [11, 12],
  [13, 14],
  [15, 16],
  [17, 18],
  [19, 20],
  [21, 22],
  [23, 24],
  [25, 26],
  [27, 28],
  [29, 30],
  [31, 32],
];
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const add = (a, b) => a.map((n, i) => n + b[i]);
const sub = (a, b) => a.map((n, i) => n - b[i]);
const mul = (a, s) => a.map((n) => n * s);
const mid = (a, b) => mul(add(a, b), 0.5);
const length = (a) => Math.hypot(...a);
const unit = (a, fallback = [0, 1, 0]) =>
  length(a) > 0.0001 ? mul(a, 1 / length(a)) : fallback;
const validPoint = (p) =>
  p && ["x", "y", "z"].every((k) => Number.isFinite(p[k]));

export function checkLandmarks(image, world) {
  if (
    !Array.isArray(image) ||
    !Array.isArray(world) ||
    image.length !== 33 ||
    world.length !== 33
  )
    return { ok: false, message: "Waiting for one dancer…" };
  if (!BODY.every((i) => validPoint(image[i]) && validPoint(world[i])))
    return {
      ok: false,
      message: "Tracking data unavailable. Face the camera and try again.",
    };
  if (
    !BODY.every(
      (i) =>
        image[i].visibility >= 0.45 &&
        image[i].x > 0.01 &&
        image[i].x < 0.99 &&
        image[i].y > 0.01 &&
        image[i].y < 0.99,
    )
  )
    return {
      ok: false,
      message: "Step back: keep both hands, knees and feet in view.",
    };
  return { ok: true, message: "Full body in view." };
}

export function calibrationFor(image, world, aspect = 4 / 3) {
  if (!checkLandmarks(image, world).ok) return null;
  const floor = Math.max(image[27].y, image[28].y);
  const height = floor - Math.min(image[0]?.y ?? image[11].y, image[11].y);
  if (height < 0.2) return null;
  // Reject a deep crouch; calibration establishes the standing floor/scale.
  for (const [h, k, a] of [
    [23, 25, 27],
    [24, 26, 28],
  ]) {
    const u = unit([
      world[h].x - world[k].x,
      world[h].y - world[k].y,
      world[h].z - world[k].z,
    ]);
    const v = unit([
      world[a].x - world[k].x,
      world[a].y - world[k].y,
      world[a].z - world[k].z,
    ]);
    if (u.reduce((s, n, i) => s + n * v[i], 0) > -0.65) return null;
  }
  return { center: (image[23].x + image[24].x) / 2, floor, height, aspect };
}

export function mapPose(image, world, calibration, mirror = false) {
  if (!calibration || !checkLandmarks(image, world).ok) return null;
  const source = world.map((p) =>
    validPoint(p) ? [p.x, -p.y, -p.z] : [0, 0, 0],
  );
  if (mirror) {
    for (const p of source) p[0] *= -1;
    for (const [a, b] of pairs) [source[a], source[b]] = [source[b], source[a]];
  }
  const c = mid(source[23], source[24]);
  const chest = mid(source[11], source[12]);
  const up = unit(sub(chest, c));
  const across = unit(sub(source[11], source[12]), [1, 0, 0]);
  const hipAcross = unit(sub(source[23], source[24]), [1, 0, 0]);
  const p = { hip: [0, 0, 0], neck: mul(up, 0.56) };
  p.head = add(
    p.neck,
    mul(validPoint(world[0]) ? unit(sub(source[0], chest), up) : up, 0.23),
  );
  p.ls = add(mul(up, 0.49), mul(across, 0.19));
  p.rs = add(mul(up, 0.49), mul(across, -0.19));
  p.lh = mul(hipAcross, 0.13);
  p.rh = mul(hipAcross, -0.13);
  for (const [prefix, sh, el, wr, hi, kn, an] of [
    ["l", 11, 13, 15, 23, 25, 27],
    ["r", 12, 14, 16, 24, 26, 28],
  ]) {
    p[prefix + "e"] = add(
      p[prefix + "s"],
      mul(unit(sub(source[el], source[sh])), 0.29),
    );
    p[prefix + "w"] = add(
      p[prefix + "e"],
      mul(unit(sub(source[wr], source[el])), 0.27),
    );
    p[prefix + "k"] = add(
      p[prefix + "h"],
      mul(unit(sub(source[kn], source[hi])), 0.43),
    );
    p[prefix + "a"] = add(
      p[prefix + "k"],
      mul(unit(sub(source[an], source[kn])), 0.43),
    );
  }
  const jump = clamp(
    ((calibration.floor - Math.max(image[27].y, image[28].y)) /
      calibration.height) *
      1.7,
    0,
    0.65,
  );
  const x = clamp(
    ((((image[23].x + image[24].x) / 2 - calibration.center) *
      calibration.aspect) /
      calibration.height) *
      1.7 *
      (mirror ? -1 : 1),
    -1.25,
    1.25,
  );
  const floor = -Math.min(p.la[1], p.ra[1]) + 0.065 + jump;
  for (const key of JOINTS) p[key] = add(p[key], [x, floor, 0]);
  return p;
}

export function validPose(p) {
  return (
    p &&
    JOINTS.every(
      (k) =>
        Array.isArray(p[k]) &&
        p[k].length === 3 &&
        p[k].every((n) => Number.isFinite(n) && Math.abs(n) < 10),
    )
  );
}
export function blendPose(a, b, alpha) {
  if (!a) return structuredClone(b);
  return Object.fromEntries(
    JOINTS.map((k) => [k, a[k].map((n, i) => n + (b[k][i] - n) * alpha)]),
  );
}
export function smoothingAlpha(amount, dt) {
  return amount === 0
    ? 1
    : 1 - Math.exp(-clamp(dt, 0, 200) / (15 + amount * 110));
}

export class PoseHistory {
  frames = [];
  push(t, pose) {
    this.frames.push({ t, pose });
    while (this.frames.length > 2 && this.frames[1].t < t - 1800)
      this.frames.shift();
  }
  clear() {
    this.frames = [];
  }
  sample(t) {
    if (!this.frames.length) return null;
    if (t <= this.frames[0].t) return this.frames[0].pose;
    for (let i = 1; i < this.frames.length; i++) {
      const b = this.frames[i],
        a = this.frames[i - 1];
      if (b.t >= t)
        return blendPose(a.pose, b.pose, (t - a.t) / (b.t - a.t || 1));
    }
    return this.frames.at(-1).pose;
  }
}
export function companionPose(p, t, character) {
  if (!p) return null;
  const copy = structuredClone(p),
    wave = Math.sin(t * 0.002 + character * 2.1);
  // Small hand/forearm mistakes; the underlying dance is still the captured pose.
  for (const side of ["l", "r"]) {
    copy[side + "w"][1] += wave * (character === 1 ? 0.045 : 0.085);
    copy[side + "w"][2] += 0.035 * Math.cos(t * 0.003 + character);
  }
  return copy;
}

export function demoLandmarks(t = 0) {
  const world = Array.from({ length: 33 }, () => ({
    x: 0,
    y: -0.8,
    z: 0,
    visibility: 1,
  }));
  const set = (i, x, y, z = 0) => (world[i] = { x, y, z, visibility: 1 });
  const lift = (Math.sin(t * 1.4) + 1) / 2;
  set(0, 0, -0.78);
  set(11, 0.19, -0.49);
  set(12, -0.19, -0.49);
  set(13, 0.37, -0.28 - lift * 0.45);
  set(15, 0.48, -0.08 - lift * 0.88, 0.1 * Math.sin(t));
  set(14, -0.39, -0.45 + lift * 0.18);
  set(16, -0.55, -0.7 + lift * 0.45);
  set(23, 0.13, 0);
  set(24, -0.13, 0);
  const bend = Math.max(0, Math.sin(t * 0.8)) * 0.3;
  set(25, 0.15, 0.39 - bend * 0.5, -bend);
  set(26, -0.15, 0.39 - bend * 0.5, -bend);
  set(27, 0.16, 0.82 - bend);
  set(28, -0.16, 0.82 - bend);
  const image = world.map((p) => ({
    ...p,
    x: 0.5 + p.x * 0.32 + Math.sin(t * 0.6) * 0.08,
    y: 0.48 + p.y * 0.48,
  }));
  return { image, world };
}
