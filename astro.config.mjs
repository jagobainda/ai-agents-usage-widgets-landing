import { defineConfig, fontProviders } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import node from "@astrojs/node";
import sitemap from "@astrojs/sitemap";
import icon from "astro-icon";
import { SITE_URL } from "./src/lib/seo.ts";

const font = (name, cssVariable, weights, fallback) => ({
    provider: fontProviders.fontsource(),
    name,
    cssVariable,
    weights,
    styles: ["normal"],
    subsets: ["latin"],
    fallbacks: [fallback],
});

export default defineConfig({
    site: SITE_URL,
    output: "static",
    adapter: node({
        mode: "standalone",
    }),
    integrations: [
        icon(),
        sitemap({
            filter: page => !page.endsWith("/404/"),
        }),
    ],
    fonts: [
        font("Orbitron", "--font-orbitron", [700, 900], "sans-serif"),
        font("Mr Dafoe", "--font-mr-dafoe", [400], "cursive"),
        font("Rajdhani", "--font-rajdhani", [500, 600], "sans-serif"),
        font("Share Tech Mono", "--font-share-tech-mono", [400], "monospace"),
    ],
    vite: {
        plugins: [tailwindcss()],
    },
});
