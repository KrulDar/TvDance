import { defineConfig } from "vite";
export default defineConfig({
  worker: { format: "es" },
  build: {
    rollupOptions: {
      input: {
        controls: "elza.html",
        stage: "tv.html",
        aquarium: "index.html",
        dance: "dance.html",
      },
    },
  },
});
