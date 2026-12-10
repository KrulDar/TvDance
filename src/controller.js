import "./style.css";
import {
  BODY,
  LINKS,
  checkLandmarks,
  calibrationFor,
  mapPose,
  blendPose,
  smoothingAlpha,
  demoLandmarks,
} from "./pose.js";
import { sessionId, connect } from "./protocol.js";
const $ = (id) => document.getElementById(id),
  video = $("camera-video"),
  canvas = $("skeleton"),
  ctx = canvas.getContext("2d");
const session = sessionId();
let state = { mode: "off", message: "Start the camera when you’re ready." };
let stream,
  worker,
  workerReady = false,
  busy = false,
  generation = 0,
  calibration = null,
  lastResult = null,
  filtered = null,
  lastPoseAt = 0,
  lastCapture = 0,
  lastVideoTime = -1,
  startedAt = 0;
let mirror = false,
  smoothing = 0.4,
  companions = true,
  demo = false,
  tvSeen = 0,
  loadTimer;
const assets = new Map();
const channel = connect(session, (m) => {
  if (m.type === "hello" || m.type === "ping") {
    tvSeen = performance.now();
    if (m.type === "hello") {
      channel.send({ type: "state", ...state });
      channel.send({ type: "settings", companions });
      for (const asset of assets.values()) channel.send(asset);
    }
  }
  if (m.type === "bye") tvSeen = 0;
  if (m.type === "asset-result") {
    $("asset-status").textContent = m.message;
    if (!m.ok) assets.delete(m.slot);
  }
});
function status(mode, message) {
  state = { mode, message };
  $("tracking-status").textContent = message;
  $("camera-badge").textContent = mode.toUpperCase();
  channel.send({ type: "state", ...state });
}
function clearPose() {
  filtered = null;
  lastResult = null;
  lastPoseAt = 0;
  $("calibrate").disabled = true;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}
