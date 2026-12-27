# TODO

Pending setup tasks for this fresh template. Delete each line once done.

## Assets (not shipped with the template — create these)

- [ ] `public/imgs/og-image.png` (Open Graph / Twitter card image, 1200×630), then pass its path to `BaseLayout`
      as `ogImage`.

## Configuration

- [ ] Fill in `README.md`.

## Content and code

- [ ] Build the home page in `src/components/pages/IndexPage.astro`.
- [ ] Build the 404 page in `src/components/pages/NotFoundPage.astro`.
- [ ] Define the palette in `src/styles/global.css` (light tokens in `:root`, dark ones in `body.dark`).
- [ ] Add the global chrome (nav, theme toggle, footer...) to `src/layouts/BaseLayout.astro` as the project grows.
- [ ] Uninstall `animejs` if the project ends up without animations that use it.

## Client scripts (when you need them)

There is **no `src/scripts/main.ts` catch-all**. Create a domain module per need
(`src/scripts/animations.ts`, `src/scripts/forms.ts`, ...) and import it from
the component's own `<script>`. See `/astro-implement` for details.

## Icons (when you need them)

`astro-icon` is installed but ships no icon data. For each Iconify set you use,
install its package, e.g. `npm i @iconify-json/bi`, then `<Icon name="bi:github" />`.
Alternatively drop local SVGs into `src/icons/` and use `<Icon name="my-icon" />`.
