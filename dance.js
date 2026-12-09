(() => {
  const get = id => document.getElementById(id);
  const video = get('video');
  const canvas = get('effects');
  const ctx = canvas.getContext('2d');
  const status = get('status');
  const moves = [
    { label: 'Reach up', arms: [[-.4, -.85], [.4, -.85]], pitch: 587 },
    { label: 'Stretch your arms out', arms: [[-1, .08], [1, .08]], pitch: 440 },
    { label: 'Bend your knees', arms: [[-.6, .5], [.6, .5]], pitch: 330 }
  ];
  const effects = [];
  let mode = 'free';
  let stream, tracker, trackerPromise, audio;
  let muted = true, showPreview = true, starting = false, generation = 0;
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
    get('free').setAttribute('aria-pressed', mode === 'free');
    get('follow').setAttribute('aria-pressed', mode === 'follow');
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

  function stopCamera(message = 'Camera stopped.') {
    generation++;
    starting = false;
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
    video.srcObject = null;
    get('preview').hidden = true;
    get('camera').textContent = 'Start camera';
    effects.length = 0;
    celebratingUntil = 0;
    resetPose();
    tell(message);
  }

  async function startCamera() {
    const attempt = ++generation;
    starting = true;
    get('camera').textContent = 'Stop camera';
    tell('Waiting for camera access…');
    try {
      const incoming = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      if (attempt !== generation) {
        incoming.getTracks().forEach(track => track.stop());
        return;
      }
      stream = incoming;
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
        if (attempt === generation) stopCamera('Camera disconnected. Reconnect it and try again.');
      }));
      video.srcObject = stream;
      await video.play();
      if (attempt !== generation) return;
      get('preview').hidden = !showPreview;
      tell('Loading the dance tracker…');
      tracker = await loadTracker();
      if (attempt !== generation) return;
      seenFrame = -1;
      starting = false;
      tell('Step into view from head to toe.');
    } catch (error) {
      if (attempt !== generation) return;
      const message = error.name === 'NotAllowedError'
        ? 'Camera access was blocked. Allow it in your browser and try again.'
        : !stream
          ? 'Couldn’t open a camera. Check that one is connected and available.'
          : 'Couldn’t start tracking. Check your internet connection and try again.';
      stopCamera(message);
    }
  }

  function note(pitch) {
    if (muted || audio?.state !== 'running') return;
    const t = audio.currentTime;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = 'sine';
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.001, t);
    volume.gain.exponentialRampToValueAtTime(0.12, t + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    tone.connect(volume).connect(audio.destination);
    tone.start(t);
    tone.stop(t + 0.55);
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
    if (mode === 'follow' && stream && !starting) drawJellyfish(t);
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

  function frame(t) {
    if (stream && tracker && !starting && video.readyState >= 2 &&
        video.currentTime !== seenFrame && t - lastInference >= 33) {
      seenFrame = video.currentTime;
      lastInference = t;
      try {
        updatePose(tracker.detectForVideo(video, t).landmarks[0], t);
      } catch {
        stopCamera('Tracking stopped unexpectedly. Start the camera to retry.');
      }
    }
    drawEffects(t);
    requestAnimationFrame(frame);
  }

  function resize() {
    const ratio = Math.min(devicePixelRatio, 2);
    width = innerWidth;
    height = innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  get('camera').onclick = () => starting || stream ? stopCamera() : startCamera();
  get('free').onclick = () => selectMode('free');
  get('follow').onclick = () => selectMode('follow');
  get('framing').onclick = () => {
    showPreview = !showPreview;
    get('preview').hidden = !showPreview || !stream;
    get('framing').setAttribute('aria-pressed', showPreview);
  };
  get('sound').onclick = async () => {
    if (!muted) muted = true;
    else {
      try {
        audio ??= new AudioContext();
        await audio.resume();
        muted = audio.state !== 'running';
      } catch {
        tell('Sound is unavailable in this browser.');
      }
    }
    get('sound').setAttribute('aria-pressed', !muted);
  };
  get('fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      tell('Fullscreen is unavailable in this browser.');
    }
  };
  addEventListener('resize', resize);
  addEventListener('pagehide', () => stopCamera());
  resize();
  requestAnimationFrame(frame);
})();
