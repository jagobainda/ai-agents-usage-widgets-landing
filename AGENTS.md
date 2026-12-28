# ai-agents-usage-widgets-landing

Read the [project skill](.claude/skills/astro-implement/SKILL.md) before changing this project.

## No comments

Write no comments in source, templates, styles, tests, scripts or configuration. Remove existing comments when
editing a file. Simplify unclear code. Record non-obvious decisions in short English ADRs under
`.agents/decisions/` and link them below.

## Architecture

- Prerender routes with Astro (`output: "static"`) and the standalone Node adapter. Opt single routes into SSR
  with `export const prerender = false`. Use strict TypeScript.
- Keep `src/pages/` routes thin. Read each page with `getEntry("pages", id)`, render through `BaseLayout` and
  put page composition in `src/components/pages/`.
- Store copy in Content Collections. Validate JSON under `src/content/` with `glob` and Zod from `astro/zod`
  in `src/content.config.ts`. Keep the site URL in `src/lib/seo.ts`.
- Keep Tailwind, the theme tokens and the sizes and colours of the taskbar in `src/styles/global.css`.
- Draw the wallpaper with code only: still scenery in `src/lib/scenery.ts`, traced hills in `src/lib/terrain.ts`, their
  heights in `src/lib/relief.ts`, only for the build and the tests, their movement in `src/lib/landscape.ts` and the
  WebGL painter in `src/scripts/painter.ts` (see 0005).
- Render every page inside `src/components/sections/Desktop.astro`, which adds the wallpaper, the windows, the
  taskbar and its panels (see 0006 and 0007).
- Import one client module per domain from `src/scripts/` in the relevant component's `<script>`. No `main.ts`.

## Commands

Use Node 24 and `npm ci`. Run `npm run dev` locally and `npm run format` to apply Prettier.
Before pushing, run `npm run format:check`, `npm run typecheck`, `npm run build`,
`npm run test:e2e` and `npm audit --audit-level=high`. Use `npm run preview` to inspect the build.

Install Chromium once with `npx playwright install --only-shell chromium`. The tests start the standalone server
on 127.0.0.1 using `E2E_PORT` (default 4387). Keep them independent of copy and domain.

Keep every dependency on its latest compatible version and `npm audit` at 0. Never run `npm audit fix --force`.
Each `overrides` entry and each version held back needs an ADR.

## Decisions

- [0001 · TypeScript held at 6](.agents/decisions/0001-typescript-held-at-6.md)
- [0002 · domutils override](.agents/decisions/0002-domutils-override.md)
- [0003 · css-what override](.agents/decisions/0003-css-what-override.md)
- [0004 · Single night theme](.agents/decisions/0004-single-night-theme.md)
- [0005 · Synthwave wallpaper drawn with code](.agents/decisions/0005-synthwave-scene.md)
- [0006 · Recreated windows](.agents/decisions/0006-recreated-windows.md)
- [0007 · Windows shell with native popovers](.agents/decisions/0007-windows-shell.md)
- [0008 · Title over the sun, script beside it](.agents/decisions/0008-title-composition.md)
