import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { ModuleKind, transpileModule } from "typescript";

const PATHS = ["/", "/this-page-does-not-exist"];
const RASTER_FILE = /\.(avif|bmp|gif|jpe?g|png|webp|mp4|webm|ogv|mov)\b/i;
const RASTER_SOURCE = /data:(image|video)|createImageBitmap|createPattern|drawImage|new Image\b/i;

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

test("the road has no seam between one cycle and the next", async ({ page }) => {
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
    const changeAfter = (milliseconds: number) =>
        page.locator(".scene canvas").evaluate((canvas: HTMLCanvasElement, detail) => {
            const ink = () =>
                canvas
                    .getContext("2d")!
                    .getImageData(0, 0, canvas.width, canvas.height)
                    .data.filter((_, i) => i % 4 === 3);
            const before = ink();
            window.dispatchEvent(new CustomEvent("tick", { detail }));
            return ink().reduce((most, alpha, i) => Math.max(most, Math.abs(alpha - before[i])), 0);
        }, milliseconds);
    const [half, instant] = [450, 0.01];
    expect(await changeAfter(half)).toBeGreaterThan(100);
    await changeAfter(half - instant);
    expect(await changeAfter(2 * instant)).toBeLessThan(10);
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
            const rows = page.locator(".scene .rows");
            expect(await rows.count()).toBeGreaterThan(6);
            for (const row of await rows.all()) await expect(row).toBeVisible();
            const names = await page
                .locator("body *")
                .evaluateAll(elements => elements.map(element => getComputedStyle(element).animationName));
            expect([...new Set(names)]).toEqual(["none"]);
        });
    }
});
