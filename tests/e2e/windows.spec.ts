import { expect, test, type Locator, type Page } from "@playwright/test";
import shell from "../../src/content/desktop/shell.json" with { type: "json" };
import {
    boxOf,
    closeButton,
    contentOf,
    expectOpenWindows,
    expectSettled,
    iconOf,
    openWidget,
    refreshButton,
    startButton,
    topWindow,
    widgets,
    windowOf,
} from "./content";

const [claude, codex, , kimi, antigravity] = widgets.map(({ id }) => id);
const LOADED = new Date(2026, 10, 21, 15, 40, 7);
const LATER = new Date(2026, 10, 21, 17, 42, 9);
const BOLD = "700";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const tooltip = (page: Page) => page.getByRole("tooltip");
const menuItem = (page: Page, name: string) => page.getByRole("menuitem", { name });
const updated = (page: Page, id: string) => windowOf(page, id).locator("[data-updated]");

async function dragWindow(page: Page, id: string, byX: number, byY: number, from = 100) {
    const { x, y } = await boxOf(page, id);
    await page.mouse.move(x + from, y + 18);
    await page.mouse.down();
    await page.mouse.move(x + from + byX / 2, y + 18 + byY / 2);
    await page.mouse.move(x + from + byX, y + 18 + byY);
    await page.mouse.up();
}

