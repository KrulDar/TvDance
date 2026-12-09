function createAquariumDance(video, canvas, status, note) {
  const ctx = canvas.getContext('2d');
  const moves = [
    { label: 'Reach up', arms: [[-.4, -.85], [.4, -.85]], pitch: 587 },
    { label: 'Stretch your arms out', arms: [[-1, .08], [1, .08]], pitch: 440 },
    { label: 'Bend your knees', arms: [[-.6, .5], [.6, .5]], pitch: 330 }
  ];
  const effects = [];
  let mode = 'off';
  let stream, tracker, trackerPromise, failed = false;
  let seenFrame = -1, lastInference = 0, previous, cue = 0, heldSince, celebratingUntil = 0;
  let lastStep = -Infinity, lastSweep = -Infinity, lastReach = -Infinity, stepOrigin;
  let width, height;

  function tell(message) {
    if (status.textContent !== message) status.textContent = message;
  }

  function resetPose() {
    previous = undefined;
    heldSince = undefined;
    stepOrigin = undefined;
  }

  function selectMode(next) {
    mode = next;
    cue = 0;
    celebratingUntil = 0;
    effects.length = 0;
    resetPose();
    failed = false;
    status.hidden = mode === 'off';
    canvas.hidden = mode === 'off';
    if (mode === 'off') return;
    tell('Press K to set up the camera.');
    if (!tracker) {
      loadTracker().then(model => { tracker = model; }).catch(() => {
        failed = true;
      });
    }
  }

  function loadTracker() {
    if (!trackerPromise) {
      trackerPromise = (async () => {
        const packageUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
        const { FilesetResolver, PoseLandmarker } = await import(packageUrl + '/vision_bundle.mjs');
        const vision = await FilesetResolver.forVisionTasks(packageUrl + '/wasm');
        return PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
          },
          runningMode: 'VIDEO',
          numPoses: 1
        });
      })().catch(error => {
        trackerPromise = undefined;
        throw error;
      });
    }
    return trackerPromise;
  }

  function angle(a, b, c) {
    const ux = (a.x - b.x) * video.videoWidth;
    const uy = (a.y - b.y) * video.videoHeight;
    const vx = (c.x - b.x) * video.videoWidth;
    const vy = (c.y - b.y) * video.videoHeight;
    return Math.atan2(Math.abs(ux * vy - uy * vx), ux * vx + uy * vy) * 180 / Math.PI;
  }

  function readPose(points) {
    const indices = [0, 11, 12, 15, 16, 23, 24, 25, 26, 27, 28];
    if (!indices.every(i => {
      const p = points?.[i];
      return p && p.visibility >= .55 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
    })) return;
    const [head, leftShoulder, rightShoulder, leftHand, rightHand, leftHip, rightHip,
      leftKnee, rightKnee, leftFoot, rightFoot] = indices.map(i => points[i]);
    const torso = Math.max(.08, (leftHip.y + rightHip.y - leftShoulder.y - rightShoulder.y) / 2);
    const mid = (leftHip.x + rightHip.x) / 2;
    const reach = leftHand.y < head.y - .04 * torso && rightHand.y < head.y - .04 * torso;
    const spread = Math.abs(leftHand.y - leftShoulder.y) < .28 * torso &&
      Math.abs(rightHand.y - rightShoulder.y) < .28 * torso &&
      Math.abs(leftHand.x - rightHand.x) > Math.abs(leftShoulder.x - rightShoulder.x) * 2;
    const bend = angle(leftHip, leftKnee, leftFoot) < 150 && angle(rightHip, rightKnee, rightFoot) < 150;
    return { hands: [leftHand, rightHand], mid, torso, poses: [reach, spread, bend] };
  }

  function effect(type, x, y, t) {
    effects.push({ type, x, y, t });
    if (effects.length > 240) effects.shift();
  }

  function updatePose(points, t) {
    const pose = readPose(points);
    if (!pose) {
      resetPose();
      tell('Step into view from head to toe.');
      return;
    }
    const x = (1 - pose.mid) * width;
    if (mode === 'follow') {
      if (t < celebratingUntil) return;
      tell(moves[cue].label);
      if (!pose.poses[cue]) heldSince = undefined;
      else if (heldSince === undefined) heldSince = t;
      else if (t - heldSince >= 350) {
        note(moves[cue].pitch);
        effect('burst', width / 2, height * .38, t);
        tell('You got it!');
        celebratingUntil = t + 1300;
        cue = (cue + 1) % moves.length;
        heldSince = undefined;
      }
      return;
    }

    tell('Sweep your arms, step sideways, or reach up.');
    if (previous && t - previous.t < 180) {
      for (const [i, hand] of pose.hands.entries()) {
        const before = previous.hands[i];
        if (Math.hypot(hand.x - before.x, hand.y - before.y) < .014) continue;
        effect('trail', (1 - hand.x) * width, hand.y * height, t);
        if (t - lastSweep > 220) {
          note(i ? 523 : 392);
          lastSweep = t;
        }
      }
    }
    if (stepOrigin === undefined) stepOrigin = pose.mid;
    if (Math.abs(pose.mid - stepOrigin) > Math.max(.07, pose.torso * .42) && t - lastStep > 450) {
      effect('ripple', x, height * .86, t);
      note(196);
      stepOrigin = pose.mid;
      lastStep = t;
    }
    if (pose.poses[0] && !previous?.poses[0] && t - lastReach > 700) {
      effect('burst', x, height * .53, t);
      note(659);
      lastReach = t;
    }
    previous = { ...pose, t };
  }

  function drawEffects(t) {
    ctx.clearRect(0, 0, width, height);
    if (mode === 'follow' && stream && tracker && !failed) drawJellyfish(t);
    for (let i = effects.length - 1; i >= 0; i--) {
      const { type, x, y, t: created } = effects[i];
      const age = (t - created) / (type === 'burst' ? 1300 : 650);
      if (age >= 1) {
        effects.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = 1 - age;
      ctx.strokeStyle = '#a4f9ff';
      ctx.fillStyle = '#c0fbff';
      ctx.lineWidth = 2;
      if (type === 'burst') {
        for (let j = 0; j < 16; j++) {
          const a = j * 2.39996;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * age * (40 + j * 6), y + Math.sin(a) * age * 35 - age * 125, 3 + j % 5, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        if (type === 'ripple') {
          ctx.ellipse(x, y, 10 + age * 110, 4 + age * 35, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.shadowBlur = 18;
          ctx.shadowColor = '#65edff';
          ctx.arc(x, y, 7 + age * 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawJellyfish(t) {
    const celebrating = t < celebratingUntil;
    const size = Math.min(width, height) * .19;
    const x = width / 2;
    const y = height * .39 + Math.sin(t / 440) * 8 + (!celebrating && cue === 2 ? size * .4 : 0);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.shadowColor = celebrating ? '#ffe69e' : '#cda3ff';
    ctx.shadowBlur = celebrating ? 32 : 18;
    ctx.strokeStyle = ctx.shadowColor;
    ctx.fillStyle = celebrating ? '#fff0b6' : '#ddc9ff';
    ctx.lineWidth = .045;
    ctx.beginPath();
    ctx.ellipse(0, -.16, .58, .41, 0, Math.PI, 2 * Math.PI);
    ctx.closePath();
    ctx.fill();
    for (const [i, [ax, ay]] of moves[cue].arms.entries()) {
      ctx.beginPath();
      ctx.moveTo(i ? .35 : -.35, -.18);
      ctx.quadraticCurveTo(ax * .85, .26, ax, ay);
      ctx.stroke();
    }
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * .18, -.15);
      ctx.bezierCurveTo(i * .18 + .14, .08, i * .18 - .15, .3, i * .18 + Math.sin(t / 310 + i) * .1, .55);
      ctx.stroke();
    }
    ctx.restore();
  }

  function frame(t, cameraReady, towardPlayer) {
    if (mode === 'off') return;
    const activeStream = cameraReady && towardPlayer ? video.srcObject : null;
    if (stream !== activeStream) {
      stream = activeStream;
      seenFrame = -1;
      effects.length = 0;
      celebratingUntil = 0;
      resetPose();
    }
    if (!cameraReady) tell('Press K to start the camera or check camera access.');
    else if (!towardPlayer) tell('Press K and choose Toward me for Dance.');
    else if (failed) tell('Dance tracking failed. Check the connection and reselect Dance.');
    else if (!tracker) tell('Loading the dance tracker…');
    else if (video.readyState >= 2 && video.currentTime !== seenFrame && t - lastInference >= 66) {
      seenFrame = video.currentTime;
      lastInference = t;
      try {
        updatePose(tracker.detectForVideo(video, t).landmarks[0], t);
      } catch {
        failed = true;
        effects.length = 0;
        resetPose();
      }
    }
    drawEffects(t);
  }

  function resize() {
    const ratio = Math.min(devicePixelRatio, 2);
    width = innerWidth;
    height = innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  addEventListener('resize', resize);
  resize();
  return { selectMode, frame };
}
