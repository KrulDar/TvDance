import { test } from "node:test";
import assert from "node:assert/strict";
import {
  demoLandmarks,
  checkLandmarks,
  calibrationFor,
  mapPose,
  validPose,
  PoseHistory,
  companionPose,
  smoothingAlpha,
} from "../src/pose.js";
import { validMessage } from "../src/protocol.js";
function standing() {
  const d = demoLandmarks(-Math.PI / 0.8);
  return { ...d, calibration: calibrationFor(d.image, d.world) };
}
test("standing full-body calibration yields bounded, floor-grounded pose", () => {
  const { image, world, calibration } = standing();
  assert.ok(calibration);
  const p = mapPose(image, world, calibration);
  assert.ok(validPose(p));
  assert.ok(Math.abs(Math.min(p.la[1], p.ra[1]) - 0.065) < 1e-9);
  assert.ok(p.ls[0] > p.rs[0]);
  assert.ok(p.head[1] > p.neck[1]);
});
test("anatomical left wrist drives left side; mirror swaps sides", () => {
  const { image, world, calibration } = standing();
  world[13] = { x: 0.25, y: -0.7, z: 0, visibility: 1 };
  world[15] = { x: 0.25, y: -1, z: 0, visibility: 1 };
  world[14] = { x: -0.2, y: -0.2, z: 0, visibility: 1 };
  world[16] = { x: -0.2, y: 0.05, z: 0, visibility: 1 };
  const normal = mapPose(image, world, calibration),
    mirror = mapPose(image, world, calibration, true);
  assert.ok(normal.lw[1] > normal.rw[1]);
  assert.ok(mirror.rw[1] > mirror.lw[1]);
  assert.ok(Math.abs(normal.lw[1] - mirror.rw[1]) < 1e-9);
});
test("crouch lowers hips while preserving leg lengths and the floor", () => {
  const { image, world, calibration } = standing();
  const upright = mapPose(image, world, calibration);
  for (const [k, a, sign] of [
    [25, 27, 1],
    [26, 28, -1],
  ]) {
    world[k] = { x: sign * 0.15, y: 0.2, z: -0.35, visibility: 1 };
    world[a] = { x: sign * 0.16, y: 0.4, z: 0, visibility: 1 };
  }
  const crouch = mapPose(image, world, calibration);
  assert.ok(crouch.hip[1] < upright.hip[1] - 0.3);
  assert.ok(
    Math.abs(Math.hypot(...crouch.lk.map((n, i) => n - crouch.lh[i])) - 0.43) <
      1e-9,
  );
  assert.ok(Math.abs(Math.min(crouch.la[1], crouch.ra[1]) - 0.065) < 1e-9);
  assert.equal(calibrationFor(image, world), null);
});
test("missing, off-screen, nonfinite and low-confidence joints reject pose", () => {
  for (const change of [
    (p) => (p.visibility = 0.1),
    (p) => (p.x = 2),
    (p) => (p.z = NaN),
  ]) {
    const { image, world, calibration } = standing();
    change(image[15]);
    assert.equal(checkLandmarks(image, world).ok, false);
    assert.equal(mapPose(image, world, calibration), null);
  }
  assert.equal(checkLandmarks([], []).ok, false);
});
test("side travel and jump come from calibrated image coordinates", () => {
  const { image, world, calibration } = standing();
  const a = mapPose(image, world, calibration);
  image[23].x += 0.1;
  image[24].x += 0.1;
  image[27].y -= 0.1;
  image[28].y -= 0.1;
  const b = mapPose(image, world, calibration);
  assert.ok(b.hip[0] > a.hip[0]);
  assert.ok(b.la[1] > a.la[1]);
});
test("companions follow delayed input, with bounded differences", () => {
  const { image, world, calibration } = standing(),
    p = mapPose(image, world, calibration);
  const q = structuredClone(p);
  q.lw[1] += 0.4;
  const h = new PoseHistory();
  h.push(0, p);
  h.push(100, q);
  assert.ok(Math.abs(h.sample(50).lw[1] - p.lw[1] - 0.2) < 1e-9);
  const c = companionPose(q, 700, 2);
  assert.ok(Math.abs(c.lw[1] - q.lw[1]) <= 0.085);
  assert.deepEqual(c.lk, q.lk);
  h.clear();
  assert.equal(h.sample(200), null);
});
test("smoothing is bounded, responsive, and invariant to frame subdivision", () => {
  assert.equal(smoothingAlpha(0, 33), 1);
  const a = smoothingAlpha(0.6, 33),
    b = smoothingAlpha(0.6, 16.5);
  assert.ok(a > 0 && a < 1);
  assert.ok(Math.abs(a - (1 - (1 - b) ** 2)) < 1e-9);
});
test("transport rejects malformed and invalid poses", () => {
  assert.equal(
    validMessage({ v: 1, type: "pose", pose: {}, mode: "live", sentAt: 0 }),
    false,
  );
  assert.equal(
    validMessage({ v: 1, type: "settings", companions: "yes" }),
    false,
  );
  assert.equal(validMessage({ v: 2, type: "ping" }), false);
  const { image, world, calibration } = standing();
  assert.equal(
    validMessage({
      v: 1,
      type: "pose",
      pose: mapPose(image, world, calibration),
      mode: "live",
      sentAt: 0,
    }),
    true,
  );
});