async function touchscreen(page: Page) {
    const session = await page.context().newCDPSession(page);
    return (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", touchPoints: { x: number; y: number }[]) =>
        session.send("Input.dispatchTouchEvent", { type, touchPoints });
}

async function expectAt(page: Page, id: string, x: number, y: number) {
    const box = await boxOf(page, id);
    expect(box.x).toBeCloseTo(x, 0);
    expect(box.y).toBeCloseTo(y, 0);
}

const colourOf = (target: Locator, property: "backgroundColor" | "color" | "borderTopColor") =>
    target.evaluate((element, property) => getComputedStyle(element)[property], property);

const rgb = (hex: string) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;

test("the first widget opens by itself in the corner where the product opens", async ({ page }) => {
    await page.goto("/");
    await expectOpenWindows(page, [claude]);
    await expectSettled(page, claude);
    const { width, height } = page.viewportSize()!;
    const box = await boxOf(page, claude);
    expect(width - box.x - box.width).toBe(20);
    expect(height - box.y - box.height).toBe(60);
    await expect(page.locator("body")).toBeFocused();
});

for (const { id, popupTitle, accent, accentHover, labelColor = accent, windows, details } of widgets) {
    test(`the ${id} window has the measures, colours and buttons of the product`, async ({ page }) => {
        await page.goto("/");
        await openWidget(page, id);
        const popup = windowOf(page, id);
        await expect(popup).toHaveAccessibleName(popupTitle);
        await expect(popup).toBeFocused();
        for (const { label, percent } of windows) {
            await expect(popup).toContainText(label);
            await expect(popup).toContainText(`${percent}%`);
        }
        for (const detail of details) await expect(popup).toContainText(detail);

        const parts = await popup.evaluate(popup => {
            const frame = popup.getBoundingClientRect();
            const measure = (selector: string) =>
                [...popup.querySelectorAll(selector)].map(part => {
                    const { left, right, top, width, height } = part.getBoundingClientRect();
                    return [left - frame.left, top - frame.top, width, height, frame.right - right].map(value =>
                        Number(value.toFixed(1)),
                    );
                });
            return {
                frame: [frame.width, frame.height],
                titlebar: measure("[data-titlebar]"),
                logo: measure("img").map(([left, , width]) => [left, width]),
                refresh: measure("[data-refresh]"),
                close: measure("[data-close]"),
                cards: measure(".bg-window-card"),
                tracks: measure(".track"),
                updated: getComputedStyle(popup.querySelector("[data-updated]")!).fontSize,
                shadow: getComputedStyle(popup.firstElementChild!).boxShadow,
                radius: getComputedStyle(popup.firstElementChild!).borderRadius,
            };
        });
        const cardTop = (i: number) => 45 + 117 * i;
        expect(parts).toMatchObject({
            frame: [382, 84 + 117 * windows.length + 26 * details.length],
            titlebar: [[1, 1, 380, 36, 1]],
            refresh: [[305, 1, 34, 36, 43]],
            close: [[339, 1, 42, 36, 1]],
            cards: windows.map((_, i) => [17, cardTop(i), 348, 107, 17]),
            tracks: windows.map((_, i) => [31, cardTop(i) + 53, 320, 10, 31]),
            updated: "10.6672px",
            shadow: "none",
            radius: "0px",
        });
        if (id !== "opencode") expect(parts.logo).toEqual([[11, 20]]);

        expect(await colourOf(popup.locator("> div"), "borderTopColor")).toBe(rgb(accent));
        const [refresh, close] = [refreshButton(page, id), closeButton(page, id)];
        expect(await colourOf(close, "color")).toBe(rgb(accent));
        expect(await colourOf(refresh, "color")).toBe(rgb("#9aa0a8"));
        await close.hover();
        await expect(close).toHaveCSS("background-color", rgb(accentHover));
        await expect(close).toHaveCSS("cursor", "pointer");
        await refresh.hover();
        await expect(refresh).toHaveCSS("background-color", rgb("#3a3e47"));
        await expect(close).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        await expect(iconOf(page, id)).toHaveText(String(windows[0].percent));
        expect(await colourOf(iconOf(page, id), "color")).toBe(rgb(labelColor));
    });
}

test("several windows stay open, a second click does not close them and a press brings them forward", async ({
    page,
}) => {
    await page.goto("/");
    await openWidget(page, codex);
    await dragWindow(page, codex, -500, -100);
    await openWidget(page, kimi);
    await expectOpenWindows(page, [claude, codex, kimi]);
    expect(await topWindow(page)).toBe(kimi);

    await windowOf(page, codex).click({ position: { x: 100, y: 200 } });
    expect(await topWindow(page)).toBe(codex);
    await page.mouse.click(200, 300);
    await expectOpenWindows(page, [claude, codex, kimi]);

    await iconOf(page, claude).click();
    await expectOpenWindows(page, [claude, codex, kimi]);
    expect(await topWindow(page)).toBe(claude);
    await expect(windowOf(page, claude)).toBeFocused();
});

test("the cross closes its own window and Escape closes the active one", async ({ page }) => {
    await page.goto("/");
    await openWidget(page, codex);
    await dragWindow(page, codex, -500, 0);
    await openWidget(page, antigravity);
    await dragWindow(page, antigravity, -600, -10);
    await closeButton(page, claude).click();
    await expectOpenWindows(page, [codex, antigravity]);
    await expect(windowOf(page, antigravity)).toBeFocused();

    await windowOf(page, codex).click({ position: { x: 300, y: 330 } });
    await page.keyboard.press("Escape");
    await expectOpenWindows(page, [antigravity]);
    await expect(windowOf(page, antigravity)).toBeFocused();
    await page.keyboard.press("Escape");
    await expectOpenWindows(page, []);
    await expect(iconOf(page, antigravity)).toBeFocused();
});

test("Escape closes an open panel before any window", async ({ page }) => {
    await page.goto("/");
    await startButton(page).click();
    await expect(page.getByRole("dialog", { name: shell.start.label })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: shell.start.label })).toBeHidden();
    await expectOpenWindows(page, [claude]);
    await page.keyboard.press("Escape");
    await expectOpenWindows(page, []);
});

test("a window is dragged by its title bar only and never gets lost", async ({ page }) => {
    await page.goto("/");
    await expectSettled(page, claude);
    const start = await boxOf(page, claude);
    await dragWindow(page, claude, -310, -120);
    await expectAt(page, claude, start.x - 310, start.y - 120);

    const before = await boxOf(page, claude);
    await page.mouse.move(before.x + 100, before.y + 150);
    await page.mouse.down();
    await page.mouse.move(before.x, before.y);
    await page.mouse.up();
    await expectAt(page, claude, before.x, before.y);

    const { width, height } = page.viewportSize()!;
    for (const [byX, byY] of [
        [-3000, -3000],
        [3000, 3000],
        [-3000, 3000],
        [3000, -3000],
    ]) {
        await dragWindow(page, claude, byX, byY, byX < 0 ? 250 : 60);
        const box = await boxOf(page, claude);
        const draggable = [Math.max(0, box.x), Math.min(width, box.x + box.width - 76)];
        expect(draggable[1] - draggable[0]).toBeGreaterThanOrEqual(90);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + 36).toBeLessThanOrEqual(height);
        const handle = (draggable[0] + draggable[1]) / 2 - box.x;
        await dragWindow(page, claude, width / 2 - box.x - 190, height / 2 - box.y - 150, handle);
        await expectAt(page, claude, width / 2 - 190, height / 2 - 150);
    }
    expect(await page.evaluate(() => [scrollX, scrollY, document.documentElement.scrollWidth - innerWidth])).toEqual([
        0, 0, 0,
    ]);
});

