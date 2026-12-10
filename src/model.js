import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
const aliases = {
  hip: ["hips", "pelvis"],
  neck: ["neck"],
  head: ["head"],
  ls: ["leftarm", "leftupperarm", "upperarml"],
  le: ["leftforearm", "leftlowerarm", "lowerarml"],
  lw: ["lefthand", "handl"],
  rs: ["rightarm", "rightupperarm", "upperarmr"],
  re: ["rightforearm", "rightlowerarm", "lowerarmr"],
  rw: ["righthand", "handr"],
  lh: ["leftupleg", "leftupperleg", "thighl"],
  lk: ["leftleg", "leftlowerleg", "calfl"],
  la: ["leftfoot", "footl"],
  rh: ["rightupleg", "rightupperleg", "thighr"],
  rk: ["rightleg", "rightlowerleg", "calfr"],
  ra: ["rightfoot", "footr"],
};
const clean = (name) =>
  name
    .toLowerCase()
    .replace(/^mixamorig\d*:?/, "")
    .replace(/[^a-z]/g, "");
export function identifyBones(bones) {
  const result = {};
  for (const [key, names] of Object.entries(aliases))
    result[key] = bones.find((b) => names.includes(clean(b.name)));
  const missing = Object.keys(aliases).filter((k) => !result[k]);
  if (missing.length)
    throw new Error(
      "Unsupported skeleton. Missing: " +
        missing.join(", ") +
        ". Use a rigged humanoid GLB with Mixamo-style bone names.",
    );
  return result;
}
const world = (node) => node.getWorldPosition(new THREE.Vector3());
// The uploaded KH3 export has damaged Japanese names. Match its inspected node
// topology, not guessed text, and only activate this adapter for that asset.
export function kh3ElsaBones(gltf) {
  const json = gltf.parser.json;
  if (
    json.asset?.extras?.source !==
      "https://sketchfab.com/3d-models/kh3-elsa-frozen-with-bonerig-aedb470ebc844090ad432c3025a110f3" ||
    json.nodes?.[342]?.name !== "arm left wrist adj_290" ||
    json.nodes?.[303]?.name !== "head jaw_267"
  )
    return null;
  const ids = {
    hip: 39,
    neck: 219,
    head: 220,
    ls: 312,
    le: 317,
    lw: 322,
    rs: 353,
    re: 355,
    rw: 357,
    lh: 43,
    lk: 44,
    la: 45,
    rh: 50,
    rk: 51,
    ra: 52,
  };
  const byIndex = new Map();
  for (const [object, data] of gltf.parser.associations) {
    if (object.isBone && Number.isInteger(data.nodes))
      byIndex.set(data.nodes, object);
  }
  const bones = Object.fromEntries(
    Object.entries(ids).map(([name, id]) => [name, byIndex.get(id)]),
  );
  if (Object.values(bones).some((b) => !b))
    throw new Error("The KH3 skeleton differs from the supported upload.");
  return bones;
}
const basis = (across, up) => {
  const x = across.clone().normalize(),
    y = up.clone().normalize(),
    z = x.clone().cross(y).normalize();
  x.crossVectors(y, z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(x, y, z),
  );
};
export function disposeModel(root) {
  const textures = new Set();
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const materials = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of materials) {
      if (!m) continue;
      for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
      m.dispose();
    }
    if (o.skeleton) o.skeleton.dispose();
  });
  for (const texture of textures) {
    texture.source?.data?.close?.();
    texture.dispose();
  }
}
export async function loadCharacter(buffer) {
  if (
    !(buffer instanceof ArrayBuffer) ||
    buffer.byteLength < 20 ||
    buffer.byteLength > 60 * 1024 * 1024 ||
    new DataView(buffer).getUint32(0, true) !== 0x46546c67
  )
    throw new Error("Choose a binary .glb model smaller than 60 MB.");
  const manager = new THREE.LoadingManager();
  // A self-contained GLB must not fetch external files or embedded remote URLs.
  manager.setURLModifier((url) => {
    if (url.startsWith("blob:") || url.startsWith("data:")) return url;
    throw new Error(
      "The model references external files. Export a self-contained GLB with embedded textures.",
    );
  });
  const gltf = await new GLTFLoader(manager).parseAsync(buffer, "");
  try {
    const special = kh3ElsaBones(gltf);
    return new RiggedCharacter(gltf.scene, special);
  } catch (error) {
    disposeModel(gltf.scene);
    throw error;
  }
}
export class RiggedCharacter {
  constructor(model, mappedBones = null) {
    this.root = new THREE.Group();
    this.root.add(model);
    this.model = model;
    const bones = [];
    let skinned = false;
    model.traverse((o) => {
      if (o.isBone) bones.push(o);
      if (o.isSkinnedMesh) skinned = true;
      if (o.isMesh) {
        o.castShadow = true;
        o.frustumCulled = false;
      }
    });
    if (!skinned)
      throw new Error(
        "This GLB has no skinned mesh. A static model or screenshot cannot follow body movement.",
      );
    this.bones = mappedBones || identifyBones(bones);
    this.kind = mappedBones ? "kh3-elsa" : "humanoid";
    this.rest = new Map(bones.map((b) => [b, b.quaternion.clone()]));
    this.root.updateMatrixWorld(true);
    const b = this.bones;
    if (mappedBones) {
      // Normalize the Z-up game export as a whole, including non-body bones.
      const correction = basis(
        world(b.ls).sub(world(b.rs)),
        world(b.neck).sub(world(b.hip)),
      ).invert();
      model.quaternion.premultiply(correction);
      this.root.updateMatrixWorld(true);
      model.traverse((o) => {
        if (!o.isMesh) return;
        const materials = Array.isArray(o.material) ? o.material : [o.material];
        for (const mat of materials) {
          if (mat.map) mat.map.anisotropy = 8;
          if (mat.name.startsWith("Cape")) {
            mat.depthWrite = false;
            mat.roughness = 0.5;
            mat.metalness = 0;
            mat.clearcoat = 0;
          }
          if (
            ["Head", "Skin", "Hair", "Mouth", "Eyes", "Eyelashes"].includes(
              mat.name,
            )
          )
            mat.roughness = mat.name === "Eyes" ? 0.2 : 0.6;
        }
      });
    }
    const legLength =
      (world(b.lh).distanceTo(world(b.lk)) +
        world(b.lk).distanceTo(world(b.la)) +
        world(b.rh).distanceTo(world(b.rk)) +
        world(b.rk).distanceTo(world(b.ra))) /
      2;
    if (legLength < 0.0001 || !Number.isFinite(legLength))
      throw new Error("The skeleton has invalid leg lengths.");
    model.scale.multiplyScalar(0.86 / legLength);
    this.root.updateMatrixWorld(true);
    this.bindFrame = basis(
      world(b.ls).sub(world(b.rs)),
      world(b.neck).sub(world(b.hip)),
    ).invert();
    this.bindHip = b.hip.getWorldQuaternion(new THREE.Quaternion());
  }
  update(p) {
    const b = this.bones;
    for (const [bone, q] of this.rest) bone.quaternion.copy(q);
    this.root.updateMatrixWorld(true);
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion());
    const frame = basis(
      new THREE.Vector3(...p.ls).sub(new THREE.Vector3(...p.rs)),
      new THREE.Vector3(...p.neck).sub(new THREE.Vector3(...p.hip)),
    );
    const hipWorld = rootQ
      .clone()
      .multiply(frame)
      .multiply(this.bindFrame)
      .multiply(this.bindHip);
    b.hip.quaternion.copy(
      b.hip.parent
        .getWorldQuaternion(new THREE.Quaternion())
        .invert()
        .multiply(hipWorld),
    );
    const target = this.root.localToWorld(new THREE.Vector3(...p.hip));
    b.hip.position.copy(b.hip.parent.worldToLocal(target));
    this.root.updateMatrixWorld(true);
    // Parent-before-child directions preserve the model's own limb lengths and skin weights.
    for (const [a, c] of [
      ["neck", "head"],
      ["ls", "le"],
      ["le", "lw"],
      ["rs", "re"],
      ["re", "rw"],
      ["lh", "lk"],
      ["lk", "la"],
      ["rh", "rk"],
      ["rk", "ra"],
    ]) {
      const current = world(b[c]).sub(world(b[a])).normalize();
      const desired = new THREE.Vector3(...p[c])
        .sub(new THREE.Vector3(...p[a]))
        .normalize()
        .applyQuaternion(rootQ);
      if (current.lengthSq() < 0.5 || desired.lengthSq() < 0.5) continue;
      const delta = new THREE.Quaternion().setFromUnitVectors(current, desired);
      const q = delta.multiply(b[a].getWorldQuaternion(new THREE.Quaternion()));
      b[a].quaternion.copy(
        b[a].parent
          .getWorldQuaternion(new THREE.Quaternion())
          .invert()
          .multiply(q),
      );
      this.root.updateMatrixWorld(true);
    }
  }
}
