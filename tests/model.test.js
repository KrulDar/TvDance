import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { RiggedCharacter, identifyBones, loadCharacter } from "../src/model.js";
import { demoLandmarks, mapPose, calibrationFor } from "../src/pose.js";
function fixture() {
  const group = new THREE.Group(),
    bones = {};
  function bone(name, parent, pos) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(...pos);
    (parent ? bones[parent] : group).add(b);
    bones[name] = b;
  }
  bone("Hips", null, [0, 1, 0]);
  bone("Spine", "Hips", [0, 0.25, 0]);
  bone("Neck", "Spine", [0, 0.28, 0]);
  bone("Head", "Neck", [0, 0.2, 0]);
  for (const [side, sign] of [
    ["Left", 1],
    ["Right", -1],
  ]) {
    bone(side + "Arm", "Spine", [sign * 0.2, 0.24, 0]);
    bone(side + "ForeArm", side + "Arm", [sign * 0.3, 0, 0]);
    bone(side + "Hand", side + "ForeArm", [sign * 0.27, 0, 0]);
    bone(side + "UpLeg", "Hips", [sign * 0.13, 0, 0]);
    bone(side + "Leg", side + "UpLeg", [0, -0.43, 0]);
    bone(side + "Foot", side + "Leg", [0, -0.43, 0]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-0.1, 0, 0, 0.1, 0, 0, 0, 0.2, 0], 3),
  );
  geo.setAttribute(
    "skinIndex",
    new THREE.Uint16BufferAttribute(Array(12).fill(0), 4),
  );
  geo.setAttribute(
    "skinWeight",
    new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4),
  );
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
  group.add(mesh);
  group.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(Object.values(bones)));
  return group;
}
test("model adapter places pelvis and aims limbs under translated/scaled parent", () => {
  const character = new RiggedCharacter(fixture());
  character.root.position.set(2, 0, -1);
  character.root.scale.setScalar(0.7);
  const base = demoLandmarks(-Math.PI / 0.8),
    moving = demoLandmarks(1.3),
    pose = mapPose(
      moving.image,
      moving.world,
      calibrationFor(base.image, base.world),
    );
  character.update(pose);
  const pelvis = character.root.worldToLocal(
    character.bones.hip.getWorldPosition(new THREE.Vector3()),
  );
  assert.ok(pelvis.distanceTo(new THREE.Vector3(...pose.hip)) < 1e-6);
  for (const [a, b] of [
    ["ls", "le"],
    ["le", "lw"],
    ["lh", "lk"],
    ["lk", "la"],
  ]) {
    const actual = character.bones[b]
      .getWorldPosition(new THREE.Vector3())
      .sub(character.bones[a].getWorldPosition(new THREE.Vector3()))
      .normalize();
    const desired = new THREE.Vector3(...pose[b])
      .sub(new THREE.Vector3(...pose[a]))
      .normalize();
    assert.ok(actual.dot(desired) > 0.9999);
  }
  character.update(pose);
  assert.ok(character.bones.hip.quaternion.toArray().every(Number.isFinite));
});
test("unsupported static or incomplete character fails with actionable error", async () => {
  assert.throws(
    () => new RiggedCharacter(new THREE.Group()),
    /no skinned mesh/,
  );
  assert.throws(() => identifyBones([]), /Missing/);
  await assert.rejects(() => loadCharacter(new ArrayBuffer(30)), /binary .glb/);
});
