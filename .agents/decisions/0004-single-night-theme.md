# Single night theme

The template splits its colours into light tokens in `:root` and dark ones in `body.dark`. Synthwave is a night scene, so
the site has one theme: the palette lives in `@theme` in `src/styles/global.css`, without a light variant or a selector.
Sizes are in rem and the root font size is never changed, so the text size of the browser is respected and the taskbar and
the windows measure the same pixels as in Windows.
