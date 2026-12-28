# Synthwave wallpaper drawn with code

The page is a Windows desktop whose wallpaper copies one reference picture element by element, without its cars. It is drawn
with code only: no raster image, video or traced file may be a background, a texture or a layer, and a test enforces it. The
copy wins over the synthwave style wherever the two disagree.

Every shape in `src/lib/scenery.ts` and `src/lib/terrain.ts` was placed by hand, in the 648 × 321 units of the
reference, so the numbers are measurements and must not be tidied up. At that ratio and without a taskbar the first
frame matches the reference. Elsewhere it keeps its proportions, rests on the taskbar and gains sky, or loses it on very
wide screens. Portrait screens crop the sides until the sun fills 89% of the width, which leaves out the two nearest
palms and their glow. The stars of the extra sky come from fixed noise, because a repeated star field is easy to notice.

The shapes of the sky have soft lower edges, because the palms and hills that cover them in the first frame move away.

The sky, sun, mountains and front hill are SVG made at build time and never move. The road, the hills and the palms are
one world that comes towards the viewer. Rows that slide over a fixed outline were tried first and looked wrong, because
hills that keep their outline do not seem to come closer. Ground that sinks beyond the horizon was tried next: hills
swelled and palms rose out of the floor. So `src/lib/landscape.ts` uses pure perspective and nothing else. Each point of
the world has a depth measured in rows of the road, and each frame takes the same distance from every depth and projects
it again with `src/lib/perspective.ts`. Every point leaves the vanishing point in a straight line, and the first frame is
the traced drawing itself. The world repeats every 90 rows, 81 seconds.

The ground is one height field per side, because separate traced patches folded over each other when they moved. The
mesh of the reference is a regular grid in perspective, so `terrain.ts` stores only its rails, as points of the picture,
and the depth of its rows. `src/lib/relief.ts` turns them into heights during the build: a thin elastic plate passes
through the traced points, follows a floor and a few round hills elsewhere, and stays below the crests that must hide it
in the first frame. A height field cannot fold. The page receives the heights as data and never solves the plate.

Ground is always opaque. New ground comes out behind nearer hills at a fixed far limit, in the dark violet of the
mountains: ground that faded in as a whole looked like glass. Its mesh is there from the start, dimmer in the distance,
because a crest without lines looked empty. Only two of every three rows fade in later, because they would crowd together far
away. Lines are thinner beyond the middle distance for the same reason. The mountains continue below the hills that cover
them at first, because those hills move away.

A few rows are the bright crests of the reference. Their light is a gradient tied to the columns of the row in
`terrain.ts`, so it travels with the ground. The palms beside them stand just behind the crest, which covers their foot.

The front hill never moves, so a trunk that passed over it seemed to slide, and one that faded in over it looked like glass.
It hides everything that is still behind the end of the road, and no palm crosses it: each palm in `grove` stands far enough
from the road to be beside the hill when it reaches that point. The palms of the first frame keep their traced place, two of
them over the hill, and leave after one pass. From then on `grove` alone repeats, so the first lap is the only one that starts
with the traced palms, and every later lap joins the next without a seam.

A palm that faded in for many seconds showed the sun through its leaves. Now each palm of `grove` has an opaque dark silhouette
under its lights: the silhouette fades in within one row, far away and over the mountains, and the lights take longer to come
on. Six of them appear at depth 110. The other four would already be nearer than that in the first frame, so they wait until
depth 80. The traced palms have no silhouette, because the reference shows a little sky through them.

Each palm belongs to one depth. It grows from the vanishing point as a flat shape, which keeps its outline, and leaves by
its side. Its lines thicken more slowly than the shape, so that near palms stay fine. `grove` has ten palms, four more than the
reference, so that both sides always show one, also on a phone.

`src/scripts/painter.ts` paints everything that moves in one WebGL canvas, from back to front, and the fill of each row
hides what is behind. A 2D canvas was tried first. Its hundreds of wide strokes per frame ran at 3 frames per second in Firefox,
and the hills alone or the palms alone took longer than a frame, so neither merging strokes nor copying palms was enough. A blur per frame was
too slow as well: the glow is a stack of lines that adds up to a blurred one. The hills and the road are triangles written
each frame. Each palm is one rectangle: `src/lib/distance.ts` measures once how far each point is from its outline, and the
shader turns that distance into the fill, the glow and the lines, so they stay sharp at any size.

Textures are allowed only when this code computes their numbers: the distances and the gradients of `src/lib/palette.ts`.
The test rejects a texture that comes from an image, a video, a bitmap or another canvas.

The canvas does not ask the browser to smooth edges, because some graphics cards left dashes along thin lines. The shader smooths
them. The canvas uses at most two pixels per CSS pixel and starts after the first paint, so as not to delay it. The build
draws the first frame as SVG from the same data, for that paint and for visits without JavaScript, and the page hides it
when the canvas starts. The SVG comes back if the graphics context is lost and stays, still, in browsers without WebGL 2.

The road never stops by itself, since the point of the wallpaper is an endless drive. WCAG 2.2.2 then requires a way to
pause it, so quick settings and the panel of hidden icons have a switch. The motion also stops while the tab is hidden, and
it starts stopped with reduced motion, where the switch can still start it. `data-wallpaper` on the root element says whether it
is `running` or `paused`; without it there is no canvas and the switches are disabled.

Reading text always sits on a panel. The panel of the introduction has an opacity of 0.90; with reduced transparency it is
opaque, and with more contrast its edges and those of the taskbar are solid ice. The dark band of the chrome title is lighter
than usual because the letters would split at phone sizes. The main button has dark text because white stays below 3.4:1. The
scene is hidden with forced colours. The fonts are served from this domain, so that a visit sends no request to a third party.
