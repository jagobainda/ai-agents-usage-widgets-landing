import { expect, test, type Page } from "@playwright/test";
import shell from "../../src/content/desktop/shell.json" with { type: "json" };
import home from "../../src/content/pages/index.json" with { type: "json" };
import { expectOpenWindows, iconOf, startButton, wallpaper, widgets, windowOf } from "./content";

const NOW = new Date(2026, 11, 28, 15, 40, 7);

test.use({ contextOptions: { reducedMotion: "reduce" } });

const panel = (page: Page, name: string) => page.getByRole("dialog", { name });
const quickSettings = (page: Page) => page.getByRole("button", { name: shell.quickSettings.label });
const hiddenIcons = (page: Page) => page.getByRole("button", { name: shell.hiddenIcons });
const clock = (page: Page) => page.getByRole("button", { name: shell.notifications.label });
const month = (page: Page) => page.locator("[data-month]");

async function expectOnlyPanel(page: Page, name?: string) {
    await expect(page.locator(".flyout:popover-open")).toHaveCount(name ? 1 : 0);
    if (name) await expect(panel(page, name)).toBeVisible();
}

test("each panel opens from its button and closes with it, outside, with Escape or with another one", async ({
    page,
}) => {
    await page.goto("/");
    const openers = [
        [startButton(page), shell.start.label],
        [hiddenIcons(page), shell.hiddenIcons],
        [quickSettings(page), shell.quickSettings.label],
        [clock(page), shell.notifications.label],
    ] as const;
    for (const [opener] of openers) await expect(opener).toHaveAttribute("aria-expanded", "false");
    for (const [opener, name] of openers) {
        await opener.click();
        await expectOnlyPanel(page, name);
        await expect(opener).toHaveAttribute("aria-expanded", "true");
        await expect(page.locator(".taskbar [aria-expanded=true]")).toHaveCount(1);
    }
    await clock(page).click();
    await expectOnlyPanel(page);
    await startButton(page).click();
    await page.mouse.click(30, 300);
    await expectOnlyPanel(page);
    await expect(startButton(page)).toHaveAttribute("aria-expanded", "false");
    await quickSettings(page).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(panel(page, shell.quickSettings.label).getByRole("button").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expectOnlyPanel(page);
    await expect(quickSettings(page)).toBeFocused();
    await expectOpenWindows(page, [widgets[0].id]);
});

test("the panels keep the distances of the system", async ({ page }) => {
    await page.goto("/");
    const { width, height } = page.viewportSize()!;
    const visiblePane = async () => (await page.locator(".flyout:popover-open .slide").boundingBox())!;
    for (const [opener, expected] of [
        [startButton(page), { width: 640, left: (width - 640) / 2 }],
        [quickSettings(page), { width: 360, left: width - 372 }],
        [clock(page), { width: 336, left: width - 348 }],
    ] as const) {
        await opener.click();
        const box = await visiblePane();
        expect({ width: box.width, left: box.x }).toEqual(expected);
        expect(height - box.y - box.height).toBe(60);
    }
    await startButton(page).click();
    const start = await visiblePane();
    for (const name of [shell.start.pinned, shell.start.recommended]) {
        const text = await page.getByRole("heading", { name }).evaluate(heading => {
            const range = document.createRange();
            range.selectNodeContents(heading);
            return range.getBoundingClientRect().left;
        });
        expect(text - start.x).toBeCloseTo(63, 0);
    }
    const drawn = await page
        .locator(".taskbar [popovertarget=start] use, .taskbar [data-app] use")
        .evaluateAll(icons => icons.map(icon => Math.round(icon.getBoundingClientRect().width)));
    expect(drawn).toHaveLength(3);
    expect(Math.min(...drawn)).toBeGreaterThanOrEqual(23);
    const network = page.locator(".taskbar [popovertarget=quick-settings] use").first();
    expect((await network.boundingBox())!.width).toBeCloseTo(16, 0);

    await hiddenIcons(page).click();
    const [box, opener] = [await visiblePane(), (await hiddenIcons(page).boundingBox())!];
    expect([box.width, box.height]).toEqual([50, 50]);
    expect(box.x + box.width / 2).toBeCloseTo(opener.x + opener.width / 2, 0);

    const bar = await page.locator(".taskbar").evaluate(bar => {
        const box = (selector: string) => bar.querySelector(selector)!.getBoundingClientRect();
        const [start, last] = [box("[popovertarget=start]"), box("[data-app]:last-of-type")];
        return { height: bar.clientHeight + 1, centre: (start.left + last.right) / 2 };
    });
    expect(bar.height).toBe(48);
    expect(bar.centre).toBeCloseTo(width / 2, 0);
    const centres = await page.locator("[data-tray]").evaluateAll(icons =>
        icons.map(icon => {
            const { left, width } = icon.getBoundingClientRect();
            return left + width / 2;
        }),
    );
    centres.slice(1).forEach((centre, i) => expect(centre - centres[i]).toBeCloseTo(32, 1));
});

test("panels slide from behind the taskbar unless motion is reduced", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const firstShift = () =>
        page.evaluate(() => {
            const panel = document.querySelector<HTMLElement>("#start")!;
            panel.showPopover();
            const slide = panel.querySelector(".slide")!;
            const shift = slide.getAnimations().length;
            panel.hidePopover();
            return shift;
        });
    expect(await firstShift()).toBe(1);
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await firstShift()).toBe(0);
    const clipped = await page.locator("#start").evaluate(panel => getComputedStyle(panel).overflowY);
    expect(clipped).toBe("clip");
});

