# Character assets and sources

## Visual target

The user's supplied reference comes from https://www.reddit.com/r/Frozen/comments/frvyx4/this_is_my_texturing_test_with_kh3_elsa_3d_model/ . Its author identifies the model as Kingdom Hearts III Elsa and describes custom Cinema 4D/Corona materials and issues with the game skeleton. The screenshot contains no usable mesh, textures, skin weights, or skeleton.

Candidate rigged model: https://sketchfab.com/3d-models/kh3-elsa-frozen-with-bonerig-aedb470ebc844090ad432c3025a110f3 by elsafrozenaninationfans2013. The listing reports 48.8k triangles and CC Attribution; the original character/game belong to their respective creators. The user supplied `kh3_elsa_frozen_with_bonerig.glb` in Git commit `ffd4537`. It is bundled and loads automatically. Its embedded metadata identifies this source and CC-BY-4.0 attribution. The file contains embedded textures and a skinned game skeleton; `src/model.js` maps its inspected node indices because some bone names are corrupted.

## Local model loading

On the Mac controls, expand **Character models & background**, choose Elsa/Anna/Olaf, and choose a self-contained `.glb` under 60 MB. The file is read locally and passed to the TV window. It is not uploaded. Keep controls open; refreshing the controls loses selected assets. Reloading only the TV window recovers assets from the open controls.

The current generic adapter supports skinned humanoids with these bone names (case-insensitive, optional `mixamorig:` prefix):

| Joint      | Supported names                                          |
| ---------- | -------------------------------------------------------- |
| Pelvis     | Hips / Pelvis                                            |
| Neck/head  | Neck / Head                                              |
| Upper arms | LeftArm / LeftUpperArm; RightArm / RightUpperArm         |
| Forearms   | LeftForeArm / LeftLowerArm; RightForeArm / RightLowerArm |
| Hands      | LeftHand / RightHand                                     |
| Thighs     | LeftUpLeg / LeftUpperLeg; RightUpLeg / RightUpperLeg     |
| Shins      | LeftLeg / LeftLowerLeg; RightLeg / RightLowerLeg         |
| Feet       | LeftFoot / RightFoot                                     |

It also recognizes `upperarm_l`, `lowerarm_l`, `hand_l`, `thigh_l`, `calf_l`, `foot_l` and right equivalents. Export in the intended rest pose with embedded textures. External texture URLs are rejected. Draco/KTX compressed assets and custom game bone names need a conversion/adapter before use. A static GLB or screenshot is rejected rather than falsely appearing to track. This adapter does not auto-rig a mesh.

For a new game rig, map its actual bones in `src/model.js`, then verify shoulders/elbows, torso/hips, knees/ankles and cape/dress deformations. The model retains its own proportions, so production foot planting and cloth may need asset-specific adjustments. The procedural test figures in `src/characters.js` remain available until replacements load successfully.

## Background

- Default: `public/assets/ice-palace-concept.jpg`, **2500 × 1278**. Professional Frozen palace visual-development artwork by James Finch, from https://www.jamesfinchart.com/frozen . The original visible artist signature is retained. This is concept artwork, not a film screenshot.
- Additional researched film still: IMDb's Frozen ice palace image at https://www.imdb.com/title/tt2294629/mediaviewer/rm778222849/ . The available original was only 1100 × 600; not selected as the high-resolution default.
- Choose a JPEG, PNG, or WebP under 15 MB and at most 4096 × 4096 to replace the background locally. The stage uses centered cover cropping without stretching.

The user-supplied Elsa model is bundled; Anna and Olaf remain preview figures. Sources and visual-production acceptance are tracked in `implementation-plan.md` and `verification.md`.
