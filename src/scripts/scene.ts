import type { Stop } from "../lib/terrain";
import { CYCLE, landscape, road, roadInk, roadRows, tones, type StandingPalm, type Strip } from "../lib/landscape";
import { CROWN_REACH, mountains, palmCrown, palms, palmStyles, terrainGlow, type Ink } from "../lib/scenery";

const SECONDS_PER_ROW = 0.9;
const MAX_RESOLUTION = 2;
const SKY = 5000;

const root = document.documentElement;
const scene = document.querySelector<HTMLElement>("[data-scene]")!;
const view = scene.querySelector("svg")!;
const canvas = scene.querySelector("canvas")!;
const context = canvas.getContext("2d")!;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function withStops(gradient: CanvasGradient, stops: Stop[]) {
    const from = stops[0][0];
    const length = stops.at(-1)![0] - from;
    for (const [position, colour, opacity = 1] of stops) {
        const alpha = Math.round(opacity * 255)
            .toString(16)
            .padStart(2, "0");
        gradient.addColorStop((position - from) / length, colour + alpha);
    }
    return gradient;
}

const across = (stops: Stop[]) => withStops(context.createLinearGradient(stops[0][0], 0, stops.at(-1)![0], 0), stops);
const down = (ink: Ink) =>
    typeof ink === "string" ? ink : withStops(context.createLinearGradient(0, ink[0][0], 0, ink.at(-1)![0]), ink);

const inks = tones.map(side => side.map(({ ink, fill }) => ({ ink: across(ink), fill: across(fill) })));
const [surfaceInk, rowInk, shadeInk] = [roadInk.surface, roadInk.row, roadInk.shade].map(down);
const roadShape = new Path2D(road);
const frontHill = new Path2D(mountains.find(({ name }) => name === "front")!.body);
const aroundFrontHill = new Path2D();
aroundFrontHill.rect(-SKY, -SKY, 2 * SKY, 2 * SKY);
aroundFrontHill.addPath(frontHill);
const palmShapes = palms.map(({ outline, size, crown: [x, y, radius] }) => ({
    outline: new Path2D(outline),
    body: down(palmStyles[size].body),
    crown: withStops(context.createRadialGradient(x, y, 0, x, y, radius * CROWN_REACH), palmCrown),
    lines: palmStyles[size].lines.map(line => ({ ...line, ink: down(line.ink) })),
}));

let wanted = !reducedMotion.matches;
let travelled = 0;
let frame = 0;
let previous = 0;
let pixelRatio = 0;

function stroke(path: Path2D, ink: string | CanvasGradient, width: number, opacity: number) {
    context.strokeStyle = ink;
    context.lineWidth = width;
    context.globalAlpha = opacity;
    context.stroke(path);
}

function trace(path: Path2D, points: [number, number][]) {
    points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
}

function drawRoad() {
    context.save();
    context.clip(roadShape);
    context.globalAlpha = 1;
    context.fillStyle = surfaceInk;
    context.fill(roadShape);
    for (const { y, from, to, opacity, width } of roadRows(travelled)) {
        if (!opacity) continue;
        const row = new Path2D();
        trace(row, [
            [from, y],
            [to, y],
        ]);
        stroke(row, shadeInk, width * 2.4, opacity * 0.85);
        stroke(row, rowInk, width, opacity);
    }
    context.restore();
}

function drawStrip({ side, line, nearer, rails, tone, haze, lineOpacity, railOpacity, crest }: Strip) {
    const { ink, fill } = inks[side][tone];
    const ground = new Path2D();
    trace(ground, [...line, ...nearer.toReversed().map(([x, y]): [number, number] => [x, y + 0.6])]);
    context.globalAlpha = 1;
    if (haze < 1) {
        context.globalCompositeOperation = "destination-out";
        context.fill(ground);
        context.globalCompositeOperation = "source-over";
    }
    context.globalAlpha = haze;
    context.fillStyle = fill;
    context.fill(ground);
    const row = new Path2D();
    trace(row, line);
    const sides = new Path2D();
    rails.forEach((shown, i) => shown && trace(sides, [line[i], nearer[i]]));
    for (const { width, opacity } of terrainGlow) {
        stroke(sides, ink, width, opacity * railOpacity * haze);
        if (lineOpacity) stroke(row, ink, width, opacity * lineOpacity * haze);
    }
    if (crest) stroke(row, ink, 1.1, 0.85 * haze);
}

function drawPalm({ palm, scale, x, y }: StandingPalm, light: number) {
    const { outline, body, crown, lines } = palmShapes[palm];
    const [centreX, centreY, radius] = palms[palm].crown;
    const reach = radius * CROWN_REACH;
    const thickness = scale ** -0.35;
    context.save();
    context.transform(scale, 0, 0, scale, x, y);
    context.globalAlpha = light;
    context.fillStyle = body;
    context.fill(outline);
    lines.forEach(({ ink, width, opacity, shift: [right, below] }, i) => {
        if (i === lines.length - 3) {
            context.globalAlpha = palmStyles[palms[palm].size].crown * light;
            context.fillStyle = crown;
            context.fillRect(centreX - reach, centreY - reach, 2 * reach, 2 * reach);
        }
        context.save();
        context.translate(right * thickness, below * thickness);
        stroke(outline, ink, width * thickness, opacity * light);
        context.restore();
    });
    context.restore();
}

function within(shape: Path2D, paint: () => void) {
    context.save();
    context.clip(shape, "evenodd");
    paint();
    context.restore();
}

const drawItem = (item: Strip | StandingPalm) => ("line" in item ? drawStrip(item) : drawPalm(item, item.haze));

function draw() {
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.restore();
    const { beyond, ahead } = landscape(travelled);
    within(aroundFrontHill, () => beyond.forEach(drawItem));
    within(frontHill, () =>
        beyond.forEach(item => "palm" in item && item.clear > 0 && drawPalm(item, item.haze * item.clear)),
    );
    drawRoad();
    ahead.forEach(drawItem);
}

function resize() {
    const { left, bottom, width } = view.getBoundingClientRect();
    pixelRatio = devicePixelRatio;
    const resolution = Math.min(pixelRatio, MAX_RESOLUTION);
    const { width: viewWidth, height: viewHeight } = view.viewBox.baseVal;
    const scale = (width / viewWidth) * resolution;
    canvas.width = Math.round(canvas.clientWidth * resolution);
    canvas.height = Math.round(canvas.clientHeight * resolution);
    context.setTransform(scale, 0, 0, scale, left * resolution, bottom * resolution - viewHeight * scale);
    context.lineCap = "round";
    context.lineJoin = "round";
    draw();
}

function advance(now: number) {
    travelled = (travelled + (now - previous) / 1000 / SECONDS_PER_ROW) % CYCLE;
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