test("the Start menu opens every widget and links to the downloads", async ({ page }) => {
    await page.goto("/");
    const menu = panel(page, shell.start.label);
    for (const { id, name } of widgets) {
        await startButton(page).click();
        await menu.getByRole("button", { name }).click();
        await expectOnlyPanel(page);
        await expect(windowOf(page, id)).toBeFocused();
    }
    await startButton(page).click();
    const links = await menu.getByRole("link").evaluateAll(links => links.map(link => link.getAttribute("href")));
    expect(links).toEqual([...home.actions.map(({ href }) => href), home.credits.href]);
    const opened = page.context().waitForEvent("page");
    await page.context().route(home.actions[0].href, route => route.fulfill({ body: "" }));
    await menu
        .getByRole("link")
        .first()
        .click({ modifiers: ["Shift"] });
    await (await opened).close();
    await expectOnlyPanel(page);
});

test("both switches stop and resume the wallpaper and always agree", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await expect(wallpaper(page)).toHaveAttribute("data-wallpaper", "running");
    const switchIn = (name: string) =>
        panel(page, name).getByRole("button", { name: shell.quickSettings.wallpaper, exact: true });
    const [tile, icon] = [switchIn(shell.quickSettings.label), switchIn(shell.hiddenIcons)];
    await quickSettings(page).click();
    await expect(tile).toHaveAttribute("aria-pressed", "true");
    await tile.click();
    await expect(tile).toHaveAttribute("aria-pressed", "false");
    await expect(wallpaper(page)).toHaveAttribute("data-wallpaper", "paused");
    await hiddenIcons(page).click();
    await expect(icon).toHaveAttribute("aria-pressed", "false");
    await icon.click();
    await expect(icon).toHaveAttribute("aria-pressed", "true");
    await expect(wallpaper(page)).toHaveAttribute("data-wallpaper", "running");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(icon).toHaveAttribute("aria-pressed", "false");
});

test("the scan lines and the brightness change only the wallpaper", async ({ page }) => {
    await page.goto("/");
    await quickSettings(page).click();
    const [lines, dim] = [page.locator(".scanlines"), page.locator(".dim")];
    const tile = page.getByRole("button", { name: shell.quickSettings.scanlines });
    await expect(lines).toBeVisible();
    await tile.click();
    await expect(tile).toHaveAttribute("aria-pressed", "false");
    await expect(lines).toBeHidden();
    await tile.click();
    await expect(tile).toHaveAttribute("aria-pressed", "true");
    await expect(lines).toBeVisible();

    const slider = page.getByRole("slider", { name: shell.quickSettings.brightness });
    await expect(dim).toHaveCSS("opacity", "0");
    await slider.fill("50");
    await expect(dim).toHaveCSS("opacity", "0.4");
    await slider.press("Home");
    await expect(dim).toHaveCSS("opacity", "0.8");
    await slider.press("End");
    await expect(dim).toHaveCSS("opacity", "0");
    const order = await page.evaluate(() => {
        const [scene, dim] = [".scene", ".dim"].map(name => document.querySelector(name)!);
        return {
            above: Boolean(scene.compareDocumentPosition(dim) & Node.DOCUMENT_POSITION_FOLLOWING),
            levels: [scene, dim].map(layer => getComputedStyle(layer).zIndex),
        };
    });
    expect(order).toEqual({ above: true, levels: ["-10", "-10"] });
});

for (const { locale, time, date, sunday } of [
    { locale: "en-US", time: /^3:40\sPM$/, date: "12/28/2026", sunday: 0 },
    { locale: "es-ES", time: /^15:40$/, date: "28/12/2026", sunday: 6 },
]) {
    test.describe(`with the region ${locale}`, () => {
        test.use({ locale });

        test("the clock and the calendar follow the visitor", async ({ page }) => {
            await page.clock.setFixedTime(NOW);
            await page.goto("/");
            await expect(page.locator("[data-time]")).toHaveText(time);
            await expect(page.locator("[data-date]")).toHaveText(date);
            await clock(page).click();
            await expect(page.locator("[data-long-date]")).toHaveText("Monday, December 28");
            await expect(page.locator("[data-calendar] th").nth(sunday)).toHaveAttribute("abbr", "Sunday");
        });
    });
}

