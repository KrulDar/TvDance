# TvDance / Winter Dance

## Mac camera + HDMI TV remake

The new `elza.html` is a **Mac camera/control window**. `tv.html` is the separate **TV stage**, with live full-body pose retargeting and two delayed followers. The original aquarium remains in `index.html`; the previous Elza page is preserved as `elza-original.html`.

### Run locally

With Node.js installed (Node 24 recommended):

```sh
npm ci
npm run dev -- --port 5177
```

Open http://127.0.0.1:5177/elza.html in Chrome. This remake uses modules and a worker, so serve it locally rather than double-clicking the HTML file. Internet is needed to fetch the tracking runtime/model on first camera use. No account or backend is required by the app.

1. Connect the Mac to the TV by HDMI. In macOS Displays, select **extended display**, not screen mirroring. Keep the Mac open with its camera facing the child.
2. Select **Open TV stage**, drag the new window onto the TV, and select **Fullscreen** there. Keep the camera/control window visible on the Mac.
3. Start the camera. Step back until the whole body, hands and feet fit. Stand upright and select **Calibrate standing pose**. One dancer at a time; recalibrate when changing dancers or moving the camera.
4. Dance. Anatomical left/right is the default: the child's left arm moves the character's left arm. Use the optional mirror mode if preferred. Lower smoothing for faster response; raise it for steadier motion.
5. **Stop camera** releases camera tracks and stops tracking. **Movement demo** tests the stage with synthetic data and is explicitly labeled.

Camera frames are processed locally in a worker. Only pose coordinates and settings are sent between the Mac and TV windows; no camera frames are uploaded or recorded. Selecting a model or background reads the file locally for the current session.

### Artwork status

The uploaded KH3 Elsa GLB now loads automatically with its original textures and a custom skeleton adapter. Anna and Olaf remain engineering preview figures. The default background is professional Frozen palace visual-development art by [James Finch](https://www.jamesfinchart.com/frozen). Anna and Olaf still need detailed rigged assets. Elsa cloth deformation and physical camera accuracy need further visual acceptance. See [asset guide](docs/assets.md), [implementation plan](docs/implementation-plan.md) and [verification status](docs/verification.md).

### Checks

```sh
npm test
npm run build
npm run format:check
# Keep the dev server above running; browser tests use installed Google Chrome.
npm run test:e2e
```

Browser tests use a synthetic camera and synthetic pose replay. They do not establish real-child tracking accuracy, latency, HDMI fullscreen behavior, or production art quality. One webcam cannot perfectly reconstruct occluded limbs, full spins, facial expression, fingers or flowing cloth.

## Original aquarium

Interaktyvus virtualus akvariumas: žuvys, medūzos ir pūsliažuvės reaguoja į ranką, kurią laikai šalia monitoriaus. Jokių daviklių, tik monitorius, telefonas vietoj kameros ir vienas naršyklės puslapis.

An interactive virtual aquarium: fish, jellyfish and pufferfish react to a hand held next to the monitor. No sensors, just a monitor, a phone used as a camera and a single browser page.

## Hand controls with the Mac and TV in front of you

Open the aquarium in Chrome and press **K**. Leave **Į mane / Toward me** selected and choose the Mac's built-in camera. Show it one hand with your fingertips visible, then move your hand to guide the fish. The preview is mirrored, so moving right moves the fish target right. This mode needs no screen calibration.

The original setup below is available under **Į ekraną / Toward screen** when the camera sees the display itself.

## Kaip veikia / How it works

- Telefonas (arba bet kuri internetinė kamera) stovi priešais monitorių ir filmuoja ekraną bei vietą šalia jo.
- Kameros vaizde vieną kartą pele pažymimi 4 ekrano kampai. Iš jų puslapis apskaičiuoja, kurią ekrano vietą atitinka bet kuris kameros vaizdo taškas.
- Ranką atpažįsta MediaPipe HandLandmarker (21 rankos taškas), gestai nustatomi pagal pirštų padėtį.

- A phone (or any webcam) faces the monitor and films the screen and the space around it.
- Once, in the camera view, you click the 4 corners of the screen. From those the page works out which screen position matches any point in the camera image.
- The hand is recognised by MediaPipe HandLandmarker (21 hand points); gestures are derived from finger positions.

## Gestai / Gestures

| Gestas / Gesture | Kas vyksta / What happens |
|---|---|
| 🤌 Suglausti pirštai / pinched fingers | Visi plaukia prie pirštų galiukų ir baksnojasi / everyone swims to the fingertips and pecks |
| 🖐 Ištiestas delnas / open palm | Susirenka į didelę kupetą virš delno / they gather into a big heap above the palm |
| ✊ Kumštis / fist | Išsilaksto / they scatter |

## Paleidimas / Running it

1. Atidaryk `index.html` Chrome naršyklėje ir leisk naudoti kamerą. / Open `index.html` in Chrome and allow camera access.
2. Kameros lange (klavišas K) pažymėk 4 ekrano kampus. / In the camera panel (key K) mark the 4 screen corners.
3. Laikyk ranką šalia monitoriaus. / Hold your hand next to the monitor.

Klavišai / Keys: `F` visas ekranas / fullscreen, `K` kameros langas / camera panel, `I` gestai įjungti-išjungti / gestures on-off, `E` bandymas pele be kameros / mouse test without a camera, `M` garsas / sound, `H` slėpti mygtukus / hide buttons.

Rankos atpažinimo modelis pirmą kartą parsisiunčiamas iš interneto. / The hand-tracking model is downloaded from the internet on first use.

## Kaip tai atsirado / How it was made

Visas kodas parašytas pokalbyje su Claude, autorius pats nerašė nė eilutės. Faile likęs ir ankstesnis, paslėptas bandymas sekti būgnų lazdelę su spalvotomis juostelėmis.

All of the code was written in a conversation with Claude; the author did not write a line himself. The file still contains an earlier, hidden attempt at tracking a drumstick with coloured tape.

## TvDance on the TV

1. Connect the Mac to the TV over HDMI and open the downloaded `index.html` in Chrome. It contains both the aquarium and Dance; the camera models load from the internet when needed.
2. Keep the Mac and TV in front of the dancer. Press **K**, choose **Į mane / Toward me**, and adjust the camera until the dancer fits from head to toe. Press **K** again to hide the preview.
3. Select **Free Dance** for trails, ripples, and bubbles, or **Follow the Jellyfish** to copy three poses. Hand gestures still guide the fish. Blue lights show the body joints the camera can see. Keep both shoulders and hands in view for the arm poses, and step back until your knees and ankles light up for the crouch. Both trackers use the same camera.
4. Press **F** for fullscreen, **M** for sound, or **D** to cycle between dance modes and **Aquarium only**. To turn off the camera, open its panel with **K** and choose **Išjungti kamerą**.

Press **V** or choose **Rodyti save / Show me** to show your mirrored live camera image behind the fish in **Toward me** mode. Press **V** again to hide it. This works with both the aquarium and Dance and uses the same camera as tracking.

The pose model and runtime download from the internet. Camera frames are processed in the browser. If Chrome blocks camera access from a file, serve the folder with `python3 -m http.server 3000 --bind localhost` and open `http://localhost:3000` in Chrome.

## Previous Elza prototype

The previous single-screen prototype is preserved in `elza-original.html`. Use `elza.html` through the local server for the new separate Mac/TV experience.
