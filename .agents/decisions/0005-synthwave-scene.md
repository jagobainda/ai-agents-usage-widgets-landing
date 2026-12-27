# Synthwave scene with Apple motion

The page is a Windows desktop whose wallpaper is a synthwave sunset, drawn at build time by `src/lib/scenery.ts` as inline
SVG and CSS. The floor uses loose lines instead of the usual plane with `rotateX`, which Chromium painted over the panels.

The exceptions to the style are for legibility. The scanlines and the vignette stay behind the content. The dark band of the
chrome title is lighter than usual because the letters would split at phone sizes. The main button has dark text, 6.1:1 or
more on its gradient, because white stays below 3.4:1. There is no car because the panel covers the road.
Reading text always sits on a panel. The scene is hidden with forced colours.

The panel of the introduction has an opacity of 0.90: the scene still shows through, and the muted note keeps at least 7.9:1
over the brightest colours. With reduced transparency the panel and its buttons are opaque, and with more contrast the edges
of the panel and the taskbar are solid ice. The fonts are Fontsource packages served from this domain, so that a visit sends
no request to a third party.

Synthwave decides how the page looks and Apple Motion how it behaves. The style asks for a floor that moves in a loop, but
WCAG 2.2.2 requires a pause control for automatic motion longer than five seconds, and Apple Motion rejects idle loops. The
ambience therefore runs once: the floor advances for 4.8 s and brakes, the sun breathes for 4 s and the script flashes twice.
Each line moves with `transform` to the place of the next one, and its `linear()` easing keeps the perspective.

The scene and the title are static until `src/scripts/scene.ts` starts the ambience, so nothing moves that the script cannot
pause: it pauses while the tab is hidden and ends for good when reduced motion is on. Every animation starts from the static
state, so the start shows no jump.