test("the calendar marks today and moves by months with the arrows and the wheel", async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await page.goto("/");
    await clock(page).click();
    const today = page.locator("[data-calendar] td[aria-current=date]");
    await expect(today).toHaveText("28");
    await expect(page.locator("[data-calendar] td")).toHaveCount(42);
    const overflow = ({ scrollHeight, clientHeight }: Element) => scrollHeight - clientHeight;
    expect(await page.locator("[data-calendar]").evaluate(overflow)).toBe(0);
    await page.getByRole("button", { name: shell.notifications.next }).click();
    await expect(month(page)).toHaveText("January 2027");
    await expect(page.locator("[data-calendar] td:not(.outside)")).toHaveCount(31);
    for (const name of ["December 2026", "November 2026"]) {
        await page.getByRole("button", { name: shell.notifications.previous }).click();
        await expect(month(page)).toHaveText(name);
    }
    await expect(page.locator("[data-calendar] td:not(.outside)")).toHaveCount(30);
    await expect(today).toHaveCount(0);
    await page.locator("[data-calendar] table").hover();
    await page.mouse.wheel(0, 100);
    await expect(month(page)).toHaveText("December 2026");

    const fold = page.getByRole("button", { name: shell.notifications.collapse });
    await fold.click();
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("[data-calendar] table")).toBeHidden();
    await fold.click();
    await expect(page.locator("[data-calendar] table")).toBeVisible();
    await page.mouse.wheel(0, 100);
    await page.keyboard.press("Escape");
    await clock(page).click();
    await expect(month(page)).toHaveText("December 2026");
});

test("the wheel scrolls the calendar when it does not fit", async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto("/");
    await clock(page).click();
    await page.locator("[data-calendar] table").hover();
    await page.mouse.wheel(0, 100);
    await expect.poll(() => page.locator("[data-calendar]").evaluate(({ scrollTop }) => scrollTop)).toBeGreaterThan(20);
    await expect(month(page)).toHaveText("December 2026");
});

test("the clock and today change with the time", async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 11, 31, 23, 58, 30) });
    await page.goto("/");
    await expect(page.locator("[data-date]")).toHaveText("12/31/2026");
    await page.clock.runFor(95_000);
    await expect(page.locator("[data-time]")).toHaveText(/^12:00\sAM$/);
    await expect(page.locator("[data-date]")).toHaveText("1/1/2027");
    await clock(page).click();
    await expect(page.locator("[data-calendar] td[aria-current=date]")).toHaveText("1");
});

test("everything can be reached with the keyboard, in order and with visible focus", async ({ page }) => {
    await page.goto("/");
    const names: string[] = [];
    for (let i = 0; i < 11 + widgets.length; i++) {
        await page.keyboard.press("Tab");
        const focused = await page.evaluate(() => {
            const element = document.activeElement!;
            const outlines = [undefined, "::before"].map(pseudo => getComputedStyle(element, pseudo));
            const visible = outlines.some(
                ({ outlineStyle, outlineWidth, outlineColor }) =>
                    outlineStyle === "solid" && outlineWidth === "2px" && !outlineColor.endsWith(" 0)"),
            );
            return {
                name: element.outerHTML.match(
                    /data-(?:tray="\w+|refresh|close|clock|app)|popovertarget="[\w-]+|href="[^"]+/,
                )![0],
                visible,
            };
        });
        expect(focused).toEqual({ name: focused.name, visible: true });
        names.push(focused.name);
    }
    const [release, repository] = home.actions.map(({ href }) => `href="${href}`);
    expect(names).toEqual([
        release,
        repository,
        "data-refresh",
        "data-close",
        `href="${home.credits.href}`,
        'popovertarget="start',
        release,
        repository,
        'popovertarget="hidden-icons',
        ...widgets.map(({ id }) => `data-tray="${id}`).toReversed(),
        'popovertarget="quick-settings',
        'popovertarget="calendar',
    ]);
});

test("states stay visible with forced colours", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/");
    await expect(page.locator(".scene")).toBeHidden();
    await expect(page.locator(".dim")).toBeHidden();
    const highlight = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement("i"));
        probe.style.cssText = "forced-color-adjust: none; background: Highlight";
        return getComputedStyle(probe).backgroundColor;
    });
    await quickSettings(page).click();
    await expect(page.locator("[data-scanlines-switch]")).toHaveCSS("background-color", highlight);
    await clock(page).click();
    await expect(page.locator("[aria-current=date] time")).toHaveCSS("background-color", highlight);
    await iconOf(page, widgets[1].id).click({ button: "right" });
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("[role=menuitem]:focus")).toHaveCSS("background-color", highlight);
});
