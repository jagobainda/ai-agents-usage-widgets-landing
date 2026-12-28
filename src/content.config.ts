import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const pages = defineCollection({
    loader: glob({ pattern: "**/*.json", base: "./src/content/pages" }),
    schema: z.object({
        title: z.string(),
        description: z.string(),
        heading: z.array(z.string()).nonempty(),
        script: z.string(),
        lead: z.string(),
        actions: z.array(z.object({ label: z.string(), href: z.string() })).nonempty(),
        popupTitle: z.string().optional(),
        ogImageAlt: z.string().optional(),
        credits: z
            .object({
                prefix: z.string(),
                label: z.string(),
                href: z.url(),
                legal: z.string(),
            })
            .optional(),
        noindex: z.boolean().default(false),
    }),
});

const desktop = defineCollection({
    loader: glob({ pattern: "**/*.json", base: "./src/content/desktop" }),
    schema: z.object({
        taskbar: z.string(),
        newTab: z.string(),
        start: z.object({
            label: z.string(),
            pinned: z.string(),
            recommended: z.string(),
            links: z.array(z.object({ icon: z.string(), label: z.string(), detail: z.string() })),
        }),
        hiddenIcons: z.string(),
        quickSettings: z.object({
            label: z.string(),
            wallpaper: z.string(),
            scanlines: z.string(),
            brightness: z.string(),
        }),
        notifications: z.object({
            label: z.string(),
            title: z.string(),
            empty: z.string(),
            calendar: z.string(),
            collapse: z.string(),
            previous: z.string(),
            next: z.string(),
        }),
        window: z.object({ refresh: z.string(), close: z.string() }),
        menu: z.object({ details: z.string(), refresh: z.string(), quit: z.string() }),
    }),
});

const widgets = defineCollection({
    loader: glob({ pattern: "**/*.json", base: "./src/content/widgets" }),
    schema: ({ image }) =>
        z.object({
            order: z.number().int(),
            name: z.string(),
            tooltipName: z.string(),
            popupTitle: z.string(),
            accent: z.string(),
            accentHover: z.string(),
            labelColor: z.string().optional(),
            logo: image(),
            logoScale: z.number().default(1),
            windows: z
                .array(
                    z.object({
                        label: z.string(),
                        shortLabel: z.string(),
                        percent: z.number().min(0).max(100),
                        resetsIn: z.number().int().positive(),
                    }),
                )
                .nonempty(),
            details: z.array(z.string()),
            updated: z.string(),
        }),
});

export const collections = { pages, desktop, widgets };
