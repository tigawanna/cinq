import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

/** Where the site lives. Set VITE_SITE_URL when it gets its own domain. */
const siteUrl = process.env.VITE_SITE_URL || "https://cinq-8ecc6.web.app";

/** Firebase serves `privacy.html` at `/privacy` (cleanUrls in firebase.json). */
const page = (path: string) => ({ path, prerender: { enabled: true, autoSubfolderIndex: false } });

export default defineConfig({
  define: { __SITE_URL__: JSON.stringify(siteUrl) },
  resolve: { tsconfigPaths: true },
  plugins: [
    tailwindcss(),
    tanstackStart({
      // Every page is built to HTML and served as a file. There is no server.
      prerender: {
        enabled: true,
        autoStaticPathsDiscovery: false,
        crawlLinks: false,
        failOnError: true,
      },
      pages: [
        page("/"),
        page("/privacy"),
        page("/terms"),
        page("/data-deletion"),
        // Firebase shows 404.html for every address that has no file.
        { ...page("/404"), sitemap: { exclude: true } },
      ],
      sitemap: { enabled: true, host: siteUrl },
    }),
    viteReact(),
  ],
});
