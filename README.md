# AI Agents Usage Widgets — website

The landing page of AI Agents Usage Widgets, five Windows tray widgets that show how much of your Claude Code, OpenAI
Codex, OpenCode Go, Kimi Code and Google Antigravity usage is spent and when it resets.

**Website:** [ai-usage-widgets.jagoba.dev](https://ai-usage-widgets.jagoba.dev) · **Product:**
[jagobainda/ai-agents-usage-widgets](https://github.com/jagobainda/ai-agents-usage-widgets)

<p>
    <img src="docs/screenshots/desktop.png" alt="Landing page on a 1440×900 desktop: a synthwave sunset with a Windows taskbar and an open usage popup" width="76%" />
    <img src="docs/screenshots/mobile.png" alt="The same landing page on a 390×844 phone" width="22%" />
</p>

The page is a Windows desktop on a single screen. The tray at the bottom chooses which widget is open, with example data,
and it also works with the keyboard and without JavaScript.

## Stack

Astro (static, with the standalone `@astrojs/node` server) · Tailwind CSS · TypeScript strict · Content Collections + Zod ·
astro-icon · `@astrojs/sitemap` · Prettier · Playwright + axe · GitHub Actions CI (build / end-to-end / type check / format /
audit) · Dependabot.

The synthwave wallpaper is drawn with code: SVG generated at build time and a small canvas for the moving road. The tray
moves with a small spring that can be interrupted at any point, and all motion respects reduced motion.

## Development

Use Node.js 24 with npm.

```sh
npm ci
npm run dev
```

## Checks

```sh
npx playwright install --only-shell chromium
npm run format:check
npm run typecheck
npm run build
npm run test:e2e
npm audit --audit-level=high
```

Playwright starts the built site on port 4387. Set `E2E_PORT` to use another free port.
Run `npm run format` to apply Prettier and `npm run preview` to inspect the build manually.
In production the Node build runs under PM2 with `ecosystem.config.cjs`.

See [AGENTS.md](AGENTS.md) for conventions and [TODO.md](TODO.md) for the remaining tasks.
Use the project skill `/astro-implement` whenever you add or modify anything in this codebase.

---

This is an unofficial project, not affiliated with Anthropic, OpenAI, OpenCode, Moonshot AI or Google.
