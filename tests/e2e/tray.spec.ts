import { expect, test, type Page } from "@playwright/test";
import { expectOpenPopup, optionName, popupTexts, widgets } from "./content";
import { setTextSize, SINGLE_VIEW_SIZES } from "./layout";

const FRAME = 16;
const SETTLE_TIME = 800;

const radio = (page: Page, i: number) => page.getByRole("radio").nth(i);
const option = (page: Page, i: number) => page.locator("label", { has: page.getByRole("radio") }).nth(i);

async function expectChosen(page: Page, i: number) {
    await expect(radio(page, i)).toBeChecked();
    const popup = await expectOpenPopup(page, i);
    for (const text of popupTexts(widgets[i])) await expect(popup).toContainText(text);
}

async function openPaused(page: Page) {
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(1000);
    await page.goto("/");
}

function positions(page: Page) {
    return page.evaluate(() => {
        const shift = (element: Element) => new DOMMatrix(getComputedStyle(element).transform).m41;
        const indicator = document.querySelector<HTMLElement>("[data-indicator]")!;
        return {
            indicator: shift(indicator) / indicator.offsetWidth,
            popups: [...document.querySelectorAll("[data-usage]")].map(shift),
        };
    });
}

async function expectCentredPopups(page: Page) {
    await expect.poll(async () => (await positions(page)).popups).toEqual(widgets.map(() => 0));
}

const position = async (page: Page) => (await positions(page)).indicator;

async function advance(page: Page) {
    await page.clock.runFor(FRAME);
    return position(page);
}

test("each option names its widget and describes its popup", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("radio")).toHaveCount(widgets.length);
    await expectChosen(page, 0);
    for (const [i, widget] of widgets.entries()) {
        await expect(radio(page, i)).toHaveAccessibleName(optionName(widget));
        for (const text of popupTexts(widget)) {
            await expect(radio(page, i)).toHaveAccessibleDescription(new RegExp(RegExp.escape(text)));
        }
    }
});

test("the pointer chooses a widget on release and can cancel", async ({ page }) => {
    await page.goto("/");
    for (const i of [3, 1, 4, 0, 2]) {
        await option(page, i).click();
        await expectChosen(page, i);
    }
    await option(page, 0).hover();
    await page.mouse.down();
    await expect(option(page, 0).locator("strong")).toHaveCSS("scale", "0.96");
    await expectChosen(page, 2);
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await expectChosen(page, 2);
    await expect(option(page, 0).locator("strong")).toHaveCSS("scale", "none");
});

test.describe("on a touch screen", () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

    test("a tap chooses a widget and sliding away cancels", async ({ page }) => {
        await page.goto("/");
        await option(page, 4).tap();
        await expectChosen(page, 4);

        const { x, y, width, height } = (await option(page, 1).boundingBox())!;
        expect(width).toBeGreaterThanOrEqual(60);
        expect(height).toBeGreaterThanOrEqual(48);
        const session = await page.context().newCDPSession(page);
        const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", points: [number, number][]) =>
            session.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
        const start: [number, number] = [x + width / 2, y + height / 2];
        await touch("touchStart", [start]);
        await touch("touchMove", [[start[0], start[1] - 200]]);
        await touch("touchEnd", []);
        await expectChosen(page, 4);
        await touch("touchStart", [start]);
        await touch("touchCancel", []);
        await expectChosen(page, 4);
    });

    test("links are large enough to tap", async ({ page }) => {
        await page.goto("/");
        for (const link of await page.locator(".brief a").all()) {
            expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        }
    });
});

