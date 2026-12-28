---
name: astro-implement
description: Implement a feature, page, component or change in THIS Astro project following its structure, conventions and best practices. Invoke as `/astro-implement <what to build>` (e.g. "/astro-implement a contact page with a form"). Use whenever adding or modifying anything in this codebase so the result stays consistent with the established stack and style.
argument-hint: what to implement (page, component, content collection, script, fix...)
---

# astro-implement

Implement whatever is described in the invocation **following this project's conventions**.
Do not introduce new patterns, libraries or styles when an existing one fits. When the request
is ambiguous about scope or behaviour, ask before building.

## Stack (do not deviate without being asked)

- **Astro** with TypeScript in `strict` mode (`astro/tsconfigs/strict`), type-checked by `astro check`
  (`@astrojs/check`).
- **Tailwind CSS** via the `@tailwindcss/vite` plugin (no `tailwind.config.js`; theme lives in CSS).
- **astro-icon** with the SVGs drawn for this site in `src/icons/`: `<Icon name="refresh" />`. No Iconify set is
  installed. Never add Microsoft icons or third-party logos beyond the five in `src/assets/logos/`.
- **CSS transitions and the Web Animations API** for motion, **WebGL 2** for the wallpaper. No animation or 3D library.
- **Fonts** through the `fonts` option of `astro.config.mjs`, served by the site itself. The page makes no third-party
  request.
- **Content Collections + Zod** for any structured/repeated content (`src/content.config.ts`).
- **@astrojs/node** adapter (standalone) for on-demand routes; **@astrojs/sitemap** for the sitemap.
- **Playwright + axe** for end-to-end and accessibility tests against the production build (`tests/e2e/`).

Dependencies stay on their **latest compatible** version: `@latest` unless a peer dependency forbids it
(TypeScript follows the range `@astrojs/check` accepts). `npm audit` stays at 0 through minimal `overrides`,
each verified with a build. Never run `npm audit fix --force`. Every `overrides` entry and every version held
back has an ADR in `.agents/decisions/`; remove both as soon as upstream no longer needs them.

## Rendering: choose static vs SSR per route

`astro.config.mjs` uses `output: "static"` (the `hybrid` output no longer exists), so **every
route is prerendered at build time by default**.
Decide per page:

- **Static (default):** content known at build time (landing, about, docs, blog posts). Do nothing —
  it is already static. Prefer this; it is faster and cheaper.
- **On-demand / SSR:** depends on the request (auth, form POST handling, per-request data, search).
  Add `export const prerender = false;` at the top of that page or endpoint. The node adapter serves it.

Never flip the whole project to `output: "server"` for one dynamic page — opt that single route out instead.

## Project structure (place files accordingly)

```
src/
├── assets/logos/   # the five provider logos
├── components/
│   ├── cards/      # UsagePopup: a widget window
│   ├── sections/   # Desktop, Scene (wallpaper), Taskbar, its panels and menus, Brief (download card)
│   ├── ui/         # base primitives (Button, NewTabLink, Flyout, PopupFrame, Title, Credits)
│   └── pages/      # per-page composition components (PageName.astro)
├── content/        # pages/ (copy of each route), desktop/ (copy of the shell), widgets/ (one JSON per widget)
├── content.config.ts
├── icons/          # local SVGs for astro-icon
├── layouts/        # BaseLayout
├── lib/            # framework-agnostic TS: seo, usage, calendar, and the geometry and shaders of the wallpaper
├── pages/          # routes (.astro / endpoints)
├── scripts/        # client-side TS, one module per domain (windows.ts, taskbar.ts, settings.ts, calendar.ts,
│                   # tooltip.ts, scene.ts, painter.ts). No main.ts: each component imports its module directly.
└── styles/         # global.css (Tailwind import + theme tokens)
tests/e2e/          # Playwright + axe specs, run against the build
.agents/decisions/  # ADRs, linked from AGENTS.md
```

Conventions to mirror:
- Routes in `src/pages/` stay thin: import a `components/pages/*.astro` component and render it.
- Reuse `ui/` primitives instead of re-styling raw elements. Keep components small and focused.
- All pages render through `BaseLayout` so SEO/OG/JSON-LD stay centralised.
- Every page component puts its content inside `sections/Desktop.astro`, which adds the wallpaper, the windows, the
  taskbar and its panels.

