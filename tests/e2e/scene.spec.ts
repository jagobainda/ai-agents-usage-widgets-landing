import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { ModuleKind, transpileModule } from "typescript";
import { CYCLE, HORIZON as HORIZON_DEPTH, landscape, roadRows } from "../../src/lib/landscape";
import { grove, palms, SCENE } from "../../src/lib/scenery";

const PATHS = ["/", "/this-page-does-not-exist"];
const RASTER_FILE = /\.(avif|bmp|gif|jpe?g|png|webp|mp4|webm|ogv|mov)\b/i;
const RASTER_SOURCE = /data:(image|video)|createImageBitmap|createPattern|drawImage|new Image\b/i;

const VANISHING_POINT = [324, 235];
const HORIZON = 256.4;
const NEAREST = 9;
const PALM_LEAN = 1.5;
const phases = (step: number) => Array.from({ length: Math.round(CYCLE / step) }, (_, i) => i * step);
const heightAt = (line: [number, number][], x: number) => {
    const next = line.findIndex((point, i) => i && (point[0] - x) * (line[i - 1][0] - x) <= 0);
    if (next < 0) return Infinity;
    const [[fromX, fromY], [toX, toY]] = [line[next - 1], line[next]];
    return fromY + ((toY - fromY) * (x - fromX)) / (toX - fromX || 1);
};
const corners = (outline: string) => outline.match(/-?[\d.]+ -?[\d.]+/g)!.map(pair => pair.split(" ").map(Number));
const itemsAt = (travelled: number) => {
    const { beyond, ahead } = landscape(travelled);
    return [...beyond, ...ahead].filter(({ haze }) => haze > 0);
};
const hillsAt = (travelled: number) => itemsAt(travelled).flatMap(item => ("line" in item ? [item] : []));
const palmsAt = (travelled: number) =>
    itemsAt(travelled).flatMap(item => {
        if ("line" in item) return [];
        const place = ([x, y]: number[]) => [item.x + x * item.scale, item.y + y * item.scale];
        const { root, crown, outline } = palms[item.palm];
        return [{ ...item, root: place(root), crown: place(crown), outline: corners(outline).map(place) }];
    });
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
        page.on("request", sent => {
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
            [...document.querySelectorAll("html, body, main"), element, ...element.querySelectorAll("*")].flatMap(
                node =>
                    [undefined, "::before", "::after"].flatMap(pseudo => {
                        const style = getComputedStyle(node, pseudo);
                        return [style.backgroundImage, style.maskImage, style.borderImageSource, style.content];
                    }),
            ),
        );
        expect(styled.filter(value => /url\((?!"#)/.test(value))).toEqual([]);

        const linked = await page
            .locator("link[rel=stylesheet], script[src]")
            .evaluateAll(elements =>
                elements.map(element => element.getAttribute("href") ?? element.getAttribute("src")!),
            );
        const sources = [path, ...linked].map(async url => (await request.get(url)).text());
        for (const source of await Promise.all(sources)) expect(source).not.toMatch(RASTER_SOURCE);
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
        const { beyond, ahead } = landscape(travelled);
        const lines = [...beyond, ...ahead].flatMap(item => ("line" in item ? [item.line] : []));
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
    const depth = (y: number) => 1 / (y - VANISHING_POINT[1]);
    const crests = (travelled: number) => {
        const [first, second] = roadRows(travelled).map(row => depth(row.y));
        return landscape(travelled)
            .ahead.flatMap(item => ("line" in item && item.crest ? [item.line[0][1]] : []))
            .filter(y => y >= HORIZON)
            .map(y => (depth(y) - first) / (second - first));
    };
    const places = crests(1);
    expect(places.length).toBeGreaterThan(0);
    for (const travelled of [1.2, 1.5, 1.9, 4.3])
        crests(travelled).forEach(place => {
            const drift = places.map(start => Math.abs(place - start - Math.round(place - start)));
            expect(Math.min(...drift)).toBeLessThan(0.001);
        });
});

test("every hill and palm comes straight from the vanishing point and grows as it comes closer", () => {
    const strays: number[] = [];
    const follow = (point: number[], depth: number, rows: number, later: number[][]) => {
        const place = nearer(point, depth / (depth - rows));
        if (depth - rows > NEAREST + 3 && inView(place))
            strays.push(Math.min(...later.map(other => distance(other, place))));
    };
    for (const start of phases(CYCLE / 15)) {
        const hills = hillsAt(start).filter(({ depth }) => Math.abs(depth - HORIZON_DEPTH) > 0.01);
        for (const rows of [0.3, 1, 4, 12]) {
            const nodes = hillsAt(start + rows).flatMap(({ line }) => line);
            hills.forEach(({ line, depth }) => line.filter(inView).forEach(node => follow(node, depth, rows, nodes)));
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
    expect(Math.max(...strays)).toBeLessThan(0.01);
});

test("each palm appears far away inside the haze and leaves by its side", () => {
    const step = 0.05;
    const [arrivals, exits]: [number[], boolean[]] = [[], []];
    let before = palmsAt(CYCLE - step);
    for (const travelled of phases(step)) {
        const now = palmsAt(travelled);
        const find = (list: typeof now, palm: number, depth: number) =>
            list.some(other => other.palm === palm && Math.abs(other.depth - depth) < 0.001);
        for (const { palm, depth, root, outline } of before) {
            if (find(now, palm, depth - step)) continue;
            exits.push(outline.every(([x]) => (root[0] < VANISHING_POINT[0] ? x < 0 : x > SCENE.width)));
        }
        for (const { palm, depth, haze } of now) if (!find(before, palm, depth + step)) arrivals.push(haze);
        before = now;
    }
    expect(exits).toEqual(grove.map(() => true));
    expect(arrivals.length).toBe(grove.length);
    expect(Math.max(...arrivals)).toBeLessThan(0.001);
});

test("the haze only clears as things come closer", () => {
    for (const travelled of phases(CYCLE / 9)) {
        const byDepth = itemsAt(travelled)
            .map(item => ({ haze: item.haze, depth: "line" in item ? item.depth : item.depth + PALM_LEAN }))
            .sort((a, b) => b.depth - a.depth);
        expect(byDepth[0].haze).toBeLessThan(0.05);
        expect(byDepth.every(({ haze }, i) => !i || haze >= byDepth[i - 1].haze)).toBe(true);
        expect(byDepth.at(-1)!.haze).toBe(1);
    }
});

test("each palm stands on its hill", () => {
    const gaps = phases(1.7).flatMap(travelled =>
        palmsAt(travelled)
            .filter(({ root }) => inView(root))
            .map(({ root, depth }) => {
                const base = depth + PALM_LEAN;
                const [ground] = hillsAt(travelled)
                    .filter(({ line }) => line[0][0] < VANISHING_POINT[0] === root[0] < VANISHING_POINT[0])
                    .sort((a, b) => Math.abs(a.depth - base) - Math.abs(b.depth - base));
                return (Math.abs(heightAt(ground.line, root[0]) - root[1]) * base) / 100;
            }),
    );
    expect(gaps.length).toBeGreaterThan(100);
    expect(Math.max(...gaps)).toBeLessThan(2.5);
});

test("both sides always show a palm, on wide and on narrow screens", () => {
    for (const halfWidth of [324, 165]) {
        const bare = phases(1).filter(travelled => {
            const sides = palmsAt(travelled)
                .map(({ haze, crown }) => ({ haze, across: crown[0] - VANISHING_POINT[0] }))
                .filter(({ haze, across }) => haze > 0.35 && Math.abs(across) < halfWidth);
            return new Set(sides.map(({ across }) => across < 0)).size < 2;
        });
        expect(bare).toEqual([]);
    }
});

test("the landscape has no seam between one cycle and the next", async ({ page }) => {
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
    await page.goto("/");
    await expect(wallpaper(page)).toHaveAttribute("data-wallpaper", "running");
    const start = await page.locator(".scene canvas").evaluateHandle((canvas: HTMLCanvasElement) => {
        const ink = () => canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
        return { ink, first: ink() };
    });
    const changeAfter = (milliseconds: number) =>
        start.evaluate(({ ink, first }, detail) => {
            window.dispatchEvent(new CustomEvent("tick", { detail }));
            return ink().reduce((sum, value, i) => sum + Math.abs(value - first[i]), 0) / first.length;
        }, milliseconds);
    const [cycle, instant] = [CYCLE * 900, 0.01];
    expect(await changeAfter(cycle / 2)).toBeGreaterThan(10);
    expect(await changeAfter(cycle / 2 - instant)).toBeLessThan(0.1);
    expect(await changeAfter(2 * instant)).toBeLessThan(0.1);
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
    expect(difference).toBeLessThan(1.5);
});

test("the wallpaper can be switched on and off", async ({ page }) => {
    await page.route("**/source/**", async route => {
        const file = `src${new URL(route.request().url()).pathname.replace("/source", "")}.ts`;
        const { outputText } = transpileModule(await readFile(file, "utf8"), {
            compilerOptions: { module: ModuleKind.ESNext },
        });
        await route.fulfill({ contentType: "text/javascript", body: outputText });
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const toggle = () =>
        page.evaluate(async path => {
            const { toggleWallpaper } = await import(path);
            toggleWallpaper();
        }, "/source/scripts/scene");
    await toggle();
    await expectMoving(page);
    await toggle();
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
