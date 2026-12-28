import { expect, test, type Page } from "@playwright/test";
import shell from "../../src/content/desktop/shell.json" with { type: "json" };
import { createLandscape, roadRows } from "../../src/lib/landscape";
import { CYCLE, HORIZON, ROW, VANISHING_POINT } from "../../src/lib/perspective";
import { relief } from "../../src/lib/relief";
import { grove, mountains, palms, SCENE } from "../../src/lib/scenery";
import { setTextSize } from "./layout";

const PATHS = ["/", "/this-page-does-not-exist"];
const RASTER_FILE = /\.(avif|bmp|gif|jpe?g|png|webp|mp4|webm|ogv|mov)\b/i;
const RASTER_SOURCE = /data:(image|video)|createImageBitmap|createPattern|drawImage|new Image\b/i;

const NEAREST = 9;
const PALM_LEAN = 1.5;
const SECONDS_PER_ROW = 0.9;
const landscape = createLandscape(relief);
const frontHill = mountains.find(({ name }) => name === "front")!.crest;
const phases = (step: number) => Array.from({ length: Math.round(CYCLE / step) }, (_, i) => i * step);
const twoLaps = (step: number) => phases(step).flatMap(travelled => [travelled, travelled + CYCLE]);
const heightAt = (line: [number, number][], x: number) => {
    const next = line.findIndex((point, i) => i && (point[0] - x) * (line[i - 1][0] - x) <= 0);
    if (next < 0) return Infinity;
    const [[fromX, fromY], [toX, toY]] = [line[next - 1], line[next]];
    return fromY + ((toY - fromY) * (x - fromX)) / (toX - fromX || 1);
};
const corners = (outline: string) => outline.match(/-?[\d.]+ -?[\d.]+/g)!.map(pair => pair.split(" ").map(Number));
const itemsAt = (travelled: number) => {
    const { beyond, ahead } = landscape(travelled);
    return [...beyond, ...ahead];
};
const hillsAt = (travelled: number) => itemsAt(travelled).flatMap(item => ("line" in item ? [item] : []));
const palmsAt = (travelled: number) =>
    itemsAt(travelled).flatMap(item => {
        if ("line" in item) return [];
        const place = ([x, y]: number[]) => [item.x + x * item.scale, item.y + y * item.scale];
        const { root, crown, outline } = palms[item.palm];
        return [{ ...item, root: place(root), crown: place(crown), outline: corners(outline).map(place) }];
    });
const laps = (depth: number) => Math.abs(depth / CYCLE - Math.round(depth / CYCLE));
const tiltsOf = (side: number, depth: number) => relief[side].rows.find(row => laps(row.depth - depth) < 1e-6)?.tilt;
const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const nearer = (point: number[], growth: number) =>
    VANISHING_POINT.map((centre, axis) => centre + (point[axis] - centre) * growth);
const inView = ([x, y]: number[]) => x >= 0 && x <= SCENE.width && y >= 0 && y <= SCENE.height;

const wallpaper = (page: Page) => page.locator("html");
const drawing = (page: Page) =>
    page.locator(".scene canvas").evaluate(canvas => (canvas as HTMLCanvasElement).toDataURL());
const drawingAfter = (page: Page, frames: number) =>
    page.evaluate(async frames => {
        for (let i = 0; i < frames; i++) await new Promise(requestAnimationFrame);
        return document.querySelector<HTMLCanvasElement>(".scene canvas")!.toDataURL();
    }, frames);

async function expectMoving(page: Page) {
    await expect(wallpaper(page)).toHaveAttribute("data-wallpaper", "running");
    const before = await drawing(page);
    await expect.poll(() => drawing(page)).not.toBe(before);
}

async function expectStill(page: Page) {
    await expect(wallpaper(page)).toHaveAttribute("data-wallpaper", "paused");
    const before = await drawing(page);
    expect(await drawingAfter(page, 10)).toBe(before);
}

