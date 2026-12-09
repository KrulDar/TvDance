# Akvariumas

Interaktyvus virtualus akvariumas: žuvys, medūzos ir pūsliažuvės reaguoja į ranką, kurią laikai šalia monitoriaus. Jokių daviklių, tik monitorius, telefonas vietoj kameros ir vienas naršyklės puslapis.

An interactive virtual aquarium: fish, jellyfish and pufferfish react to a hand held next to the monitor. No sensors, just a monitor, a phone used as a camera and a single browser page.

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
