# TvDance remake plan and acceptance criteria

Requested 2026-12-10. Target: one child facing a Mac camera, Mac connected to TV by HDMI, with a separate camera/control window and a clean character stage. Default anatomical left/right. Elsa leads; Anna and Olaf follow with small delays and mistakes.

## 1. Separate the screens

- Replace `elza.html` with Mac camera controls; add `tv.html` for the TV.
- Launch a separate popup window from a user click. Use the same session ID for both windows and a validated BroadcastChannel protocol.
- Send poses and settings, never video frames, across the channel. Heartbeats detect closed or stalled windows. Reopened stage requests current state and selected local assets.
- Setup: macOS extended displays, drag stage to TV, enter fullscreen there. A webpage does not silently change macOS display settings or assume which display is the television.

Acceptance: no camera element exists on TV; no stage canvas exists on the Mac page. Reload/reopen recovers; closing controls stops the stage.

## 2. Capture and calibrate

- Request video only, at a preferred 960 × 720 / 30 fps. Explicit start/stop and cancel during initialization.
- Run MediaPipe Pose Landmarker full model in a worker, with GPU initialization and CPU fallback. Keep at most one frame in flight.
- Detect up to two people and pause if the result contains more than one. Require shoulders, elbows, wrists, hips, knees and ankles with sufficient confidence and inside the frame.
- Calibrate upright posture and floor while standing. Reject deep crouch calibration. Scale the stage independently of the child's physical size.
- Handle permission denial, missing/disconnected camera, model timeout, inference failure and unresponsive worker. Release tracks and worker on stop/page exit.

Acceptance: live worker/model initialization, permission denial and late permission cancellation tested in Chrome using synthetic camera frames. Real-child landmark accuracy requires a physical camera session.

## 3. Retarget movement

- Convert world landmarks to a canonical articulated skeleton with fixed limb lengths, torso lean, shoulder/hip orientation, elbow and knee bends.
- Calibrated image coordinates provide horizontal travel and approximate jump height. Ground the lower foot while retaining crouch geometry.
- Default anatomical mapping: left wrist drives the character's left arm. Optional mirror swaps bilateral joint roles and reflects horizontal coordinates.
- Apply adjustable time-based smoothing, plus short display interpolation. Pause when confidence is lost; ease to neutral after a short freeze rather than inventing a dance.
- Drive named bones of a rigged GLB from the same canonical pose, preserving each imported model's own limb lengths.

Acceptance: numeric tests for left/right, mirroring, crouches, floor contact, fixed lengths, travel, jump, missing/invalid input, smoothing, and bone directions under scaled/transformed roots.

## 4. Character and visual production

- The user initially authorized placeholder artwork and later rejected its primitive appearance. Primitive characters are therefore engineering test objects, **not visual acceptance**.
- Use professional Frozen visual-development artwork as the default background, not primitive castle geometry. Preserve image aspect ratio when filling the screen.
- Obtain the actual Elsa mesh, textures and skinning. User's reference is a KH3 Elsa render, not a downloadable model file.
- Matching candidate found on Sketchfab: https://sketchfab.com/3d-models/kh3-elsa-frozen-with-bonerig-aedb470ebc844090ad432c3025a110f3 . The user uploaded the actual GLB in commit `ffd4537`; it now loads automatically with an asset-specific skeleton mapping.
- Once downloaded: inspect bone names/rest pose, adapt the mapping, correct materials/transparency, preview raising both arms, crouching, side steps and torso rotations. Verify cape/dress behavior separately; cloth simulation is not supplied by body landmarks.
- Acquire Anna and Olaf assets, adapt their rigs and repeat the visual checks. Olaf may need a custom non-humanoid adapter.

Acceptance: recognizable detailed characters, intact textures, no gross joint distortion, no head/cape detachment, correct left/right, adequate stage framing. **Elsa integrated and rendered; Anna/Olaf visual acceptance remains open.**

## 5. Companion choreography

- Buffer the actual main pose for at most 1.8 seconds.
- Anna samples 220 ms behind; Olaf 480 ms behind. Add small deterministic wrist/forearm offsets, not unrelated dance loops.
- Clear history when tracking stops. A toggle hides both companions. Demo mode is clearly labeled and never uses the camera.

Acceptance: delayed interpolation and bounded deviations tested numerically; motion transport verified across two browser windows.

## 6. Verification and handoff

- Run unit tests, browser tests, production build, whitespace checks, and inspect rendered screenshots.
- Test local GLB/image import failures and successful background replacement. Test a supported synthetic skinned rig before integrating a real character asset.
- Provide a run guide and honest status. No claim of exact mocap, production visual quality, real camera accuracy, HDMI performance, or imported KH3 model compatibility until tested.
- Physical acceptance: child fully framed, each arm raised separately, elbows bent, squat, knee lift, step left/right, turn partly sideways, leave/reenter frame, stop/restart, 10-minute dance, fullscreen HDMI TV while Mac remains responsive. Measure apparent lag on the actual Mac/TV, enable TV game mode if available, and tune smoothing.

## Dependencies and limits

Three.js 0.187.0 renders articulated and skinned meshes; MediaPipe tasks-vision 1.3.0 provides body landmarks; Vite 8.4.2 builds the two HTML entrypoints and module worker; Playwright 1.65.2 runs browser acceptance checks. Exact versions are locked in package-lock.json. Node's built-in runner handles pure tests, avoiding another test dependency.

One RGB webcam estimates 3D depth. It cannot guarantee hidden-limb positions, full spins, finger articulation, expression matching, foot pressure or cloth physics. Current head orientation approximates torso/nose direction; it is not facial performance capture. Real-time image quality also depends on the downloaded game model and its materials; the Reddit reference used offline Cinema 4D/Corona rendering.
