import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://parviscms.org",
  integrations: [
    starlight({
      title: "Parvis CMS",
      description: "Open-source, Cloudflare-native CMS built specifically for Catholic parishes.",
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/fabricasoftworks/parvis",
        },
      ],
      sidebar: [
        {
          label: "Getting Started",
          items: [{ label: "Self-Hosting on Cloudflare", slug: "getting-started/self-hosting" }],
        },
        {
          label: "Architecture",
          items: [{ label: "Overview & Data Model", slug: "architecture/overview" }],
        },
      ],
    }),
  ],
});
