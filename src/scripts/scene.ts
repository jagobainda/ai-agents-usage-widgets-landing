import { createLandscape } from "../lib/landscape";
import { CYCLE } from "../lib/perspective";
import { createPainter } from "./painter";

const SECONDS_PER_ROW = 0.9;
const MAX_RESOLUTION = 2;

const root = document.documentElement;
const scene = document.querySelector<HTMLElement>("[data-scene]")!;
const view = scene.querySelector("svg")!;
const canvas = scene.querySelector("canvas")!;
const landscape = createLandscape(JSON.parse(scene.querySelector("[data-relief]")!.textContent));
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let wanted = !reducedMotion.matches;
let travelled = 0;
let frame = 0;
let previous = 0;
let pixelRatio = 0;
let painter: ReturnType<typeof createPainter> | undefined;

const draw = () => {
    if (canvas.width) painter?.paint(landscape(travelled), travelled);
};

function resize() {
    const { left, bottom, width } = view.getBoundingClientRect();
    pixelRatio = devicePixelRatio;
    const resolution = Math.min(pixelRatio, MAX_RESOLUTION);
    const { width: viewWidth, height: viewHeight } = view.viewBox.baseVal;
    const scale = (width / viewWidth) * resolution;
    canvas.width = Math.round(canvas.clientWidth * resolution);
    canvas.height = Math.round(canvas.clientHeight * resolution);
    painter?.resize(scale, left * resolution, bottom * resolution - viewHeight * scale);
    draw();
}

function advance(now: number) {
    travelled += (now - previous) / 1000 / SECONDS_PER_ROW;
    if (travelled >= 2 * CYCLE) travelled -= CYCLE;
    previous = now;
    if (pixelRatio === devicePixelRatio) draw();
    else resize();
    frame = requestAnimationFrame(advance);
}

function update() {
    cancelAnimationFrame(frame);
    if (!painter) return void delete root.dataset.wallpaper;
    const running = wanted && !document.hidden;
    root.dataset.wallpaper = running ? "running" : "paused";
    if (!running) return;
    previous = performance.now();
    frame = requestAnimationFrame(advance);
}

export function toggleWallpaper(running = !wanted) {
    wanted = running;
    update();
}

function start() {
    const gl = canvas.getContext("webgl2", { depth: false, antialias: false });
    if (!gl) return;
    painter = createPainter(gl);
    resize();
    update();
}

document.addEventListener("visibilitychange", update);
reducedMotion.addEventListener("change", ({ matches }) => matches && toggleWallpaper(false));
const observer = new ResizeObserver(resize);
[canvas, document.querySelector(".taskbar")!].forEach(box => observer.observe(box));
canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    painter = undefined;
    update();
});
canvas.addEventListener("webglcontextrestored", start);
new PerformanceObserver((_, observer) => {
    observer.disconnect();
    start();
}).observe({ type: "paint", buffered: true });
