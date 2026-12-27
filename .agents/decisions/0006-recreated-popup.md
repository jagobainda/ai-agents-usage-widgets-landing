# Recreated popup

The popup and the tray are HTML with example data instead of the GIF of the product, which blurs when scaled, shows four of
the five widgets and is neither accessible nor interactive. Titles, labels, colours and thresholds come from the source of
the product, so `src/lib/usage.ts` must follow `packages/widget-common/src/theme.rs` there.

There are four deliberate differences. The refresh and close buttons are missing because they would do nothing. The window
labels of OpenCode are `#8f8f8f` and the update time is `#9aa0a8` at 12 px, because the original greys do not reach 4.5:1. The
tray shows the name of each tool under its number. The popup is denser below 64 rem, so that every window fits on a phone.

Which popup is open depends only on the checked radio, through `:has()`, so the demo works without JavaScript.
