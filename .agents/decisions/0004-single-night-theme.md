# Single night theme

The template splits its colours into light tokens in `:root` and dark ones in `body.dark`. Synthwave is a night scene, so
the site has one theme: the palette lives in `@theme` in `src/styles/global.css`, without a light variant or a selector.
`global.css` also defines two variants, `desktop-lg` and `desktop-xl`, that enlarge the root font size on big screens. They
use percentages so that the browser's text size is respected.
