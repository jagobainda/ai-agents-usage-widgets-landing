# ai-agents-usage-widgets-landing

Astro project scaffolded from the `init-astro-project` template.

## Stack

Astro (static + per-route SSR) · Tailwind CSS · TypeScript strict · astro-icon · animejs ·
Content Collections + Zod · `@astrojs/node` (standalone) · `@astrojs/sitemap` · Prettier ·
Playwright + axe · GitHub Actions CI (build / end-to-end / type check / format / audit) · Dependabot.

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

See [AGENTS.md](AGENTS.md) for conventions and [TODO.md](TODO.md) for the remaining setup tasks.
Use the project skill `/astro-implement` whenever you add or modify anything in this codebase.
