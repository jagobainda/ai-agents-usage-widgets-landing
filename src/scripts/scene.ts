import { road, roadInk, roadRows, slidingRows, spread, terrain, TERRAIN_TOP, type Patch } from "../lib/terrain";

const SECONDS_PER_ROW = 0.9;
const MAX_RESOLUTION = 2;

const root = document.documentElement;
const scene = document.querySelector<HTMLElement>("[data-scene]")!;
const view = scene.querySelector("svg")!;
const canvas = scene.querySelector("canvas")!;
const context = canvas.getContext("2d")!;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function inked(gradient: CanvasGradient, ink: Patch["ink"]) {
    for (const { offset, colour } of spread(ink)) gradient.addColorStop(offset, colour);
    return gradient;
}

const patches = terrain.flat().map(patch => ({
    patch,
    ink: inked(context.createLinearGradient(patch.ink[0][0], 0, patch.ink.at(-1)![0], 0), patch.ink),
    clip: patch.clip && new Path2D(patch.clip),
    halo: patch.halo,
}));
const [rowInk, shadeInk] = [roadInk.row, roadInk.shade].map(ink =>
    inked(context.createLinearGradient(0, ink[0][0], 0, ink.at(-1)![0]), ink),
);
const roadClip = new Path2D(road);

let wanted = !reducedMotion.matches;
let phase = 0;
let frame = 0;
let previous = 0;
let pixelRatio = 0;

function stroke(path: Path2D, style: string | CanvasGradient, width: number, opacity: number) {
    context.strokeStyle = style;
    context.lineWidth = width;
    context.globalAlpha = opacity;
    context.stroke(path);
}

function draw() {
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.restore();
    context.lineCap = "round";
    for (const { patch, ink, clip, halo } of patches) {
        context.save();
        if (clip) context.clip(clip);
        for (const { path, opacity } of slidingRows(patch, phase)) {
            const row = new Path2D(path);
            if (halo) {
                stroke(row, ink, 4, opacity * 0.12);
                stroke(row, ink, 2.2, opacity * 0.2);
            }
            stroke(row, ink, 0.85, opacity);
        }
        context.restore();
    }
    context.save();
    context.clip(roadClip);
    context.lineCap = "butt";
    for (const { path, opacity, width } of roadRows(phase)) {
        const row = new Path2D(path);
        stroke(row, shadeInk, width * 2.6, opacity * 0.6);
        stroke(row, rowInk, width, opacity);
    }
    context.restore();
}

function resize() {
    const { left, width } = view.getBoundingClientRect();
    pixelRatio = devicePixelRatio;
    const resolution = Math.min(pixelRatio, MAX_RESOLUTION);
    const scale = (width / view.viewBox.baseVal.width) * resolution;
    canvas.width = Math.round(canvas.clientWidth * resolution);
    canvas.height = Math.round(canvas.clientHeight * resolution);
    context.setTransform(scale, 0, 0, scale, left * resolution, -TERRAIN_TOP * scale);
    draw();
}

function advance(now: number) {
    phase = (phase + (now - previous) / 1000 / SECONDS_PER_ROW) % 1;
    previous = now;
    if (pixelRatio === devicePixelRatio) draw();
    else resize();
    frame = requestAnimationFrame(advance);
}

function update() {
    cancelAnimationFrame(frame);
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

document.addEventListener("visibilitychange", update);
reducedMotion.addEventListener("change", ({ matches }) => matches && toggleWallpaper(false));
new ResizeObserver(resize).observe(canvas);
resize();
update();