test("the keyboard reaches the tray and the arrows choose, with visible focus", async ({ page }) => {
    await page.goto("/");
    const expectOutline = async (target: ReturnType<typeof option>) => {
        await expect(target).toHaveCSS("outline-style", "solid");
        await expect(target).toHaveCSS("outline-width", "2px");
    };
    for (const link of await page.locator(".brief a").all()) {
        await page.keyboard.press("Tab");
        await expect(link).toBeFocused();
        await expectOutline(link);
    }
    await page.keyboard.press("Tab");
    for (const i of [0, 1, 2, 3, 4, 0]) {
        await expect(radio(page, i)).toBeFocused();
        await expectOutline(option(page, i));
        await expectChosen(page, i);
        await page.keyboard.press("ArrowRight");
    }
    await page.keyboard.press("ArrowLeft");
    await expectChosen(page, 0);
    await page.keyboard.press("Tab");
    await expect(page.locator(".taskbar a")).toBeFocused();
    await expectOutline(page.locator(".taskbar a"));
});

test("the indicator travels to the chosen widget and the loop stops", async ({ page }) => {
    await openPaused(page);
    await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { value: true });
        document.dispatchEvent(new Event("visibilitychange"));
        const request = window.requestAnimationFrame.bind(window);
        document.documentElement.dataset.frames = "0";
        window.requestAnimationFrame = callback => {
            document.documentElement.dataset.frames = String(Number(document.documentElement.dataset.frames) + 1);
            return request(callback);
        };
    });
    const framesAfter = async (time: number) => {
        await page.clock.runFor(time);
        return page.evaluate(() => Number(document.documentElement.dataset.frames));
    };
    expect(await framesAfter(SETTLE_TIME)).toBe(0);
    await radio(page, 4).check();
    const settled = await framesAfter(SETTLE_TIME);
    expect(settled).toBeGreaterThan(5);
    expect(await position(page)).toBe(4);
    expect(await framesAfter(SETTLE_TIME)).toBe(settled);
});

test("changing direction halfway keeps the position and the speed", async ({ page }) => {
    await openPaused(page);
    await radio(page, 4).check();
    let previous = await advance(page);
    let current = previous;
    for (let time = 0; current < 1.5 && time < SETTLE_TIME; time += FRAME) {
        [previous, current] = [current, await advance(page)];
    }
    expect(current).toBeGreaterThanOrEqual(1.5);
    const speed = current - previous;
    expect(speed).toBeGreaterThan(0.1);

    await radio(page, 0).check();
    expect(await position(page)).toBe(current);
    const next = await advance(page);
    expect(next).toBeGreaterThan(current);
    expect(next - current).toBeLessThan(speed);

    await page.clock.runFor(100);
    await radio(page, 3).check();
    await page.clock.runFor(SETTLE_TIME);
    expect(await position(page)).toBe(3);
    await expectChosen(page, 3);
});

test("the popups move as a strip, in the direction of the choice", async ({ page }) => {
    await openPaused(page);
    await radio(page, 2).check();
    await page.clock.runFor(4 * FRAME);
    const { popups } = await positions(page);
    expect(popups).toEqual(popups.toSorted((a, b) => a - b));
    expect(popups[2]).toBeGreaterThan(0);
    expect(popups[0]).toBeLessThan(0);
    await page.clock.runFor(SETTLE_TIME);
    expect((await positions(page)).popups[2]).toBe(0);
});

