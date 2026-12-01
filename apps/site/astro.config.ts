import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

// Note: Do NOT declare a Cloudflare adapter here.
// Alchemy injects its wrangler-free Cloudflare Workers adapter automatically
// and switches output to "server" when deploying via `alchemy.run.ts`.
export default defineConfig({
  vite: {
    plugins: [tailwindcss()],
  },
});