function stop(message = "Camera off. Your stage is ready when you are.") {
  generation++;
  clearTimeout(loadTimer);
  worker?.terminate();
  worker = null;
  workerReady = false;
  busy = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  demo = false;
  calibration = null;
  clearPose();
  $("start").textContent = "Start camera";
  $("demo").textContent = "Start movement demo";
  $("preview-empty").hidden = false;
  $("metrics").textContent = "Waiting for movement";
  status("off", message);
}
async function start() {
  stop();
  const run = generation;
  startedAt = performance.now();
  $("start").textContent = "Cancel camera";
  status("loading", "Waiting for camera permission…");
  try {
    if (!navigator.mediaDevices?.getUserMedia)
      throw new Error("Use localhost or HTTPS in Chrome for camera access.");
    const incoming = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 960 },
        height: { ideal: 720 },
        frameRate: { ideal: 30, max: 30 },
      },
    });
    if (run !== generation) {
      incoming.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = incoming;
    video.srcObject = stream;
    for (const track of stream.getVideoTracks())
      track.addEventListener("ended", () => {
        if (run === generation)
          stop("Camera disconnected. Reconnect it, then start again.");
      });
    await video.play();
    if (run !== generation) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    $("preview-empty").hidden = true;
    $("start").textContent = "Stop camera";
    status(
      "loading",
      "Loading body tracking. The first download may take a moment…",
    );
    worker = new Worker(new URL("./tracking.worker.js", import.meta.url), {
      type: "module",
    });
    loadTimer = setTimeout(() => {
      if (run === generation) {
        stop();
        status(
          "error",
          "Tracking download timed out. Check your internet connection and retry.",
        );
      }
    }, 90000);
    worker.onerror = () => {
      if (run === generation) {
        stop();
        status(
          "error",
          "Body tracking could not start. Check your connection and use a current Chrome browser.",
        );
      }
    };
    worker.onmessage = ({ data }) => {
      if (run !== generation) return;
      if (data.type === "ready") {
        clearTimeout(loadTimer);
        workerReady = true;
        lastVideoTime = -1;
        status(
          "ready",
          "Stand upright with your whole body visible, then calibrate.",
        );
      } else if (data.type === "result") {
        busy = false;
        handleResult(data);
      } else if (data.type === "error") {
        stop();
        status(
          "error",
          "Body tracking failed. Check your internet connection, then start the camera again.",
        );
      }
    };
    worker.postMessage({ type: "init" });
  } catch (error) {
    if (run !== generation) return;
    stop();
    status(
      "error",
      error.name === "NotAllowedError"
        ? "Camera permission was denied. Allow the camera in Chrome, then retry."
        : error.name === "NotFoundError"
          ? "No camera was found. Connect a camera and retry."
          : error.message || "The camera could not start. Please retry.",
    );
  }
}
function preview(points) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!points) return;
  ctx.strokeStyle = "#a5fff2";
  ctx.lineWidth = 3;
  for (const [a, b] of LINKS) {
    if (points[a].visibility < 0.45 || points[b].visibility < 0.45) continue;
    ctx.beginPath();
    ctx.moveTo(points[a].x * canvas.width, points[a].y * canvas.height);
    ctx.lineTo(points[b].x * canvas.width, points[b].y * canvas.height);
    ctx.stroke();
  }
  ctx.fillStyle = "#fff1b9";
  for (const i of BODY) {
    const p = points[i];
    if (p.visibility < 0.45) continue;
    ctx.beginPath();
    ctx.arc(p.x * canvas.width, p.y * canvas.height, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}
function handleResult(data) {
  if (data.image?.length !== 1) {
    clearPose();
    status(
      "lost",
      data.image?.length > 1
        ? "One dancer at a time, please. Other people should step out of view."
        : "Step into view with your whole body visible.",
    );
    return;
  }
  const image = data.image[0],
    world = data.world?.[0],
    check = checkLandmarks(image, world);
  preview(image);
  if (!check.ok) {
    clearPose();
    status("lost", check.message);
    return;
  }
  lastResult = { image, world, at: performance.now() };
  $("calibrate").disabled = false;
  if (!calibration) {
    status(
      "ready",
      "Full body in view. Stand upright and select Calibrate standing pose.",
    );
    return;
  }
  emitPose(mapPose(image, world, calibration, mirror), "live");
  $("metrics").textContent =
    `Body tracking: ${Math.round(data.inference)} ms inference · ${Math.round(1000 / Math.max(33, data.inference))} fps maximum`;
  status("live", "Dance! Your character is following your movement.");
}
function emitPose(p, mode) {
  if (!p) return;
  const now = performance.now();
  filtered = blendPose(
    filtered,
    p,
    smoothingAlpha(smoothing, lastPoseAt ? now - lastPoseAt : 33),
  );
  lastPoseAt = now;
  channel.send({ type: "pose", pose: filtered, mode, sentAt: Date.now() });
}
$("open-tv").onclick = () => {
  const tv = window.open(
    `tv.html?session=${encodeURIComponent(session)}`,
    "winter-stage-" + session,
    "popup=yes,width=1280,height=800",
  );
  if (!tv)
    $("tv-status").textContent =
      "Popup blocked. Allow popups for this page and try again.";
};
$("start").onclick = () =>
  stream || state.mode === "loading" ? stop() : start();
$("calibrate").onclick = () => {
  if (!lastResult || performance.now() - lastResult.at > 500) return;
  calibration = calibrationFor(
    lastResult.image,
    lastResult.world,
    video.videoWidth / video.videoHeight,
  );
  filtered = null;
  status(
    calibration ? "live" : "ready",
    calibration
      ? "Calibrated. Start dancing!"
      : "Stand upright with both feet visible, then calibrate again.",
  );
};
$("mapping").onchange = (e) => {
  mirror = e.target.value === "mirror";
  document.querySelector(".preview").classList.toggle("mirror", mirror);
  filtered = null;
};
$("smoothing").oninput = (e) => {
  smoothing = Number(e.target.value) / 100;
  $("smooth-value").textContent = e.target.value + "%";
};
$("companions").onchange = (e) => {
  companions = e.target.checked;
  channel.send({ type: "settings", companions });
};
async function sendAsset(file, slot) {
  if (!file) return;
  if (!tvSeen || performance.now() - tvSeen > 2500) {
    $("asset-status").textContent =
      "Open the TV stage first, then choose the file again.";
    return;
  }
  const background = slot === "background",
    limit = (background ? 15 : 60) * 1024 * 1024;
  if (file.size > limit || file.size === 0) {
    $("asset-status").textContent =
      `Choose a nonempty file under ${background ? 15 : 60} MB.`;
    return;
  }
  if (
    (background &&
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)) ||
    (!background && !file.name.toLowerCase().endsWith(".glb"))
  ) {
    $("asset-status").textContent =
      "Choose a supported image or a binary .glb character model.";
    return;
  }
  try {
    const asset = {
      type: "asset",
      slot,
      mime: background ? file.type : "model/gltf-binary",
      buffer: await file.arrayBuffer(),
    };
    assets.set(slot, asset);
    channel.send(asset);
    $("asset-status").textContent = "Loading asset on the TV stage…";
  } catch {
    $("asset-status").textContent =
      "Could not read this file. Please try again.";
  }
}
$("character-file").onchange = (e) =>
  sendAsset(e.target.files[0], $("character-slot").value);