for (const [width, height] of [...SINGLE_VIEW_SIZES, [320, 568]]) {
    test(`nothing leaves the page during a change in ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        for (const textSize of [16, 9]) {
            await setTextSize(page, textSize);
            await page.goto("/");
            const extremes = await page.evaluate(async () => {
                const radios = [...document.querySelectorAll<HTMLInputElement>("input")];
                const popups = [...document.querySelectorAll("[data-usage]")];
                const root = document.documentElement;
                const seen = { overflow: 0, left: Infinity, right: Infinity, heights: new Set<number>() };
                for (const [target, frames] of [
                    [4, 25],
                    [0, 4],
                    [3, 4],
                    [0, 25],
                ]) {
                    radios[target].click();
                    for (let frame = 0; frame < frames; frame++) {
                        await new Promise(requestAnimationFrame);
                        const boxes = popups.map(popup => popup.getBoundingClientRect());
                        seen.overflow = Math.max(seen.overflow, root.scrollWidth - innerWidth);
                        seen.left = Math.min(seen.left, ...boxes.map(({ left }) => left));
                        seen.right = Math.min(seen.right, ...boxes.map(({ right }) => root.clientWidth - right));
                        seen.heights.add(root.scrollHeight);
                    }
                }
                return { ...seen, heights: seen.heights.size };
            });
            expect(extremes).toMatchObject({ overflow: 0, heights: 1 });
            expect(extremes.left).toBeGreaterThan(0);
            expect(extremes.right).toBeGreaterThan(0);
        }
    });
}

test("reduced motion finishes a change that is under way and removes the next ones", async ({ page }) => {
    await openPaused(page);
    await radio(page, 4).check();
    await page.clock.runFor(4 * FRAME);
    expect(await position(page)).toBeLessThan(4);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => position(page)).toBe(4);
    await expectCentredPopups(page);
    await expectChosen(page, 4);

    await radio(page, 1).check();
    expect(await position(page)).toBe(1);
    await expectCentredPopups(page);
    await expectChosen(page, 1);
    await option(page, 3).hover();
    await page.mouse.down();
    await expect(option(page, 3).locator("strong")).toHaveCSS("scale", "none");
    await page.mouse.up();
    await expectChosen(page, 3);

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await radio(page, 0).check();
    expect(await position(page)).toBe(3);
    await page.clock.runFor(SETTLE_TIME);
    expect(await position(page)).toBe(0);
});

test("going back to the page keeps the chosen widget and its indicator", async ({ page }) => {
    await page.goto("/");
    await radio(page, 3).check();
    await page.goto("/this-page-does-not-exist");
    await page.goBack();
    await expectChosen(page, 3);
    await expect.poll(() => position(page)).toBe(3);
});

test("when the tray wraps, a static bar marks the chosen widget", async ({ page }) => {
    await setTextSize(page, 32);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await radio(page, 4).check();
    await expect(page.locator("[data-indicator]")).toBeHidden();
    const barOf = (i: number) => option(page, i).evaluate(label => getComputedStyle(label, "::after").content);
    expect(await barOf(4)).not.toBe("none");
    expect(await barOf(0)).toBe("none");
});

test("when the tray wraps, the popups change without moving, also halfway through a change", async ({ page }) => {
    await setTextSize(page, 32);
    await openPaused(page);
    await radio(page, 4).check();
    await page.clock.runFor(4 * FRAME);
    expect((await positions(page)).popups[4]).toBeGreaterThan(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectCentredPopups(page);

    await radio(page, 0).check();
    await expectCentredPopups(page);
    await expectChosen(page, 0);
});

test("focus and choice stay visible with forced colours", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/");
    await radio(page, 1).focus();
    await page.keyboard.press("ArrowRight");
    await expect(option(page, 2)).toHaveCSS("outline-style", "solid");
    const colours = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement("i"));
        probe.style.cssText = "forced-color-adjust: none; background: Highlight";
        const bar = getComputedStyle(document.querySelector("[data-indicator]")!, "::after");
        const title = getComputedStyle(document.querySelector("h1 span")!);
        return { expected: getComputedStyle(probe).backgroundColor, bar: bar.backgroundColor, title: title.color };
    });
    expect(colours.bar).toBe(colours.expected);
    expect(colours.title).not.toMatch(/^rgba/);
    await expect(page.locator(".scene")).toBeHidden();
});

test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("the pointer and the keyboard still choose a widget", async ({ page }) => {
        await page.goto("/");
        await expectChosen(page, 0);
        await option(page, 4).click();
        await expectChosen(page, 4);
        await page.keyboard.press("ArrowLeft");
        await expectChosen(page, 3);
        await expect(page.locator("[data-indicator]")).toBeHidden();
    });
});
