import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Pure Vite config — do NOT add @cloudflare/vite-plugin here.
// Alchemy layers its Cloudflare Workers integration automatically via `Cloudflare.Website.Vite`.
export default defineConfig({
  plugins: [tailwindcss(), tanstackStart(), viteReact()],
});
