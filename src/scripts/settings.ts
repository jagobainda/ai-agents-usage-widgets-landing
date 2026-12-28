import { toggleWallpaper } from "./scene";

const root = document.documentElement;
const wallpaperSwitches = document.querySelectorAll<HTMLButtonElement>("[data-wallpaper-switch]");
const scanlines = document.querySelector<HTMLElement>("[data-scanlines-switch]")!;
const brightness = document.querySelector<HTMLInputElement>("[data-brightness]")!;
const DARKEST = 0.8;

function showWallpaperState() {
    const { wallpaper } = root.dataset;
    for (const button of wallpaperSwitches) {
        button.setAttribute("aria-pressed", String(wallpaper === "running"));
        button.disabled = !wallpaper;
    }
}

function dim() {
    const level = brightness.valueAsNumber / 100;
    brightness.style.setProperty("--level", String(level));
    root.style.setProperty("--dim", String((1 - level) * DARKEST));
}

for (const button of wallpaperSwitches) button.addEventListener("click", () => toggleWallpaper());
scanlines.addEventListener("click", () => {
    const on = scanlines.getAttribute("aria-pressed") === "false";
    scanlines.setAttribute("aria-pressed", String(on));
    root.dataset.scanlines = on ? "on" : "off";
});
brightness.addEventListener("input", dim);
new MutationObserver(showWallpaperState).observe(root, { attributeFilter: ["data-wallpaper"] });
showWallpaperState();
dim();
