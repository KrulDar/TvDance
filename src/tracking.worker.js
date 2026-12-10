import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
let model;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === "init") {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm",
        true,
      );
      const options = {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numPoses: 2,
        minPoseDetectionConfidence: 0.6,
        minPosePresenceConfidence: 0.6,
        minTrackingConfidence: 0.6,
      };
      try {
        model = await PoseLandmarker.createFromOptions(vision, options);
      } catch {
        options.baseOptions.delegate = "CPU";
        model = await PoseLandmarker.createFromOptions(vision, options);
      }
      self.postMessage({ type: "ready" });
    } else if (data.type === "frame" && model) {
      const start = performance.now();
      try {
        const result = model.detectForVideo(data.bitmap, data.time);
        self.postMessage({
          type: "result",
          image: result.landmarks,
          world: result.worldLandmarks,
          inference: performance.now() - start,
        });
      } finally {
        data.bitmap.close();
      }
    }
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : "Tracking failed",
    });
  }
};
