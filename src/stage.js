import "./style.css";
import * as THREE from "three";
import { PlaceholderCharacter } from "./characters.js";
import { loadCharacter, disposeModel } from "./model.js";
import elsaModelUrl from "../kh3_elsa_frozen_with_bonerig.glb?url";
import {
  PoseHistory,
  companionPose,
  mapPose,
  calibrationFor,
  demoLandmarks,
  blendPose,
} from "./pose.js";
import { sessionId, connect } from "./protocol.js";
const canvas = document.getElementById("stage"),
  status = document.getElementById("stage-status");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
} catch {
  status.textContent =
    "This browser could not start 3D graphics. Try Chrome with graphics acceleration enabled.";
}
if (renderer) boot();
function boot() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#142941");
  scene.fog = new THREE.FogExp2("#233957", 0.035);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  camera.position.set(0, 1.9, 6.5);
  camera.lookAt(0, 1.05, 0);
  scene.add(new THREE.HemisphereLight("#c5f2ff", "#7795ae", 2.4));
  const key = new THREE.DirectionalLight("#e0f9ff", 3);
  key.position.set(-3, 7, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -6;
  key.shadow.camera.right = 6;
  key.shadow.camera.top = 6;
  key.shadow.camera.bottom = -6;
  key.shadow.normalBias = 0.03;
  scene.add(key);
  const rim = new THREE.DirectionalLight("#8cc3ff", 2.5);
  rim.position.set(2, 4, -3);
  scene.add(rim);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.ShadowMaterial({ opacity: 0.18 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  // Ice palace: original placeholder scenery, built locally from geometry.
  const scenery = new THREE.Group();
  scenery.visible = false;
  scene.add(scenery);
  const ice = new THREE.MeshStandardMaterial({
    color: "#6591bc",
    roughness: 0.2,
    metalness: 0.35,
    transparent: true,
    opacity: 0.82,
  });
  const roof = new THREE.MeshStandardMaterial({
    color: "#b4e2ee",
    roughness: 0.3,
    metalness: 0.4,
  });
  for (let i = -4; i <= 4; i++) {
    const height = 2.4 + (4 - Math.abs(i)) * 0.38;
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.42, height, 6),
      ice,
    );
    tower.position.set(i * 0.82, height / 2, -4.4 - Math.abs(i) * 0.12);
    scenery.add(tower);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(0.44, 1.0, 6), roof);
    peak.position.set(tower.position.x, height + 0.5, tower.position.z);
    scenery.add(peak);
    const window = new THREE.Mesh(
      new THREE.PlaneGeometry(0.1, 0.55),
      new THREE.MeshBasicMaterial({ color: "#c6f2ff" }),
    );
    window.position.set(
      tower.position.x,
      height - 0.65,
      tower.position.z + 0.36,
    );
    scenery.add(window);
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const mountain = new THREE.Mesh(
        new THREE.ConeGeometry(2.0, 3 + i * 0.55, 4),
        new THREE.MeshStandardMaterial({
          color: i % 2 ? "#779dbd" : "#a4c0d3",
          roughness: 0.85,
        }),
      );
      mountain.position.set(side * (4 + i * 1.2), 0.8, -6 - i);
      mountain.rotation.y = i * 0.4;
      scenery.add(mountain);
    }
  const auroraMaterial = new THREE.MeshBasicMaterial({
    color: "#8de8de",
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  for (let stripe = 0; stripe < 3; stripe++) {
    const points = [];
    for (let i = 0; i <= 30; i++) {
      const x = -12 + i * 0.8,
        y = 5 + Math.sin(i * 0.22 + stripe) * 0.55 + stripe * 0.28;
      points.push(x, y, -9, x, y + 0.45, -9);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(points, 3),
    );
    const indices = [];
    for (let i = 0; i < 30; i++)
      indices.push(
        i * 2,
        i * 2 + 1,
        i * 2 + 2,
        i * 2 + 1,
        i * 2 + 3,
        i * 2 + 2,
      );
    geometry.setIndex(indices);
    scenery.add(new THREE.Mesh(geometry, auroraMaterial));
  }
  const snowGeometry = new THREE.BufferGeometry(),
    snowPoints = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i++) {
    snowPoints[i * 3] = Math.sin(i * 73.17) * 7;
    snowPoints[i * 3 + 1] = (i * 0.137) % 6;
    snowPoints[i * 3 + 2] = Math.cos(i * 91.3) * 5;
  }
  snowGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(snowPoints, 3),
  );
  scene.add(
    new THREE.Points(
      snowGeometry,
      new THREE.PointsMaterial({
        color: "#e3f8ff",
        size: 0.025,
        transparent: true,
        opacity: 0.65,
      }),
    ),
  );
  let elsa = new PlaceholderCharacter("elsa"),
    anna = new PlaceholderCharacter("anna"),
    olaf = new PlaceholderCharacter("olaf");
  elsa.root.position.set(0, 0.03, 0.75);
  anna.root.position.set(-1.75, 0.03, -0.3);
  olaf.root.position.set(1.75, 0.03, -0.3);
  anna.root.scale.setScalar(0.86);
  olaf.root.scale.setScalar(0.7);
  for (const char of [anna, olaf, elsa]) scene.add(char.root);
  elsa.root.visible = false;
  canvas.dataset.elsa = "loading";
  const base = demoLandmarks(-Math.PI / 0.8),
    calibration = calibrationFor(base.image, base.world),
    neutral = mapPose(base.image, base.world, calibration);
  for (const char of [anna, olaf, elsa]) char.update(neutral);
  const history = new PoseHistory();
  let latest = null,
    displayPose = neutral,
    received = 0,
    controllerSeen = 0,
    mode = "off",
    companions = true,
    latency = 0;
  const assetVersions = new Map(),
    replaced = new Set();
  let background = null;
  new THREE.TextureLoader().load(
    "/assets/ice-palace-concept.jpg",
    (texture) => {
      if (assetVersions.has("background")) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      scene.background = texture;
      background = texture;
      fitBackground();
    },
    undefined,
    () => {
      scenery.visible = true;
    },
  );
  function fitBackground() {
    if (!background?.image) return;
    const imageAspect = background.image.width / background.image.height,
      screenAspect = innerWidth / innerHeight;
    background.repeat.set(
      Math.min(1, screenAspect / imageAspect),
      Math.min(1, imageAspect / screenAspect),
    );
    background.offset.set(
      (1 - background.repeat.x) / 2,
      (1 - background.repeat.y) / 2,
    );
    background.updateMatrix();
  }
  async function applyAsset(m) {
    const version = (assetVersions.get(m.slot) || 0) + 1;
    assetVersions.set(m.slot, version);
    try {
      if (m.slot === "background") {
        const bitmap = await createImageBitmap(
          new Blob([m.buffer], { type: m.mime }),
        );
        if (bitmap.width > 4096 || bitmap.height > 4096) {
          bitmap.close();
          throw new Error(
            "Choose a background no larger than 4096 × 4096 pixels.",
          );
        }
        if (assetVersions.get(m.slot) !== version) {
          bitmap.close();
          return;
        }
        background?.dispose();
        background?.source?.data?.close?.();
        background = new THREE.Texture(bitmap);
        background.colorSpace = THREE.SRGBColorSpace;
        background.needsUpdate = true;
        scene.background = background;
        canvas.dataset.background = "custom";
        scenery.visible = false;
        fitBackground();
      } else {
        const replacement = await loadCharacter(m.buffer);
        if (assetVersions.get(m.slot) !== version) {
          disposeModel(replacement.root);
          return;
        }
        const old = { elsa, anna, olaf }[m.slot];
        replacement.root.position.copy(old.root.position);
        replacement.root.scale.copy(old.root.scale);
        replacement.update(displayPose);
        scene.add(replacement.root);
        scene.remove(old.root);
        disposeModel(old.root);
        if (m.slot === "elsa") elsa = replacement;
        else if (m.slot === "anna") anna = replacement;
        else olaf = replacement;
        if (m.slot === "elsa") canvas.dataset.elsa = replacement.kind;
      }
      replaced.add(m.slot);
      document.getElementById("mode-badge").textContent =
        replaced.size === 4
          ? "CUSTOM ARTWORK"
          : "ELSA MODEL · COMPANIONS IN PREVIEW";
      channel.send({
        type: "asset-result",
        slot: m.slot,
        ok: true,
        message: `${m.slot}: loaded locally. Check the pose and appearance on the TV.`,
      });
    } catch (error) {
      if (m.slot === "elsa" && !replaced.has("elsa"))
        canvas.dataset.elsa = "error";
      if (assetVersions.get(m.slot) === version)
        channel.send({
          type: "asset-result",
          slot: m.slot,
          ok: false,
          message: `${m.slot}: ${error.message}`.slice(0, 490),
        });
    }
  }
  const channel = connect(sessionId(), (m) => {
    controllerSeen = performance.now();
    if (m.type === "pose") {
      if (Date.now() - m.sentAt > 700 || Date.now() - m.sentAt < -1000) return;
      received = performance.now();
      latest = m.pose;
      mode = m.mode;
      latency = Math.max(0, Date.now() - m.sentAt);
      history.push(received, m.pose);
    } else if (m.type === "state") {
      mode = m.mode;
      status.textContent = m.message;
      if (!["live", "demo"].includes(mode)) {
        latest = null;
        history.clear();
      }
    } else if (m.type === "settings") companions = m.companions;
    else if (m.type === "asset") void applyAsset(m);
    else if (m.type === "bye") {
      controllerSeen = 0;
      latest = null;
      history.clear();
      status.textContent =
        "Mac controls disconnected. Reopen them to continue.";
    }
  });
  fetch(elsaModelUrl)
    .then((response) => {
      if (!response.ok) throw new Error("Elsa model download failed.");
      return response.arrayBuffer();
    })
    .then((buffer) => {
      if (!assetVersions.has("elsa"))
        return applyAsset({ slot: "elsa", buffer, mime: "model/gltf-binary" });
    })
    .catch(() => {
      canvas.dataset.elsa = "error";
      status.textContent = "Elsa could not load. Reload the stage to retry.";
    });
  channel.send({ type: "hello" });
  setInterval(() => channel.send({ type: "ping" }), 1000);
  function resize() {
    const w = innerWidth,
      h = innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.position.z = Math.max(6.5, 5.4 / camera.aspect);
    camera.updateProjectionMatrix();
    fitBackground();
  }
  addEventListener("resize", resize);
  resize();
  let previous = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(100, now - previous);
    previous = now;
    const active =
      latest &&
      now - received < 700 &&
      controllerSeen &&
      now - controllerSeen < 3000;
    if (active) {
      displayPose = blendPose(displayPose, latest, 1 - Math.exp(-dt / 22));
      elsa.update(displayPose);
      anna.update(
        companionPose(history.sample(now - 220), now, 1) || displayPose,
      );
      olaf.update(
        companionPose(history.sample(now - 480), now, 2) || displayPose,
      );
      status.textContent =
        mode === "demo"
          ? "Movement demo · camera off"
          : "Live · following your movement";
    } else {
      // Short freeze, then ease to a neutral pose. Never invent a replacement dance.
      if (now - received > 1000) {
        displayPose = blendPose(displayPose, neutral, 1 - Math.exp(-dt / 240));
        for (const char of [elsa, anna, olaf]) char.update(displayPose);
      }
      if (controllerSeen && now - controllerSeen > 3000)
        status.textContent =
          "Mac controls disconnected. Reopen them to continue.";
      else if (["live", "demo"].includes(mode) && now - received > 700)
        status.textContent = "Movement paused. Check the Mac camera window.";
    }
    anna.root.visible = companions;
    olaf.root.visible = companions;
    if (!reduced) {
      for (let i = 0; i < 180; i++) {
        snowPoints[i * 3 + 1] -= dt * 0.00012;
        if (snowPoints[i * 3 + 1] < 0) snowPoints[i * 3 + 1] = 6;
      }
      snowGeometry.attributes.position.needsUpdate = true;
    }
    canvas.dataset.mode = active ? mode : "idle";
    canvas.dataset.transportMs = String(Math.round(latency));
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
  document.getElementById("fullscreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      status.textContent =
        "Fullscreen was blocked. Use the browser’s fullscreen menu.";
    }
  };
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    status.textContent =
      "Graphics interrupted. Reload the TV window to restart the stage.";
  });
  addEventListener("pagehide", () => {
    channel.send({ type: "bye" });
    channel.close();
    renderer.dispose();
  });
}
