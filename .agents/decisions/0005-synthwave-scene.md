# Synthwave wallpaper drawn with code

The page is a Windows desktop whose wallpaper copies one reference picture element by element, without its cars. It is drawn
with code only: no raster image, video or traced file may be a background, a texture or a layer, and a test enforces it. The
copy wins over the synthwave style wherever the two disagree.

Every shape in `src/lib/scenery.ts` and `src/lib/terrain.ts` was placed by hand, in the 648 × 321 units of the
reference, so the numbers are measurements and must not be tidied up. At that ratio and without a taskbar the scene
matches the reference. Elsewhere it keeps its proportions, rests on the taskbar and gains sky, or loses it on very wide
screens. Portrait screens crop the sides until the sun fills 85% of the width, and drop the largest palm, of which only
a leaf tip would show. The stars of the extra sky come from fixed noise, because a repeated star field is easy to
notice.

The sky, sun, mountains and palms are SVG made at build time. Only the terrain moves. The road and the hills are nets: the
rails stay still and the rows slide along them towards the viewer. A row ends its cycle exactly where the next one started,
so the loop has no seam and the outline of the hills never changes. A height function in perspective would be shorter, but it
could not follow the hills of the reference. The build and `src/scripts/scene.ts` share the geometry: the SVG holds the first
row positions for the first paint and for visits without JavaScript, and a 2D canvas between the scenery and the palms
replaces them, so that each frame redraws the rows and nothing else. The canvas uses at most two pixels per CSS pixel.

The road never stops by itself, since the point of the wallpaper is an endless drive. WCAG 2.2.2 then requires a way to
pause it, so `toggleWallpaper` exists for a visible switch in the desktop. The motion also stops while the tab is hidden, and
it starts stopped with reduced motion. `data-wallpaper` on the root element says whether it is `running` or `paused`.

Reading text always sits on a panel. The panel of the introduction has an opacity of 0.90; with reduced transparency it is
opaque, and with more contrast its edges and those of the taskbar are solid ice. The dark band of the chrome title is lighter
than usual because the letters would split at phone sizes. The main button has dark text because white stays below 3.4:1. The
scene is hidden with forced colours. The fonts are served from this domain, so that a visit sends no request to a third party.
