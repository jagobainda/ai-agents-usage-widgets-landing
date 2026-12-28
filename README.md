# AI Agents Usage Widgets — website

The landing page of AI Agents Usage Widgets, five Windows tray widgets that show how much of your Claude Code, OpenAI
Codex, OpenCode Go, Kimi Code and Google Antigravity usage is spent and when it resets.

**Website:** [ai-usage-widgets.jagoba.dev](https://ai-usage-widgets.jagoba.dev) · **Product:**
[jagobainda/ai-agents-usage-widgets](https://github.com/jagobainda/ai-agents-usage-widgets)

<p>
    <img src="docs/screenshots/desktop.png" alt="Landing page on a 1440×900 screen: a Windows desktop with a synthwave wallpaper, a taskbar and an open usage window" width="76%" />
    <img src="docs/screenshots/mobile.png" alt="The same landing page on a 390×844 phone" width="22%" />
</p>

The page is a Windows desktop on a single screen, with the widgets in its tray:

- **Widgets.** The five windows copy the ones of the product, with example data. Several can be open at once. They can be
  dragged, refreshed and closed with the cross or Escape. Each icon has the tooltip and the menu of the product, and the
  Start menu brings back a widget after `Quit`.
- **Desktop.** Start, the calendar, quick settings and the hidden icons open like in Windows 11. The clock shows the time of
  the visitor, and every control does something.
- **Wallpaper.** A synthwave landscape drawn only with code, without images or videos. The road, the hills and the palms come
  closer without end. Quick settings can stop it, hide its scan lines and dim it. It also stops in a hidden tab and starts
  stopped with reduced motion.
- **Everywhere.** On phones the taskbar is compact and the windows open centred. Everything but dragging works with the
  keyboard. Without JavaScript, the still wallpaper, the first window and the links remain.

## Stack

Astro (static, with the standalone `@astrojs/node` server) · Tailwind CSS · TypeScript strict · Content Collections + Zod ·
astro-icon · `@astrojs/sitemap` · Prettier · Playwright + axe · GitHub Actions CI (build / end-to-end / type check / format /
audit) · Dependabot.

The sky, the sun and the mountains are SVG made at build time, and a 2D canvas draws everything that moves. The panels are
native popovers and their motion is CSS, so the page needs no animation or 3D library.

| Folder                                     | Contents                                            |
| ------------------------------------------ | --------------------------------------------------- |
| [`src/content/`](src/content/)             | Copy of the pages, the desktop and the widgets      |
| [`src/components/`](src/components/)       | Pages, sections of the desktop, windows and buttons |
| [`src/lib/`](src/lib/)                     | Drawing of the wallpaper, calendar, texts and SEO   |
| [`src/scripts/`](src/scripts/)             | Behaviour in the browser, one module per domain     |
| [`tests/e2e/`](tests/e2e/)                 | Playwright and axe tests against the build          |
| [`.agents/decisions/`](.agents/decisions/) | Decisions and their reasons                         |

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

This is an unofficial project, not affiliated with Microsoft, Anthropic, OpenAI, OpenCode, Moonshot AI or Google.
