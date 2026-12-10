import { test, expect } from "@playwright/test";
import { demoLandmarks } from "../../src/pose.js";
test("two independent windows, delayed dance transport, reload and stop", async ({
  page,
  context,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/elza.html");
  const opened = context.waitForEvent("page");
  await page.getByRole("button", { name: "Open TV stage" }).click();
  const tv = await opened;
  tv.on("pageerror", (e) => errors.push(e.message));
  await tv.waitForLoadState();
  await expect(tv.locator("#stage")).toHaveAttribute("data-elsa", "kh3-elsa", {
    timeout: 30000,
  });
  await expect(page.locator("#tv-status")).toContainText("TV stage connected.");
  expect(await tv.locator("video").count()).toBe(0);
  expect(await page.locator("#stage").count()).toBe(0);
  await page.getByRole("button", { name: "Start movement demo" }).click();
  await expect(tv.locator("#stage")).toHaveAttribute("data-mode", "demo");
  await expect(tv.locator("#stage-status")).toContainText("camera off");
  await page.screenshot({
    path: "test-results/mac-controls.png",
    fullPage: true,
  });
  await tv.screenshot({ path: "test-results/tv-stage.png" });
  await tv.reload();
  await expect(tv.locator("#stage")).toHaveAttribute("data-mode", "demo");
  await page.getByRole("button", { name: "Stop movement demo" }).click();
  await expect(tv.locator("#stage")).toHaveAttribute("data-mode", "idle");
  await expect(tv.locator("#stage-status")).toContainText("Demo stopped");
  await page.close();
  await expect(tv.locator("#stage-status")).toContainText("disconnected");
  expect(errors).toEqual([]);
});
test("denied camera is recoverable and no stream remains", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
  });
  await page.goto("/elza.html");
  await page.getByRole("button", { name: "Start camera", exact: true }).click();
  await expect(page.locator("#tracking-status")).toContainText(
    "permission was denied",
  );
  await expect(page.locator("#start")).toHaveText("Start camera");
  expect(await page.locator("video").evaluate((v) => v.srcObject)).toBe(null);
});
test("real worker and model load with synthetic camera; stopping releases tracks", async ({
  page,
}) => {
  test.setTimeout(150000);
  await page.goto("/elza.html");
  await page.getByRole("button", { name: "Start camera", exact: true }).click();
  await expect(page.locator("#camera-badge")).toHaveText(/READY|LOST/, {
    timeout: 120000,
  });
  await page.locator("video").evaluate((v) => {
    window.testTracks = v.srcObject.getTracks();
  });
  await page.getByRole("button", { name: "Stop camera", exact: true }).click();
  expect(
    await page.evaluate(() =>
      window.testTracks.every((t) => t.readyState === "ended"),
    ),
  ).toBe(true);
  await expect(page.locator("#camera-badge")).toHaveText("OFF");
});
test("late camera permission cannot revive a cancelled session", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (c) => {
      const s = await real(c);
      window.testTracks = s.getTracks();
      await new Promise((r) => setTimeout(r, 700));
      return s;
    };
  });
  await page.goto("/elza.html");
  await page.locator("#start").click();
  await expect(page.locator("#start")).toHaveText("Cancel camera");
  await page.locator("#start").click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.testTracks?.every((t) => t.readyState === "ended"),
      ),
    )
    .toBe(true);
  await expect(page.locator("#camera-badge")).toHaveText("OFF");
});
test("replayed camera poses calibrate, pause on occlusion or extra people, and recover", async ({
  page,
  context,
}) => {
  await page.addInitScript(
    (fixture) => {
      window.replayState = "valid";
      window.Worker = class {
        postMessage(message) {
          if (message.type === "init")
            setTimeout(() => this.onmessage?.({ data: { type: "ready" } }), 0);
          if (message.type === "frame") {
            message.bitmap.close();
            const sample = structuredClone(fixture);
            if (window.replayState === "occluded")
              sample.image[15].visibility = 0.1;
            const image =
              window.replayState === "multiple"
                ? [sample.image, sample.image]
                : [sample.image];
            setTimeout(
              () =>
                this.onmessage?.({
                  data: {
                    type: "result",
                    image,
                    world: [sample.world],
                    inference: 8,
                  },
                }),
              0,
            );
          }
        }
        terminate() {
          this.onmessage = null;
        }
      };
    },
    demoLandmarks(-Math.PI / 0.8),
  );
  await page.goto("/elza.html");
  const opened = context.waitForEvent("page");
  await page.locator("#open-tv").click();
  const tv = await opened;
  await page.locator("#start").click();
  await expect(page.locator("#calibrate")).toBeEnabled();
  await page.locator("#calibrate").click();
  await expect(tv.locator("#stage")).toHaveAttribute("data-mode", "live");
  await page.evaluate(() => {
    window.replayState = "occluded";
  });
  await expect(page.locator("#tracking-status")).toContainText("Step back");
  await expect(tv.locator("#stage")).toHaveAttribute("data-mode", "idle");
  await page.evaluate(() => {
    window.replayState = "multiple";
  });
  await expect(page.locator("#tracking-status")).toContainText("One dancer");
  await page.evaluate(() => {
    window.replayState = "valid";
  });
  await expect(tv.locator("#stage")).toHaveAttribute("data-mode", "live");
  await page.locator("#start").click();
  await expect(tv.locator("#stage")).toHaveAttribute("data-mode", "idle");
});
test("local assets report invalid GLB and successfully replace background", async ({
  page,
  context,
}) => {
  await page.goto("/elza.html");
  const opened = context.waitForEvent("page");
  await page.locator("#open-tv").click();
  const tv = await opened;
  await expect(page.locator("#tv-status")).toContainText("TV stage connected.");
  await expect(tv.locator("#stage")).toHaveAttribute("data-elsa", "kh3-elsa", {
    timeout: 30000,
  });
  await page.locator("summary").click();
  await page.locator("#character-file").setInputFiles({
    name: "invalid.glb",
    mimeType: "model/gltf-binary",
    buffer: Buffer.from("not a model"),
  });
  await expect(page.locator("#asset-status")).toContainText("binary .glb");
  await page
    .locator("#background-file")
    .setInputFiles("public/assets/ice-palace-concept.jpg");
  await expect(page.locator("#asset-status")).toContainText(
    "background: loaded locally",
  );
  await expect(tv.locator("#stage")).toHaveAttribute(
    "data-background",
    "custom",
  );
  await tv.reload();
  await expect(tv.locator("#stage")).toHaveAttribute(
    "data-background",
    "custom",
  );
});

