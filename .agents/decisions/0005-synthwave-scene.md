# Synthwave scene

The page is a Windows desktop whose wallpaper is a synthwave sunset, drawn at build time by `src/lib/scenery.ts` as inline
SVG and CSS. The floor uses loose lines instead of the usual plane with `rotateX`, which Chromium painted over the panels.

The exceptions to the style are for legibility. The scanlines and the vignette stay behind the content. The dark band of the
chrome title is lighter than usual because the letters would split at phone sizes. The main button has dark text, 6.1:1 or
more on its gradient, because white stays below 3.4:1. There is no car because the panel covers the road.
Reading text always sits on a panel. The scene is hidden with forced colours.