async function setHidden(page: Page, hidden: boolean) {
    await page.evaluate(hidden => {
        Object.defineProperty(document, "hidden", { value: hidden, configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
}

for (const path of PATHS) {
    test(`the wallpaper of ${path} is drawn with code only`, async ({ page, request }) => {
        const fetched: string[] = [];
        const code: string[] = [];
        page.on("request", sent => {
            if (["document", "script", "stylesheet"].includes(sent.resourceType())) code.push(sent.url());
            if (["image", "media"].includes(sent.resourceType()) || RASTER_FILE.test(sent.url()))
                fetched.push(new URL(sent.url()).pathname);
        });
        await page.addInitScript(() => {
            const { prototype } = CanvasRenderingContext2D;
            for (const method of ["drawImage", "createPattern", "putImageData"] as const)
                prototype[method] = () => {
                    document.documentElement.dataset.raster = method;
                    throw new Error(method);
                };
        });
        await page.goto(path, { waitUntil: "networkidle" });
        await expectMoving(page);
        await expect(wallpaper(page)).not.toHaveAttribute("data-raster");

        const scene = page.locator(".scene");
        await expect(scene.locator("img, picture, video, image, feImage, object, embed, iframe")).toHaveCount(0);
        expect(await scene.evaluate(element => element.outerHTML)).not.toMatch(RASTER_SOURCE);
        const styled = await scene.evaluate(element =>
            [
                ...document.querySelectorAll("html, body, main, [data-desktop], .dim"),
                element,
                ...element.querySelectorAll("*"),
            ].flatMap(node =>
                [undefined, "::before", "::after"].flatMap(pseudo => {
                    const style = getComputedStyle(node, pseudo);
                    return [style.backgroundImage, style.maskImage, style.borderImageSource, style.content];
                }),
            ),
        );
        expect(styled.filter(value => /url\((?!"#)/.test(value))).toEqual([]);

        const sources = await Promise.all(code.map(async url => (await request.get(url)).text()));
        expect(sources.some(source => source.includes("requestAnimationFrame"))).toBe(true);
        for (const source of sources) expect(source).not.toMatch(RASTER_SOURCE);
        expect(fetched.filter(url => !url.startsWith("/imgs/favicon/") && !url.endsWith(".svg"))).toEqual([]);
    });
}

test("the road keeps advancing and stops while the tab is hidden", async ({ page }) => {
    await page.goto("/");
    await expectMoving(page);
    await setHidden(page, true);
    await expectStill(page);
    await setHidden(page, false);
    await expectMoving(page);
});

test("the outline of the hills changes as the road advances", () => {
    const outline = (travelled: number) => {
        const lines = hillsAt(travelled).map(({ line }) => line);
        return [30, 60, 90, 560, 590, 620].map(x => Math.min(...lines.map(line => heightAt(line, x))));
    };
    const outlines = phases(CYCLE / 8).map(outline);
    outlines.forEach((heights, i) => {
        const next = outlines[(i + 1) % outlines.length];
        expect(Math.max(...heights.map((height, column) => Math.abs(height - next[column])))).toBeGreaterThan(5);
    });
    outlines[0].forEach((_, column) => {
        const heights = outlines.map(outline => outline[column]);
        expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(20);
    });
});

test("the hills advance with the rows of the road", () => {
    const road = (travelled: number) => roadRows(travelled).map(({ y }) => 1 / (y - VANISHING_POINT[1]) / ROW);
    const hills = (travelled: number) => hillsAt(travelled).map(({ depth }) => depth);
    const strays = [road, hills].flatMap(depthsAt =>
        [0, 7.9, 41.3].flatMap(start =>
            [0.2, 0.5, 1.3].flatMap(rows =>
                depthsAt(start)
                    .filter(depth => depth > NEAREST + 5 && depth < CYCLE && Math.abs(depth - HORIZON) > 0.01)
                    .map(depth => Math.min(...depthsAt(start + rows).map(later => Math.abs(depth - rows - later)))),
            ),
        ),
    );
    expect(strays.length).toBeGreaterThan(500);
    expect(Math.max(...strays)).toBeLessThan(0.02);
});

test("every hill and palm comes straight from the vanishing point and grows as it comes closer", () => {
    const strays: number[] = [];
    const follow = (point: number[], depth: number, rows: number, later: number[][]) => {
        const place = nearer(point, depth / (depth - rows));
        if (depth - rows > NEAREST + 3 && inView(place))
            strays.push(Math.min(...later.map(other => distance(other, place))));
    };
    for (const start of phases(CYCLE / 15)) {
        const hills = hillsAt(start).flatMap(strip => {
            const tilts = tiltsOf(strip.side, start + strip.depth);
            return tilts ? [{ ...strip, tilts }] : [];
        });
        for (const rows of [0.3, 1, 4, 12]) {
            const later = hillsAt(start + rows);
            for (const { side, depth, line, tilts } of hills) {
                const strip = later.find(other => other.side === side && Math.abs(depth - rows - other.depth) < 1e-6);
                line.forEach((node, i) => inView(node) && follow(node, depth + tilts[i], rows, strip?.line ?? []));
            }
            const palms = palmsAt(start + rows);
            for (const { root, crown, depth } of palmsAt(start)) {
                follow(
                    root,
                    depth + PALM_LEAN,
                    rows,
                    palms.map(palm => palm.root),
                );
                follow(
                    crown,
                    depth + PALM_LEAN,
                    rows,
                    palms.map(palm => palm.crown),
                );
            }
        }
    }
    expect(strays.length).toBeGreaterThan(5000);
    expect(strays.reduce((most, stray) => Math.max(most, stray), 0)).toBeLessThan(0.01);
});

test("each palm appears far away inside the haze and leaves by its side", () => {
    const step = 0.05;
    const [arrivals, exits]: [number[], boolean[]] = [[], []];
    let before = palmsAt(0);
    for (let travelled = step; travelled < 2 * CYCLE; travelled += step) {
        const now = palmsAt(travelled);
        const find = (list: typeof now, palm: number, depth: number) =>
            list.some(other => other.palm === palm && Math.abs(other.depth - depth) < 0.001);
        for (const { palm, depth, root, outline } of before) {
            if (find(now, palm, depth - step)) continue;
            exits.push(outline.every(([x]) => (root[0] < VANISHING_POINT[0] ? x < 0 : x > SCENE.width)));
        }
        for (const { palm, depth, presence } of now) if (!find(before, palm, depth + step)) arrivals.push(presence);
        before = now;
    }
    expect(exits.length).toBeGreaterThanOrEqual(palms.length + grove.length);
    expect(exits).not.toContain(false);
    expect(arrivals.length).toBe(2 * grove.length);
    expect(Math.max(...arrivals)).toBeLessThan(0.06);
});

test("a palm is see-through for less than a second, while it is far away", () => {
    const step = 0.1;
    const seeThrough = new Map<string, number>();
    for (const travelled of twoLaps(step))
        for (const { palm, depth, presence } of palmsAt(travelled)) {
            if (presence === 1) continue;
            expect(depth).toBeGreaterThan(HORIZON + 20);
            const key = `${palm} ${Math.round(depth + travelled)}`;
            seeThrough.set(key, (seeThrough.get(key) ?? 0) + step);
        }
    expect(seeThrough.size).toBeGreaterThanOrEqual(grove.length);
    expect(Math.max(...seeThrough.values()) * SECONDS_PER_ROW).toBeLessThan(1);
});

test("the light of the crests is there from the first frame and travels with the ground", () => {
    const lit = (travelled: number) => hillsAt(travelled).filter(({ crest }) => crest.length);
    const first = lit(0);
    for (const side of [0, 1]) {
        const lights = first.filter(strip => strip.side === side).flatMap(({ crest }) => crest);
        expect(Math.max(...lights.map(([, , light]) => light!))).toBeGreaterThan(0.8);
    }
    for (const rows of [0.4, 1.3, 2.9])
        for (const { side, depth, line, crest } of first) {
            const later = lit(rows).find(strip => strip.side === side && Math.abs(depth - rows - strip.depth) < 1e-6)!;
            const tilts = tiltsOf(side, depth)!;
            crest.forEach(([x], i) => {
                const node = line.findIndex(([nodeX]) => nodeX === x);
                const at = depth + tilts[node];
                const [expected] = nearer(line[node], at / (at - rows));
                expect(later.crest[i][0]).toBeCloseTo(expected, 6);
            });
        }
});

test("palms and hill lines only clear as they come closer", () => {
    for (const travelled of phases(CYCLE / 9)) {
        const clarity = hillsAt(travelled)
            .sort((a, b) => b.depth - a.depth)
            .map(({ railOpacity }) => railOpacity);
        expect(clarity.every((value, i) => !i || value >= clarity[i - 1])).toBe(true);
        expect(clarity.at(-1)).toBe(1);
        for (const { palm, depth, presence, clarity } of palmsAt(travelled)) {
            if (depth < HORIZON) expect([presence, clarity]).toEqual([1, 1]);
            const later = palmsAt(travelled + 1).find(
                other => other.palm === palm && Math.abs(depth - 1 - other.depth) < 0.001,
            );
            if (!later) continue;
            expect(later.presence).toBeGreaterThanOrEqual(presence);
            expect(later.clarity).toBeGreaterThanOrEqual(clarity);
        }
    }
});

test("the mesh of the hills reaches their outline from the moment they appear", () => {
    const farthest = phases(0.1).map(travelled => hillsAt(travelled)[0]);
    expect(Math.min(...farthest.flatMap(({ rowOpacity, railOpacity }) => [rowOpacity, railOpacity]))).toBeGreaterThan(
        0.3,
    );
});

test("a palm stands beside the front hill when it comes out from behind it", () => {
    const passing = twoLaps(0.1).flatMap(travelled =>
        palmsAt(travelled).filter(({ depth }) => depth <= HORIZON && depth > HORIZON - 0.3),
    );
    expect(new Set(passing.map(({ palm }) => palm)).size).toBe(palms.length);
    expect(
        Math.max(...passing.flatMap(({ outline }) => outline.map(([x, y]) => y - heightAt(frontHill, x)))),
    ).toBeLessThan(0.7);
});

test("every lap repeats the road of the first frame", () => {
    const rowsAt = (travelled: number) => roadRows(travelled).map(({ y }) => y);
    rowsAt(CYCLE).forEach((y, i) => expect(y).toBeCloseTo(rowsAt(0)[i], 6));
});

test("the hills never fold nor break into sharp corners", () => {
    let folds = 0;
    const corners: number[] = [];
    for (const travelled of phases(0.5))
        for (const { line, nearer } of hillsAt(travelled)) {
            const reach = ([x]: number[]) => Math.abs(x - VANISHING_POINT[0]);
            line.forEach((node, i) => {
                if (!inView(node)) return;
                if (i && reach(node) <= reach(line[i - 1])) folds++;
                if (reach(nearer[i]) < reach(node)) folds++;
                const [before, after] = [line[i - 1], line[i + 1]];
                if (!before || !after || Math.min(distance(before, node), distance(node, after)) < 3) return;
                const [into, out] = [
                    [before, node],
                    [node, after],
                ].map(([from, to]) => Math.atan2(to[1] - from[1], to[0] - from[0]));
                const turn = Math.abs(out - into);
                corners.push((Math.min(turn, 2 * Math.PI - turn) * 180) / Math.PI);
            });
        }
    expect(folds).toBe(0);
    expect(corners.length).toBeGreaterThan(100000);
    expect(corners.reduce((sharpest, turn) => Math.max(sharpest, turn), 0)).toBeLessThan(95);
});

test("each palm stands on its hill", () => {
    const gaps = twoLaps(1.7).flatMap(travelled =>
        palmsAt(travelled)
            .filter(({ root, depth }) => inView(root) && depth < CYCLE)
            .map(({ root, depth }) => {
                const base = depth + PALM_LEAN;
                const [ground] = hillsAt(travelled)
                    .filter(({ side }) => side === Number(root[0] > VANISHING_POINT[0]))
                    .sort((a, b) => Math.abs(a.depth - base) - Math.abs(b.depth - base));
                return (Math.abs(heightAt(ground.line, root[0]) - root[1]) * base) / 100;
            }),
    );
    expect(gaps.length).toBeGreaterThan(100);
    expect(Math.max(...gaps)).toBeLessThan(2.5);
});

test("both sides always show a palm, on wide and on narrow screens", () => {
    for (const halfWidth of [324, 165]) {
        const bare = twoLaps(1).filter(travelled => {
            const sides = palmsAt(travelled)
                .map(({ clarity, crown }) => ({ clarity, across: crown[0] - VANISHING_POINT[0] }))
                .filter(({ clarity, across }) => clarity > 0.35 && Math.abs(across) < halfWidth);
            return new Set(sides.map(({ across }) => across < 0)).size < 2;
        });
        expect(bare).toEqual([]);
    }
});

test.describe("frame by frame", () => {
    const tick = (page: Page, milliseconds: number) =>
        page.evaluate(detail => window.dispatchEvent(new CustomEvent("tick", { detail })), milliseconds);

    test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => {
            let now = 0;
            let waiting: FrameRequestCallback[] = [];
            performance.now = () => now;
            window.requestAnimationFrame = callback => waiting.push(callback);
            window.addEventListener("tick", event => {
                now += (event as CustomEvent<number>).detail;
                const callbacks = waiting;
                waiting = [];
                callbacks.forEach(callback => callback(now));
            });
        });
    });

    test("the landscape has no seam between one cycle and the next", async ({ page }) => {
        await page.goto("/");
        await expect(wallpaper(page)).toHaveAttribute("data-wallpaper", "running");
        const [cycle, instant] = [CYCLE * SECONDS_PER_ROW * 1000, 0.01];
        await tick(page, cycle);
        const start = await page.locator(".scene canvas").evaluateHandle((canvas: HTMLCanvasElement) => {
            const ink = () => canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
            return { ink, first: ink() };
        });
        const changeAfter = async (milliseconds: number) => {
            await tick(page, milliseconds);
            return start.evaluate(
                ({ ink, first }) => ink().reduce((sum, value, i) => sum + Math.abs(value - first[i]), 0) / first.length,
            );
        };
        expect(await changeAfter(cycle / 2)).toBeGreaterThan(10);
        expect(await changeAfter(cycle / 2 - instant)).toBeLessThan(0.1);
        expect(await changeAfter(2 * instant)).toBeLessThan(0.1);
    });

    test("the crest under the right palm shines on the screen while it moves", async ({ page }) => {
        await page.goto("/");
        await expect(wallpaper(page)).toHaveAttribute("data-wallpaper", "running");
        let shown = 0;
        for (const travelled of [0.01, 1.5, 3]) {
            await tick(page, (travelled - shown) * SECONDS_PER_ROW * 1000);
            shown = travelled;
            const { line, crest } = hillsAt(travelled)
                .filter(({ side, crest }) => side && crest.length)
                .at(-1)!;
            const at = line.find(([x]) => x === crest[2][0])!;
            const green = await page.locator(".scene canvas").evaluate((canvas: HTMLCanvasElement, [x, y]) => {
                const context = canvas.getContext("2d")!;
                const { a, d, e, f } = context.getTransform();
                return context.getImageData(Math.round(a * x + e), Math.round(d * y + f), 1, 1).data[1];
            }, at);
            expect(green).toBeGreaterThan(190);
        }
    });

    test("the hills hide what is behind them from the moment they appear", async ({ page }) => {
        await page.addInitScript(() => {
            const { prototype } = CanvasRenderingContext2D;
            const { fill, restore, transform } = prototype;
            const counted = window as unknown as { hills: number; seeThrough: number };
            [counted.hills, counted.seeThrough] = [0, 0];
            let palm = false;
            prototype.transform = function (...matrix) {
                palm = true;
                transform.apply(this, matrix);
            };
            prototype.fill = function (...shape) {
                if (!palm) counted[this.globalAlpha === 1 ? "hills" : "seeThrough"]++;
                fill.apply(this, shape as [Path2D]);
            };
            prototype.restore = function () {
                palm = false;
                restore.apply(this);
            };
        });
        await page.goto("/");
        await expect(wallpaper(page)).toHaveAttribute("data-wallpaper", "running");
        for (let i = 0; i < 30; i++) await tick(page, (CYCLE * SECONDS_PER_ROW * 1000) / 30);
        const [hills, seeThrough] = await page.evaluate(() => {
            const counted = window as unknown as { hills: number; seeThrough: number };
            return [counted.hills, counted.seeThrough];
        });
        expect(hills).toBeGreaterThan(1000);
        expect(seeThrough).toBe(0);
    });
});

test("the road starts still with reduced motion and stops when it is turned on", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expectStill(page);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await expectMoving(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expectStill(page);
});

test("the first frame matches the drawing shown without JavaScript", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expectStill(page);
    await page.addStyleTag({ content: "body * { visibility: hidden } .scene, .scene * { visibility: visible }" });
    const live = await page.screenshot();
    await wallpaper(page).evaluate(root => delete root.dataset.wallpaper);
    await page.addStyleTag({ content: ".scene canvas { display: none }" });
    const still = await page.screenshot();
    const difference = await page.evaluate(
        async pictures => {
            const [a, b] = await Promise.all(
                pictures.map(async picture => {
                    const image = new Image();
                    image.src = `data:image/png;base64,${picture}`;
                    await image.decode();
                    const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
                    canvas.drawImage(image, 0, 0);
                    return canvas.getImageData(0, 0, image.width, image.height).data;
                }),
            );
            return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
        },
        [live, still].map(picture => picture.toString("base64")),
    );
    expect(difference).toBeLessThan(0.9);
});

test("the visitor can start and stop the wallpaper with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expectStill(page);
    await page.getByRole("button", { name: shell.quickSettings.label }).click();
    const wallpaperSwitch = page.getByRole("button", { name: shell.quickSettings.wallpaper });
    await wallpaperSwitch.click();
    await expectMoving(page);
    await wallpaperSwitch.click();
    await expectStill(page);
});

test("the road stays aligned with the scenery at any size and pixel ratio", async ({ page }) => {
    await page.goto("/");
    const session = await page.context().newCDPSession(page);
    for (const [width, height, ratio] of [
        [1280, 720, 1],
        [1280, 720, 1.5],
        [390, 844, 3],
        [2560, 1080, 1],
    ]) {
        await session.send("Emulation.setDeviceMetricsOverride", {
            width,
            height,
            deviceScaleFactor: ratio,
            mobile: false,
        });
        await expect
            .poll(() =>
                page.locator(".scene").evaluate(scene => {
                    const canvas = scene.querySelector("canvas")!;
                    const view = scene.querySelector("svg")!.getBoundingClientRect();
                    const { a, d, e, f } = canvas.getContext("2d")!.getTransform();
                    const box = canvas.getBoundingClientRect();
                    const pixels = canvas.width / box.width;
                    const onScreen = (x: number, y: number) => [
                        box.left + (a * x + e) / pixels - (view.left + (view.width * x) / 648),
                        box.top + (d * y + f) / pixels - (view.top + (view.height * y) / 321),
                    ];
                    const drift = [...onScreen(0, 130), ...onScreen(648, 321)].map(Math.abs);
                    return Math.max(...drift) < 1 && Math.abs(pixels - Math.min(devicePixelRatio, 2)) < 0.01;
                }),
            )
            .toBe(true);
    }
});

test("the landscape follows the scenery when the browser text grows", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const offset = () =>
        page.locator(".scene").evaluate(scene => {
            const { f, d } = scene.querySelector("canvas")!.getContext("2d")!.getTransform();
            return Math.abs(scene.querySelector("svg")!.getBoundingClientRect().bottom - f - d * 321);
        });
    expect(await offset()).toBeLessThan(1);
    const { bottom } = await page
        .locator(".scene svg")
        .first()
        .evaluate(view => view.getBoundingClientRect());
    await setTextSize(page, 32);
    await expect
        .poll(() =>
            page
                .locator(".scene svg")
                .first()
                .evaluate(view => view.getBoundingClientRect().bottom),
        )
        .toBeLessThan(bottom - 40);
    await expect.poll(offset).toBeLessThan(1);
});

test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    for (const path of PATHS) {
        test(`the wallpaper of ${path} is complete and still`, async ({ page }) => {
            await page.goto(path);
            await expect(wallpaper(page)).not.toHaveAttribute("data-wallpaper");
            await expect(page.locator(".scene .ground")).toBeVisible();
            await expect(page.locator(".scene .ground use[href^='#palm-']").first()).toBeVisible();
            expect(await page.locator(".scene .ground .road-row").count()).toBeGreaterThan(6);
            const names = await page
                .locator("body *")
                .evaluateAll(elements => elements.map(element => getComputedStyle(element).animationName));
            expect([...new Set(names)]).toEqual(["none"]);
        });
    }
});
