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
        note: z.string().optional(),
        popupTitle: z.string().optional(),
        ogImageAlt: z.string().optional(),
        demo: z
            .object({
                trayLegend: z.string(),
                usedSuffix: z.string(),
                exampleLabel: z.string(),
                clock: z.string(),
            })
            .optional(),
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

const widgets = defineCollection({
    loader: glob({ pattern: "**/*.json", base: "./src/content/widgets" }),
    schema: ({ image }) =>
        z.object({
            order: z.number().int(),
            name: z.string(),
            popupTitle: z.string(),
            accent: z.string(),
            labelColor: z.string().optional(),
            logo: image(),
            needs: z.string(),
            windows: z
                .array(z.object({ label: z.string(), percent: z.number().min(0).max(100), resets: z.string() }))
                .nonempty(),
            details: z.array(z.string()),
            updated: z.string(),
        }),
});

export const collections = { pages, widgets };
