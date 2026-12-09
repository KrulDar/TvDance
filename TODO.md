# TvDance checklist

- [x] Create a separate local Git repository from TvGames. Verified that its starting commit was `aa67b23b2520e334451e604b023d14854b0bccec`.
- [x] Publish to the approved public `KrulDar/TvDance` repository. Verified that GitHub's `main` matched the local branch and included the original aquarium commit.
- [x] Implement full-body pose classification and framing controls. Synthetic landmarks passed reach, stretch, crouch, and missing-person checks.
- [x] Implement Free Dance. Synthetic poses triggered a trail, a ripple, and a bubble burst.
- [x] Implement Follow the Jellyfish. Synthetic poses advanced all three cues after the required hold.
- [x] Reset dance state when a person leaves the frame or the camera stops. Synthetic checks verified recovery and clearing the preview and effects on stop.
- [x] Document the Mac, HDMI TV, camera positioning, and sound setup in the README.
- [ ] Verify real camera permission, live MediaPipe tracking, track release, sound, and full-screen HDMI output on the Mac and Sony TV.
- [ ] Check the original aquarium’s mouse, touch, sound, and hand-camera controls interactively.
- [x] Add a mirrored hand-control mode for a camera facing the player. Synthetic checks verified that it maps the full frame without calibration and preserves the original screen mapping.
- [ ] Verify player-facing hand controls on the Mac webcam with the TV connected.
- [x] Combine aquarium hand controls and dance on one page. Synthetic checks verified that dance receives the shared video, triggers effects and pose rewards, and clears effects when the camera or dance is off.
- [ ] Verify simultaneous hand and body tracking and performance on the Mac webcam and Sony TV.
- [x] Add an optional mirrored live image behind the fish. Synthetic checks verified the shared video source, rendering order, and visibility controls.
- [ ] Verify the live image appearance on the Sony TV.
- [x] Add glowing body landmarks and relax arm-cue framing. Synthetic tracking verified both arm cues without visible legs, depth-aware crouch recognition, mirrored joint placement, and framing feedback.
- [ ] Verify Follow the Jellyfish with live body tracking on the Mac and TV.
