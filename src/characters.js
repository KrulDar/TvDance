import * as THREE from "three";
const Y = new THREE.Vector3(0, 1, 0);
const vector = (p) => new THREE.Vector3(...p);
const material = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
function sphere(radius, mat, scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 16), mat);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  return mesh;
}
function cylinder(radius, mat) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.85, radius, 1, 12),
    mat,
  );
  mesh.castShadow = true;
  return mesh;
}
function segment(mesh, a, b) {
  const from = vector(a),
    to = vector(b),
    d = to.clone().sub(from);
  mesh.position.copy(from.add(to).multiplyScalar(0.5));
  mesh.scale.y = d.length();
  mesh.quaternion.setFromUnitVectors(Y, d.normalize());
}

export class PlaceholderCharacter {
  constructor(kind) {
    this.kind = kind;
    this.root = new THREE.Group();
    this.parts = {};
    const snow = kind === "olaf";
    this.skin = material(snow ? "#f5fcff" : "#f4c5ad");
    this.cloth = material(kind === "anna" ? "#5e66a4" : "#65cce7", {
      metalness: 0.2,
      roughness: 0.35,
    });
    this.hair = material(kind === "anna" ? "#965536" : "#eee2af");
    this.dark = material("#223951");
    this.joints = {};
    for (const name of [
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
    ]) {
      const hand = name.endsWith("w");
      const mesh = sphere(
        hand ? 0.062 : 0.045,
        snow ? this.skin : hand ? this.skin : this.cloth,
      );
      this.root.add(mesh);
      this.joints[name] = mesh;
    }
    const limbMat = snow ? material("#755543") : this.cloth;
    for (const [name, a, b, r] of [
      ["lu", "ls", "le", 0.046],
      ["lf", "le", "lw", 0.038],
      ["ru", "rs", "re", 0.046],
      ["rf", "re", "rw", 0.038],
      ["lt", "lh", "lk", 0.065],
      ["ll", "lk", "la", 0.049],
      ["rt", "rh", "rk", 0.065],
      ["rl", "rk", "ra", 0.049],
    ]) {
      const mesh = cylinder(snow && name[1] !== "t" ? 0.022 : r, limbMat);
      this.parts[name] = { mesh, a, b };
      this.root.add(mesh);
    }
    this.torso = sphere(1, snow ? this.skin : this.cloth, [0.21, 0.31, 0.125]);
    this.root.add(this.torso);
    this.head = new THREE.Group();
    this.root.add(this.head);
    this.head.add(
      sphere(
        snow ? 0.17 : 0.145,
        this.skin,
        snow ? [1, 1.16, 0.95] : [0.85, 1.16, 0.88],
      ),
    );
    for (const side of [-1, 1]) {
      const white = sphere(0.027, material("#fff"));
      white.position.set(side * 0.05, 0.025, 0.123);
      this.head.add(white);
      const eye = sphere(0.012, material("#25485b"));
      eye.position.set(side * 0.05, 0.025, 0.147);
      this.head.add(eye);
      const shine = sphere(0.004, material("#fff", { emissive: "#fff" }));
      shine.position.set(side * 0.047, 0.03, 0.157);
      this.head.add(shine);
      if (!snow) {
        const cheek = sphere(0.023, material("#e9a59d"), [1, 0.6, 0.3]);
        cheek.position.set(side * 0.076, -0.04, 0.1);
        this.head.add(cheek);
      }
    }
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.035, 0.005, 6, 18, Math.PI),
      this.dark,
    );
    smile.rotation.z = Math.PI;
    smile.position.set(0, -0.055, 0.132);
    this.head.add(smile);
    if (snow) {
      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.035, 0.18, 12),
        material("#e99d42"),
      );
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, -0.005, 0.2);
      this.head.add(nose);
      for (let i = 0; i < 3; i++) {
        const twig = cylinder(0.009, this.dark);
        segment(twig, [(i - 1) * 0.04, 0.15, 0], [(i - 1) * 0.07, 0.28, 0]);
        this.head.add(twig);
      }
      this.belly = sphere(0.25, this.skin, [1, 0.93, 0.85]);
      this.root.add(this.belly);
      this.buttons = [];
      for (let i = 0; i < 3; i++) {
        const button = sphere(0.023, this.dark);
        this.root.add(button);
        this.buttons.push(button);
      }
    } else {
      const cap = sphere(0.151, this.hair, [0.9, 0.7, 0.92]);
      cap.position.set(0, 0.11, -0.02);
      this.head.add(cap);
      // Braids make the temporary silhouettes distinguishable; not movie assets.
      const sides = kind === "anna" ? [-1, 1] : [1];
      for (const side of sides)
        for (let i = 0; i < 7; i++) {
          const braid = sphere(0.04 - i * 0.002, this.hair, [1, 1.25, 1]);
          braid.position.set(
            side * (0.12 + 0.018 * Math.sin(i)),
            0.02 - i * 0.055,
            0.025 + i * 0.012,
          );
          this.head.add(braid);
        }
      const jewel = sphere(
        0.022,
        material("#cef8ff", { emissive: "#3a91a8", emissiveIntensity: 0.3 }),
      );
      jewel.position.set(0, 0.17, 0.06);
      this.head.add(jewel);
      this.skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.37, 0.72, 32, 1, true),
        material(kind === "anna" ? "#713a70" : "#8bd8ee", {
          metalness: 0.2,
          side: THREE.DoubleSide,
        }),
      );
      this.skirt.castShadow = true;
      this.root.add(this.skirt);
      const capeGeometry = new THREE.PlaneGeometry(1, 1, 5, 5);
      this.cape = new THREE.Mesh(
        capeGeometry,
        material(kind === "anna" ? "#ab527a" : "#b1ecfb", {
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      this.root.add(this.cape);
    }
    for (const side of ["l", "r"]) {
      const foot = sphere(
        0.08,
        snow ? this.skin : this.cloth,
        [0.85, 0.55, 1.65],
      );
      this.parts[side + "foot"] = { mesh: foot, foot: side + "a" };
      this.root.add(foot);
    }
  }
  update(p) {
    for (const [key, mesh] of Object.entries(this.joints))
      mesh.position.fromArray(p[key]);
    for (const part of Object.values(this.parts)) {
      if (part.foot) {
        part.mesh.position.fromArray(p[part.foot]);
        part.mesh.position.z += 0.05;
      } else segment(part.mesh, p[part.a], p[part.b]);
    }
    const hip = vector(p.hip),
      neck = vector(p.neck),
      up = neck.clone().sub(hip).normalize();
    this.torso.position.copy(hip).lerp(neck, 0.48);
    this.torso.quaternion.setFromUnitVectors(Y, up);
    const side = vector(p.ls).sub(vector(p.rs)).normalize(),
      forward = side.clone().cross(up).normalize();
    const basis = new THREE.Matrix4().makeBasis(side, up, forward);
    this.head.position.fromArray(p.head);
    this.head.quaternion.setFromRotationMatrix(basis);
    if (this.kind === "olaf") {
      this.belly.position.copy(hip).addScaledVector(up, 0.03);
      this.buttons.forEach((mesh, i) =>
        mesh.position
          .copy(hip)
          .addScaledVector(up, 0.07 + i * 0.14)
          .addScaledVector(forward, 0.21 - i * 0.025),
      );
    } else {
      const legs = vector(p.lk).add(vector(p.rk)).multiplyScalar(0.5);
      const down = legs.sub(hip).normalize();
      this.skirt.position.copy(hip).addScaledVector(down, 0.28);
      this.skirt.quaternion.setFromUnitVectors(Y, down.negate());
      this.cape.position
        .copy(hip)
        .lerp(neck, 0.2)
        .addScaledVector(forward, -0.16);
      this.cape.quaternion.setFromRotationMatrix(basis);
      this.cape.scale.set(0.65, 0.8, 1);
    }
  }
}
