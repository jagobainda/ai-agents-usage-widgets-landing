# Windows shell with native popovers

The taskbar and its panels recreate Windows 11 with the palette of the wallpaper and icons drawn for this site. Only what
works is shown: there is no search, no Wi-Fi list and no volume slider. Every control either opens something, follows a link
or changes the wallpaper.

- Panels are `popover="auto"` elements opened with `popovertarget`, so the browser closes them with Escape or a press outside
  and returns the focus. The menu of an icon is `popover="manual"` and closes when it loses the focus, because the browser
  would dismiss an automatic one when the finger of the long press that opened it is lifted.
- A panel slides out from behind the taskbar. `Flyout.astro` clips with `overflow: clip` on the popover and moves an inner
  element: `clip-path` or `opacity` on an ancestor would turn off the blurred background of the panel.
- Opening lasts 250 ms and closing 167 ms, with the curves of the system. CSS transitions start from the current position when
  they are interrupted, so neither a spring nor animejs is needed. Reduced motion removes them.
- The clock and the first day of the week follow the region of the browser. The text of the calendar is in English, as the
  rest of the page.
- Without JavaScript, `@media (scripting: none)` hides every button that would do nothing. The first window and the links
  stay.
- On phones the bar keeps Start, the icons, quick settings and the clock. Quick settings must stay because the switch that
  stops the wallpaper is there. The credits move to the card.
