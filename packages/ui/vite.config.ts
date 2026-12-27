import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

/** The first versions with `light-dark()`. For older ones, the build would replace it by variables for each element. */
const CSS_TARGET = ["chrome123", "edge123", "firefox120", "safari17.5", "ios17.5"];

// Ladle reads this file.
export default defineConfig({ build: { cssTarget: CSS_TARGET }, plugins: [tailwindcss()] });