test("the buttons of the title bar do not drag the window", async ({ page }) => {
    await page.goto("/");
    await expectSettled(page, claude);
    const { x, y } = await boxOf(page, claude);
    await dragWindow(page, claude, -80, -80, 320);
    await expectAt(page, claude, x, y);
});

test("a window without room scrolls its content with the wheel and the keyboard", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto("/");
    await openWidget(page, antigravity);
    await dragWindow(page, antigravity, -200, 4);
    const content = contentOf(page, antigravity);
    const { x, y, width, height } = await boxOf(page, antigravity);
    const scrolled = () => content.evaluate(content => content.scrollTop);
    const end = await content.evaluate(content => content.scrollHeight - content.clientHeight);
    expect(end).toBeGreaterThan(100);

    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.wheel(0, 3000);
    await expect.poll(scrolled).toBe(end);
    await page.mouse.wheel(0, -3000);
    await expect.poll(scrolled).toBe(0);

    await closeButton(page, antigravity).focus();
    await page.keyboard.press("Tab");
    await expect(content).toBeFocused();
    await expect(content).toHaveAccessibleName(widgets[4].popupTitle);
    await expect(content).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("End");
    await expect.poll(scrolled).toBe(end);
    await page.keyboard.press("Home");
    await expect.poll(scrolled).toBe(0);
    await expectAt(page, antigravity, x, y);
    expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("a moved window goes back inside when the screen shrinks, and to its corner when it opens again", async ({
    page,
}) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto("/");
    await expectSettled(page, claude);
    const corner = await boxOf(page, claude);
    await dragWindow(page, claude, 200, 200);
    await page.setViewportSize({ width: 900, height: 600 });
    await expect
        .poll(async () => {
            const { x, y, width, height } = await boxOf(page, claude);
            return [900 - x - width, 600 - y - height].map(Math.round);
        })
        .toEqual([0, 0]);
    await page.setViewportSize({ width: 1600, height: 1000 });
    await closeButton(page, claude).click();
    await expect(windowOf(page, claude)).toBeHidden();
    await openWidget(page, claude);
    await expectAt(page, claude, corner.x, corner.y);
});

test("refreshing shows the current time and brings the countdowns up to date", async ({ page }) => {
    await page.clock.setFixedTime(LOADED);
    await page.goto("/");
    await expect(updated(page, claude)).toContainText("15:40:07");
    await expect(updated(page, codex)).toHaveText(/15:40:07/);
    const resets = windowOf(page, claude).locator("[data-resets-in]");
    await expect(resets).toHaveText(["Resets in 2h 15m", "Resets in 3d 4h 20m"]);

    await page.clock.setFixedTime(LATER);
    await refreshButton(page, claude).click();
    await expect(updated(page, claude)).toContainText("17:42:09");
    await expect(updated(page, codex)).toHaveText(/15:40:07/);
    await expect(resets).toHaveText(["Resets in 0h 13m", "Resets in 3d 2h 18m"]);
    await expect(iconOf(page, claude)).toHaveAccessibleName(/5h reset: 0h 13m/);

    await iconOf(page, codex).click({ button: "right" });
    await menuItem(page, shell.menu.refresh).click();
    await expect(updated(page, codex)).toHaveText(/17:42:09/);
    await expectOpenWindows(page, [claude]);
});

test("the widgets refresh by themselves every minute", async ({ page }) => {
    await page.clock.install({ time: LOADED });
    await page.goto("/");
    const seconds = () => updated(page, claude).textContent();
    const first = await seconds();
    await page.clock.runFor(61_000);
    expect(await seconds()).not.toBe(first);
});

