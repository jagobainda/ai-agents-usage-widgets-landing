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
hills that keep their outline do not seem to come closer. Ground that sinks beyond the horizon was tried next: hills
swelled and palms rose out of the floor. So `src/lib/landscape.ts` uses pure perspective and nothing else. Each traced
point becomes a point of the world, at a depth measured in rows of the road, and each frame takes the same distance from
every depth and projects it again. Every point leaves the vanishing point in a straight line, and the first frame is the
traced drawing itself. A test follows points and palms to keep it so. The world repeats every 90 rows, 81 seconds.

New hills and palms start small and far away, behind the front hill, and a haze clears as they come closer. Palms also
come out in front of the front hill little by little before they reach the edge of the road. Rows of the near hills would
crowd together in the distance, so two of every three fade in as they come closer.

The tracing only holds the ground that the first frame shows. The rest comes from a floor and a few round hills listed
in `terrain.ts`, joined smoothly to the traced points. Ground that the first frame must not show is lowered until the
nearer crests cover it, and the lowering spreads over the neighbours to avoid steps. Four more palms than the reference
has wait beyond the haze, so that both sides always show one, also on a phone. The mountains continue below the hills
that cover them at first, because those hills move away.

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