test("uploaded KH3 skeleton follows both sides across a movement sequence", async ({
  page,
}) => {
  await page.goto("/elza.html");
  const result = await page.evaluate(async () => {
    const { loadCharacter, disposeModel } = await import("/src/model.js");
    const { demoLandmarks, mapPose, calibrationFor } =
      await import("/src/pose.js");
    const { Vector3 } =
      await import("/node_modules/three/build/three.module.js");
    const buffer = await (
      await fetch("/kh3_elsa_frozen_with_bonerig.glb")
    ).arrayBuffer();
    const character = await loadCharacter(buffer);
    const base = demoLandmarks(0);
    const calibration = calibrationFor(base.image, base.world);
    let minimumDot = 1;
    for (let t = 0; t < 8; t += 0.25) {
      const sample = demoLandmarks(t);
      const pose = mapPose(sample.image, sample.world, calibration);
      character.update(pose);
      for (const [a, b] of [
        ["ls", "le"],
        ["le", "lw"],
        ["rs", "re"],
        ["re", "rw"],
        ["lh", "lk"],
        ["lk", "la"],
        ["rh", "rk"],
        ["rk", "ra"],
      ]) {
        const actual = character.bones[b]
          .getWorldPosition(new Vector3())
          .sub(character.bones[a].getWorldPosition(new Vector3()))
          .normalize();
        const desired = new Vector3(...pose[b])
          .sub(new Vector3(...pose[a]))
          .normalize();
        minimumDot = Math.min(minimumDot, actual.dot(desired));
      }
    }
    const kind = character.kind;
    disposeModel(character.root);
    return { kind, minimumDot };
  });
  expect(result.kind).toBe("kh3-elsa");
  expect(result.minimumDot).toBeGreaterThan(0.999);
});