test("the tooltip appears after a while with the summary of the product and goes away", async ({ page }) => {
    await page.clock.install({ time: LOADED });
    await page.goto("/");
    await page.clock.pauseAt(LOADED.getTime() + 30_000);
    const summary = "Claude Code\n5h: 42%  ·  7d: 68%\n5h reset: 2h 15m";
    await expect(iconOf(page, claude)).toHaveAccessibleName(summary.replace(/\s+/g, " "));
    await iconOf(page, claude).hover();
    await page.clock.runFor(700);
    await expect(tooltip(page)).toBeHidden();
    await page.clock.runFor(200);
    await expect(tooltip(page)).toBeVisible();
    await expect(tooltip(page)).toHaveText(summary);
    const [box, icon] = [(await tooltip(page).boundingBox())!, (await iconOf(page, claude).boundingBox())!];
    expect(box.height).toBe(64);
    expect(icon.y - box.y - box.height).toBeCloseTo(12, 0);

    await page.mouse.move(box.x + 20, box.y + 20);
    await page.clock.runFor(2000);
    await expect(tooltip(page)).toBeVisible();
    await page.mouse.move(300, 300);
    await page.clock.runFor(200);
    await expect(tooltip(page)).toBeHidden();

    await page.keyboard.press("Tab");
    await iconOf(page, kimi).focus();
    await page.clock.runFor(900);
    await expect(tooltip(page)).toContainText("Kimi Code");
    await page.keyboard.press("Escape");
    await expect(tooltip(page)).toBeHidden();
    await expectOpenWindows(page, [claude]);
    await iconOf(page, kimi).hover();
    await page.clock.runFor(900);
    await expect(tooltip(page)).toBeVisible();
    await page.mouse.down();
    await expect(tooltip(page)).toBeHidden();
});

test("the tooltip never separates a period from its percentage nor leaves a dot at the end of a line", async ({
    page,
}) => {
    await page.goto("/");
    await iconOf(page, antigravity).hover();
    await expect(tooltip(page)).toBeVisible();
    const lines = await tooltip(page).evaluate(box => {
        const text = box.firstChild!;
        return [...text.textContent!.matchAll(/[^·\n]+?:\s\d+%/g)].map(({ 0: part, index }) => {
            const range = document.createRange();
            range.setStart(text, index + part.length - part.trimStart().length);
            range.setEnd(text, index + part.length);
            return new Set([...range.getClientRects()].map(({ top }) => top)).size;
        });
    });
    expect(lines).toEqual([1, 1, 1, 1]);
    const { rows, height } = await tooltip(page).evaluate(box => ({
        rows: box.textContent!.split("\n").length,
        height: box.getBoundingClientRect().height,
    }));
    expect(height).toBe(16 * rows + 16);
});