$("background-file").onchange = (e) =>
  sendAsset(e.target.files[0], "background");
$("demo").onclick = () => {
  if (demo) {
    stop("Demo stopped. Start the camera to dance.");
    return;
  }
  stop();
  demo = true;
  startedAt = performance.now();
  const base = demoLandmarks(-Math.PI / 0.8);
  calibration = calibrationFor(base.image, base.world);
  $("demo").textContent = "Stop movement demo";
  status("demo", "Movement demo — synthetic motion, camera off.");
};
async function tick(now) {
  requestAnimationFrame(tick);
  if (demo && now - lastCapture > 33) {
    lastCapture = now;
    const d = demoLandmarks((now - startedAt) / 1000);
    emitPose(mapPose(d.image, d.world, calibration, mirror), "demo");
  }
  if (
    stream &&
    workerReady &&
    !busy &&
    video.readyState >= 2 &&
    video.currentTime !== lastVideoTime &&
    now - lastCapture >= 33
  ) {
    busy = true;
    lastVideoTime = video.currentTime;
    lastCapture = now;
    const run = generation;
    try {
      const bitmap = await createImageBitmap(video);
      if (run !== generation || !worker) {
        bitmap.close();
        return;
      }
      worker.postMessage({ type: "frame", bitmap, time: now }, [bitmap]);
    } catch {
      if (run === generation) {
        stop();
        status("error", "Could not read the camera frame. Restart the camera.");
      }
    }
  }
  if (stream && workerReady && busy && now - lastCapture > 10000) {
    stop();
    status("error", "Tracking stopped responding. Start the camera to retry.");
  }
  if (state.mode === "live" && lastPoseAt && now - lastPoseAt > 1000) {
    clearPose();
    status(
      "lost",
      "Tracking paused. Keep this Mac window visible and step into view.",
    );
  }
}
setInterval(() => {
  channel.send({ type: "state", ...state });
  channel.send({ type: "settings", companions });
  if (tvSeen && performance.now() - tvSeen < 2500)
    $("tv-status").textContent =
      "TV stage connected. Drag its window to the TV.";
  else if (!$("tv-status").textContent.startsWith("Popup blocked"))
    $("tv-status").textContent =
      "TV stage not connected. Open or reopen it above.";
}, 1000);
addEventListener("pagehide", () => {
  stop("Mac controls closed.");
  channel.send({ type: "bye" });
  channel.close();
});
requestAnimationFrame(tick);
