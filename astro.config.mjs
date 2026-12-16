// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import icon from "astro-icon";
import node from "@astrojs/node";
import sitemap from "@astrojs/sitemap";

// https://astro.build/config
export default defineConfig({
  output: "server",
  adapter: node({
    mode: "standalone",
  }),
  site: "https://www.elsalvadordelmundo.org",
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [icon(), sitemap({
    // Rutas ocultas / privadas fuera del sitemap
    filter: (page) => !/\/(admin|estadisticas-vaticano)(\/|$)/.test(new URL(page).pathname),
  })],
});