test("the right button opens the menu of the product at the pointer", async ({ page }) => {
    await page.goto("/");
    const icon = (await iconOf(page, antigravity).boundingBox())!;
    const [x, y] = [icon.x + 10, icon.y + 20].map(Math.round);
    await page.mouse.click(x, y, { button: "right" });
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(page.getByRole("menuitem")).toHaveText(Object.values(shell.menu));
    await expect(menuItem(page, shell.menu.details)).toHaveCSS("font-weight", BOLD);
    await expect(menuItem(page, shell.menu.refresh)).toHaveCSS("font-weight", "400");
    const box = (await menu.boundingBox())!;
    expect([box.width, box.height, box.x, box.y + box.height].map(Math.round)).toEqual([176, 81, x, y]);

    await menuItem(page, shell.menu.details).click();
    await expect(menu).toBeHidden();
    await expectOpenWindows(page, [claude, antigravity]);

    await iconOf(page, claude).click({ button: "right" });
    const last = (await menu.boundingBox())!;
    expect(last.x + last.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.mouse.click(300, 500);
    await expect(menu).toBeHidden();
});

test("the right button moves the menu from one widget to another", async ({ page }) => {
    await page.goto("/");
    for (const id of [claude, codex, codex]) {
        await iconOf(page, id).click({ button: "right" });
        const name = (await iconOf(page, id).getAttribute("data-name"))!;
        await expect(page.getByRole("menu", { name })).toBeVisible();
    }
    await menuItem(page, shell.menu.quit).click();
    await expect(iconOf(page, codex)).toBeHidden();
    await expect(iconOf(page, claude)).toBeVisible();
});

test("the menu works with the keyboard", async ({ page }) => {
    await page.goto("/");
    await iconOf(page, kimi).focus();
    await page.keyboard.press("Shift+F10");
    const [details, refresh, quit] = [shell.menu.details, shell.menu.refresh, shell.menu.quit].map(name =>
        menuItem(page, name),
    );
    await expect(details).toBeFocused();
    for (const [key, item] of [
        ["ArrowDown", refresh],
        ["ArrowDown", quit],
        ["ArrowDown", details],
        ["ArrowUp", quit],
        ["Home", details],
        ["End", quit],
        ["r", refresh],
    ] as const) {
        await page.keyboard.press(key);
        await expect(item).toBeFocused();
    }
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toBeHidden();
    await expect(iconOf(page, kimi)).toBeFocused();
    await expectOpenWindows(page, [claude]);
    await page.keyboard.press("Shift+F10");
    await page.keyboard.press("Enter");
    await expectOpenWindows(page, [claude, kimi]);
});

test("quitting removes the icon and its window, and the Start menu brings both back", async ({ page }) => {
    await page.goto("/");
    await iconOf(page, claude).click({ button: "right" });
    await menuItem(page, shell.menu.quit).click();
    await expect(iconOf(page, claude)).toBeHidden();
    await expectOpenWindows(page, []);
    await expect(startButton(page)).toBeFocused();

    await page.keyboard.press("Enter");
    const menu = page.getByRole("dialog", { name: shell.start.label });
    await expect(menu.getByRole("button")).toHaveText(widgets.map(({ name }) => name));
    await menu.getByRole("button", { name: widgets[0].name }).click();
    await expect(menu).toBeHidden();
    await expect(iconOf(page, claude)).toBeVisible();
    await expectOpenWindows(page, [claude]);
    await expect(windowOf(page, claude)).toBeFocused();
});

test("windows grow when they open and reduced motion removes it", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await expectSettled(page, claude);
    const runningAfterOpening = (id: string) =>
        page.evaluate(id => {
            document.querySelector<HTMLElement>(`[data-tray="${id}"]`)!.click();
            return document.querySelector(`[data-window="${id}"]`)!.getAnimations().length;
        }, id);
    expect(await runningAfterOpening(codex)).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await runningAfterOpening(kimi)).toBe(0);
});

