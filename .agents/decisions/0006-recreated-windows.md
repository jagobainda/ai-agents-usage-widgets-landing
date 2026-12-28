# Recreated windows

The windows of the widgets are HTML with example data instead of the GIF of the product, which blurs when scaled, shows four
of the five widgets and is neither accessible nor interactive. Titles, labels, colours, thresholds, tooltips and the menu
come from the source of the product, so `src/lib/usage.ts` and `src/content/widgets/` must follow `packages/widget-common/src`
there. Sizes come from the frames of the GIF: a window is 382 px wide, a card is 107 px high and the next one starts 10 px
below. A window grows from 0.9 when it opens and shrinks to 0.93 when it closes.

There are five deliberate differences:

- The window labels and the icon number of OpenCode are `#8f8f8f` and the update time is `#9aa0a8`, because the original
  greys do not reach 4.5:1. Every size is the original one: the time is 8 pt, 10.67 px.
- The cross and the refresh arrow are SVGs drawn for this site: the product uses font glyphs that other systems lack.
- The buttons act on click instead of on press, so that a press can still be cancelled.
- A press on an icon always opens its window. The countdowns go down with the real time and the percentages stay.
- The Win32 menu keeps its geometry with the colours of the site.

`src/scripts/windows.ts` keeps the windows in an array whose order is the stacking order; the last visible one is the active
one. A window dragged by its title bar can leave the screen, except for 96 px that keep it reachable. When the desktop
changes size, moved windows go back inside completely. Below 48 rem windows are not
dragged: each one is centred between the card and the taskbar with CSS anchor positioning, and a window that does not fit
there grows upwards over the card, so that its title bar stays on the screen. At any size, a window taller than the screen keeps
its frame and its title bar whole and scrolls only the content, which becomes a tab stop with the name of the window while it
overflows. The content keeps its width when the scrollbar appears, so the cards never move.