## The desktop

Read the ADR of the part you touch before changing it. These rules hold everywhere:

- **Wallpaper** ([0005](../../../.agents/decisions/0005-synthwave-scene.md)): drawn with code only. No image, video or
  base64, not even as a texture: textures come from numbers computed here. The SVG of the build and the first frame of
  the canvas must match, because the SVG is shown without JavaScript, without WebGL 2 and before the canvas starts. Check
  the speed in Firefox and Chrome with a GPU after any change.
- **Windows** ([0006](../../../.agents/decisions/0006-recreated-windows.md)): they copy the real product. Titles, labels,
  colours, thresholds and sizes come from its source, and every deliberate difference is listed in the ADR.
- **Taskbar and panels** ([0007](../../../.agents/decisions/0007-windows-shell.md)): native popovers. Build a new panel on
  `ui/Flyout.astro`. Show only controls that do something.
- **Title** ([0008](../../../.agents/decisions/0008-title-composition.md)): its composition depends on the size of the
  screen.
- Links to GitHub open in a new tab with `ui/NewTabLink.astro`.
- Downloads go to the latest release on GitHub. Show no version number, do not call the GitHub API, and do not claim
  compatibility with concrete Windows versions or affiliation with any provider.

## Component anatomy (`.astro`)

- **Frontmatter (`---`)** is only for: imports, typed props, data fetching and small one-off
  transformations. No complex business logic there — anything reusable or testable (calculations,
  helpers, fetchers) lives in `src/lib/` as plain TS and is imported from the frontmatter.
- **`<script>`**: if the logic is intrinsic to the component (depends on its own DOM /
  data-attributes and is not reused elsewhere), keep it inline. Non-trivial client logic, or logic
  reused by more than one component, lives in a domain module under `src/scripts/` (e.g.
  `windows.ts`, `calendar.ts`) — never centralised in a `main.ts` that imports everything. The
  component's `<script>` imports the specific module it needs directly:
  `import "../../scripts/calendar";`
- **`<style>`** is scoped by default. Use `is:global` only when a style must reach the output of
  child components.
- **Passing frontmatter data to a client `<script>`**: use `data-*` attributes, or a
  JSON `<script>` for large data as `Scene.astro` does, not `define:vars` — `define:vars` forces the
  script into inline mode, so it can no longer use imports/modules.

## Styling (Tailwind)

- `src/styles/global.css` holds `@import "tailwindcss";`, the `@theme` design tokens (colours, fonts), the variables of
  the taskbar and its panels in `:root` with their variants for reduced transparency and more contrast, and a few rules
  for elements of the whole site. No accumulated `@apply` in there. `BaseLayout` imports it from its frontmatter.
- There is a single night theme ([0004](../../../.agents/decisions/0004-single-night-theme.md)): no light variant and no
  theme selector.
- Sizes are in rem and the root font size never changes. The layout must hold with browser text at 200 %.
- Use standard Tailwind utilities whenever one exists; reach for arbitrary values (`[...]`) only
  for genuinely one-off cases.
- Use the utilities of the theme tokens (`bg-night`, `text-ink`). Reference other CSS variables with Tailwind's
  parenthesis shorthand: `border-(--line)`, not `border-[var(--line)]`.
- When a utility is ambiguous about what the variable means (e.g. `text-` is colour *or* size),
  add the type hint: `text-(color:--my-var)` / `text-(length:--my-var)`.
- Class ordering is handled by `prettier-plugin-tailwindcss` — run the formatter.
- Add new tokens to `global.css` rather than hard-coding hex values in components. The colours of the wallpaper stay with its
  drawing code, and the accent of each widget in its JSON.

## TypeScript