test.describe("on a phone", () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

    test("windows open centred, stay where they are and close with the cross", async ({ page }) => {
        await page.goto("/");
        await expectSettled(page, claude);
        await iconOf(page, antigravity).tap();
        await expectSettled(page, antigravity);
        const box = await boxOf(page, antigravity);
        expect(box.x).toBeCloseTo((390 - box.width) / 2, 0);
        await dragWindow(page, antigravity, -60, -60);
        await expectAt(page, antigravity, box.x, box.y);
        await closeButton(page, antigravity).tap();
        await expectOpenWindows(page, [claude]);
        await closeButton(page, claude).tap();
        await expectOpenWindows(page, []);
    });

    test("windows leave the credits and the road in sight when they fit, and their buttons always", async ({
        page,
    }) => {
        for (const [width, height] of [
            [390, 844],
            [360, 740],
        ]) {
            await page.setViewportSize({ width, height });
            await page.goto("/");
            const credits = (await page.locator(".brief p").last().boundingBox())!;
            const bar = (await page.locator(".taskbar").boundingBox())!;
            const room = bar.y - credits.y - credits.height;
            for (const { id } of widgets) {
                await openWidget(page, id);
                const box = await boxOf(page, id);
                const above = box.y - credits.y - credits.height;
                const below = bar.y - box.y - box.height;
                expect(below).toBeGreaterThanOrEqual(8);
                if (box.height + 8 <= room) expect(above).toBeGreaterThanOrEqual(0);
                if (box.height < 350) expect(Math.abs(above - below)).toBeLessThan(24);
                await expect(closeButton(page, id)).toBeInViewport({ ratio: 1 });
                await closeButton(page, id).tap();
            }
        }
    });

    test("a finger scrolls the content of a window without room and leaves the window where it is", async ({
        page,
    }) => {
        for (const [width, height] of [
            [320, 568],
            [844, 390],
        ]) {
            await page.setViewportSize({ width, height });
            await page.goto("/");
            await openWidget(page, antigravity);
            const box = await boxOf(page, antigravity);
            const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
            const touch = await touchscreen(page);
            await touch("touchStart", [{ x, y }]);
            for (let moved = 8; moved <= 80; moved += 8) await touch("touchMove", [{ x, y: y - moved }]);
            await touch("touchEnd", []);
            const scrolled = () => contentOf(page, antigravity).evaluate(content => content.scrollTop);
            await expect.poll(scrolled).toBeGreaterThan(40);
            await expectAt(page, antigravity, box.x, box.y);
        }
    });

    test("a long press opens the menu without opening the window", async ({ page }) => {
        await page.goto("/");
        const { x, y, width, height } = (await iconOf(page, codex).boundingBox())!;
        const touch = await touchscreen(page);
        await touch("touchStart", [{ x: x + width / 2, y: y + height / 2 }]);
        await expect(page.getByRole("menu")).toBeVisible();
        await touch("touchEnd", []);
        await expect(page.getByRole("menu")).toBeVisible();
        for (const item of await page.getByRole("menuitem").all()) {
            expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(40);
        }
        await expectOpenWindows(page, [claude]);
        await menuItem(page, shell.menu.details).tap();
        await expectOpenWindows(page, [claude, codex]);
    });

    test("the long press of the system moves the open menu to another widget", async ({ page }) => {
        await page.goto("/");
        for (const id of [claude, codex]) {
            await iconOf(page, id).evaluate(icon =>
                icon.dispatchEvent(new PointerEvent("contextmenu", { pointerType: "touch", bubbles: true })),
            );
            const name = (await iconOf(page, id).getAttribute("data-name"))!;
            await expect(page.getByRole("menu", { name })).toBeVisible();
        }
    });

    test("a tap works after the system takes a long press away", async ({ page }) => {
        await page.goto("/");
        const { x, y, width, height } = (await iconOf(page, codex).boundingBox())!;
        const touch = await touchscreen(page);
        await touch("touchStart", [{ x: x + width / 2, y: y + height / 2 }]);
        await expect(page.getByRole("menu")).toBeVisible();
        await touch("touchCancel", []);
        await page.getByRole("heading").first().tap();
        await expect(page.getByRole("menu")).toBeHidden();
        await iconOf(page, codex).tap();
        await expectOpenWindows(page, [claude, codex]);
    });

    test("every control is large enough to tap", async ({ page }) => {
        await page.goto("/");
        const sizes = (scope: string) =>
            page
                .locator(`${scope} :is(button, input):visible, .flyout:popover-open a, .brief .flex a`)
                .evaluateAll(controls =>
                    controls.map(control => {
                        const { width, height } = control.getBoundingClientRect();
                        return Math.min(width, height);
                    }),
                );
        const measured = await sizes("body");
        for (const opener of await page.locator("[popovertarget]:visible").all()) {
            await opener.tap();
            measured.push(...(await sizes(".flyout:popover-open")));
        }
        expect(measured.length).toBeGreaterThan(25);
        expect(Math.min(...measured)).toBeGreaterThanOrEqual(24);
    });
});

test.describe("on a computer with a touch screen", () => {
    test.use({ hasTouch: true });

    test("the menu is large for the finger and compact for the mouse", async ({ page }) => {
        await page.goto("/");
        const { x, y, width, height } = (await iconOf(page, codex).boundingBox())!;
        const touch = await touchscreen(page);
        const refresh = menuItem(page, shell.menu.refresh);
        await touch("touchStart", [{ x: x + width / 2, y: y + height / 2 }]);
        await expect(refresh).toHaveCSS("height", "44px");
        await touch("touchEnd", []);
        await page.mouse.click(300, 500);
        await iconOf(page, codex).click({ button: "right" });
        await expect(refresh).toHaveCSS("height", "22px");
    });
});

test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("the first window is shown and nothing useless is offered", async ({ page }) => {
        await page.goto("/");
        await expectOpenWindows(page, [claude]);
        await expect(page.locator("button:visible")).toHaveCount(0);
        expect(await page.locator("a:visible").count()).toBeGreaterThanOrEqual(5);
    });
});
