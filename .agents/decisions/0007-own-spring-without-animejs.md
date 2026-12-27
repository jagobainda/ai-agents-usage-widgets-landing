# Own spring, without animejs

Choosing a widget is the only interactive motion and it can be interrupted at any point, so it uses the critically damped
spring in `src/lib/spring.ts`, which keeps position and velocity when the target changes. A single value, the position of the
selector measured in icons, moves the indicator and the five popups. Press feedback, fades and the ambience are CSS.

Nothing used animejs, so it was uninstalled, as the template asks.

The popups move less than 1 rem because the side margin of the page is at least 1 rem: they can never cause horizontal
scrolling, whatever the root font size is. When the tray wraps into several rows, a static bar in CSS replaces the
indicator and the popups change without moving. The container query in `Tray.astro` is the only condition: the script asks
whether the indicator is visible.
