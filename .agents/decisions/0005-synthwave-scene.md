# Synthwave wallpaper drawn with code

The page is a Windows desktop whose wallpaper copies one reference picture element by element, without its cars. It is drawn
with code only: no raster image, video or traced file may be a background, a texture or a layer, and a test enforces it. The
copy wins over the synthwave style wherever the two disagree.

Every shape in `src/lib/scenery.ts` and `src/lib/terrain.ts` was placed by hand, in the 648 × 321 units of the
reference, so the numbers are measurements and must not be tidied up. At that ratio and without a taskbar the first
frame matches the reference. Elsewhere it keeps its proportions, rests on the taskbar and gains sky, or loses it on very
wide screens. Portrait screens crop the sides until the sun fills 89% of the width, which leaves out the two nearest
palms and their glow. The stars of the extra sky come from fixed noise, because a repeated star field is easy to notice.

The sky, sun, mountains and front hill are SVG made at build time and never move. The road, the hills and the palms are
one world that comes towards the viewer. Rows that slide over a fixed outline were tried first and looked wrong, because
hills that keep their outline do not seem to come closer. `src/lib/landscape.ts` gives each traced row of the hills a
depth, measured in rows of the road from the vanishing point, and turns its points into world coordinates. Each frame
takes the same distance from every depth and projects the points again, so the first frame is the traced drawing itself.
The world repeats every 56 rows, about 50 seconds. The rows between the nearest traced hill and the next cycle, and the
points hidden behind another hill or beyond the edges, were filled in with smooth values. Beyond the crest of the
road the ground sinks, so that new hills and palms rise from behind it instead of fading in. Rows of the near hills would
crowd together in the distance, so two of every three fade in as they come closer.

Each palm belongs to one depth. It grows from the vanishing point as a flat shape, which keeps its outline, and leaves by
its side. Its lines thicken more slowly than the shape, so that near palms stay fine.

`src/scripts/scene.ts` paints everything that moves in one 2D canvas, from back to front, and the fill of each row hides
what is behind. A blur per frame was too slow, so the glow is a stack of strokes that adds up to a blurred line. The build
draws the first frame as SVG from the same data, for the first paint and for visits without JavaScript, and the page
hides it when the canvas starts. The canvas uses at most two pixels per CSS pixel.

The road never stops by itself, since the point of the wallpaper is an endless drive. WCAG 2.2.2 then requires a way to
pause it, so `toggleWallpaper` exists for a visible switch in the desktop. The motion also stops while the tab is hidden, and
it starts stopped with reduced motion. `data-wallpaper` on the root element says whether it is `running` or `paused`.

Reading text always sits on a panel. The panel of the introduction has an opacity of 0.90; with reduced transparency it is
opaque, and with more contrast its edges and those of the taskbar are solid ice. The dark band of the chrome title is lighter
than usual because the letters would split at phone sizes. The main button has dark text because white stays below 3.4:1. The
scene is hidden with forced colours. The fonts are served from this domain, so that a visit sends no request to a third party.