- `strict` mode is on (`astro/tsconfigs/strict`); no implicit `any`.
- Every `.astro` component that takes props defines an explicit `interface Props` in its frontmatter.
- Types shared across several components (not just one component's props) go in a dedicated types
  file in `src/lib/`, never duplicated per component.
- Prefer discriminated unions for component variants over several loose booleans:
  `{ kind: "link"; href: string } | { kind: "button"; onClickId: string }` instead of `isLink`/`isButton`.

## Animations

- Use CSS transitions for panels, windows, hover and press feedback. They start from the current position when they are
  interrupted, so no spring is needed. Keep them inside `@media (prefers-reduced-motion: no-preference)`.
- Use `element.animate()` for a movement that a script triggers, as `calendar.ts` and `taskbar.ts` do, and skip it when
  `prefers-reduced-motion` asks for less motion. Read the media query each time an animation starts.
- `scene.ts` is the only loop with `requestAnimationFrame`. It stops while the tab is hidden, starts stopped with reduced
  motion and stops when that preference is turned on. The visitor must always be able to pause it.
- Do not add an animation library.

## Content

When content is data-like or repeated, model it as a Content Collection: add JSON under `src/content/<name>/`,
define the collection with a Zod schema and a loader in `src/content.config.ts`, and read it with
`getCollection` / `getEntry`. Do not hard-code lists that belong in content. Import `z` from
`astro/zod` (the `z` re-exported by `astro:content` is deprecated). Declare every field in the
schema before using it: Zod silently drops undeclared keys, so the build passes and the page
renders empty.

**Page-level copy (title, description, heading, noindex, …) belongs in a `pages`
collection, not in the route's frontmatter.** One JSON per route at
`src/content/pages/<route>.json`, schema-validated by Zod; the page reads it with
`getEntry("pages", "<route>")` and passes the fields straight to `BaseLayout`.
The copy of the taskbar, panels and windows lives in `src/content/desktop/shell.json`, and each widget in
`src/content/widgets/<id>.json`, read with `getEntry("desktop", "shell")` and `getCollection("widgets")`.

## SEO

Centralise structured data and site constants in `src/lib/seo.ts`. Page-level
SEO fields (`title`, `description`, `noindex`, …) come from the route's
`pages` collection entry — see the Content section. `ogImage` / `ogType` /
`jsonLd` are still passed per-page into `BaseLayout`. Keep canonical URLs and
Open Graph consistent.

- The site URL is defined once, as `SITE_URL` in `src/lib/seo.ts`; `astro.config.mjs` imports it as
  `site`. Only `public/robots.txt` repeats the domain, in its `Sitemap:` line.
- `noindex` pages carry `<meta name="robots" content="noindex">` and no canonical, Open Graph or
  Twitter tags.
- Serialise JSON-LD only with `serializeJsonLd` from `src/lib/seo.ts`. Plain `JSON.stringify` inside
  `set:html` lets a `</script>` in the data close the element.
- Link only resources that exist. The favicon and the Open Graph image are in `public/imgs/`.

## Code style (Prettier — already configured)

4-space indent, double quotes, semicolons, `printWidth` 120, `trailingComma: all`, `arrowParens: avoid`,
`endOfLine: lf` (`.gitattributes` forces LF on checkout). Never write comments in code, tests, templates,
styles, scripts or configuration, and remove the ones in any file you edit. If code needs explaining,
simplify it. Record non-obvious decisions in short English ADRs in `.agents/decisions/` and link them from
`AGENTS.md`. Pending work goes in `TODO.md`, not in `TODO` markers.

## Tests

Playwright and axe run against the production build served by the standalone Node server
(`npm run build`, then `npm run test:e2e`). Playwright starts the server itself on 127.0.0.1 and `E2E_PORT`
(default 4387). Install the browser once with `npx playwright install --only-shell chromium`. Specs live in
`tests/e2e/` and must not depend on copy or on the domain, so editing content never breaks them. Cover new
pages with axe and new behaviour with a spec. Shared helpers are in `content.ts` (texts and locators taken from the
collections) and `layout.ts`. Each spec covers one part: `scene`, `windows`, `shell`, `calendar`, `layout`, `site`.

## Definition of done

1. Code follows the structure and conventions above.
2. `npm run format` — apply Prettier (CI runs `format:check`).
3. `npm run typecheck` — 0 errors, warnings and hints.
4. `npm run build`, then `npm run test:e2e` against that build — both must pass.
5. `npm audit` — target 0. Document any low or moderate advisory without a safe fix in an ADR.
   `npm audit --audit-level=high` must pass.
6. Update `TODO.md` if you resolved or introduced a follow-up, and `AGENTS.md` if you added an ADR.
