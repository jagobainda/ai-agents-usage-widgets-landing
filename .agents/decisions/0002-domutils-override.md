# domutils override

SVGO 4.1.0, used by Astro and astro-icon, depends on css-select 6.0.0, which requests `domutils` `^3.2.2`. Every
release up to 4.0.2 has denial-of-service advisories rated high, such as GHSA-42h4-gpjh-8xhf. `package.json` overrides
`domutils` to `^4.1.2` inside css-select only.

The override crosses a major version. It was checked by building a page with a local icon whose `<style>` uses a
child selector: SVGO matched it and inlined the colour. Repeat that check when astro-icon, Astro or SVGO is updated.
Remove the override when SVGO depends on a css-select release that requests a patched `domutils`.
