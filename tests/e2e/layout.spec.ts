import { expect, test, type Page } from "@playwright/test";
import notFound from "../../src/content/pages/404.json" with { type: "json" };
import home from "../../src/content/pages/index.json" with { type: "json" };
import { boxOf, closeButton, openWidget, widgets, windowOf } from "./content";
import { auditLayout, openAtRest, setTextSize, SINGLE_VIEW_SIZES, titleInk } from "./layout";

const SCROLLING_SIZES = [
    [320, 568],
    [390, 664],
    [720, 450],
    [844, 390],
];
const LARGE_TEXT_SIZES = [
    [1440, 900],
    [1024, 768],
    [768, 1024],
    [390, 844],
];

const first = widgets[0];
const homeTexts = [
    ...home.heading,
    home.script,
    home.lead,
    ...home.actions.map(({ label }) => label),
    ...widgets.map(({ windows }) => String(windows[0].percent)),
    first.popupTitle,
    ...first.windows.flatMap(({ label, percent }) => [label, `${percent}%`]),
    home.credits.label,
];
const notFoundTexts = [
    ...notFound.heading,
    notFound.script,
    notFound.popupTitle,
    notFound.lead,
    notFound.description,
    ...notFound.actions.map(({ label }) => label),
    home.credits.label,
];

async function expectCleanLayout(page: Page, texts: string[]) {
    const layout = await auditLayout(page);
    expect(layout).toMatchObject({ cut: [], collisions: [], withoutPanel: [] });
    expect(texts.filter(text => !layout.texts.includes(text))).toEqual([]);
    expect(layout.overflow.x).toBe(0);
    return layout.overflow.y;
}

async function expectCleanTitle(page: Page) {
    await page.evaluate(() => scrollTo(0, 0));
    const [chrome, script] = [await titleInk(page, "chrome"), await titleInk(page, "script")];
    const width = await page.evaluate(() => innerWidth);
    expect(Math.min(chrome.left, script.left)).toBeGreaterThanOrEqual(0);
    expect(Math.max(chrome.right, script.right)).toBeLessThanOrEqual(width);
    expect(script.bottom > chrome.bottom || script.left > chrome.right).toBe(true);
    const panels = await page
        .locator(".brief, [data-window]:visible, main .bg-window")
        .evaluateAll(panels => panels.map(panel => panel.getBoundingClientRect().toJSON() as DOMRect));
    for (const panel of panels) {
        const above = script.bottom <= panel.top + 1;
        const beside = Math.max(script.right, chrome.right) <= panel.left + 1;
        expect(above || beside).toBe(true);
    }
}

async function expectScrollsTo(page: Page, end: number) {
    await page.evaluate(() => scrollTo(0, 0));
    await page.mouse.move(100, 100);
    await page.mouse.wheel(0, 9000);
    await expect.poll(() => page.evaluate(() => Math.ceil(scrollY))).toBeGreaterThanOrEqual(end);
}

async function expectEveryWindowInside(page: Page) {
    for (const { id, windows } of widgets) {
        await openWidget(page, id);
        const popup = windowOf(page, id);
        const box = await boxOf(page, id);
        const { width, height } = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y + (await page.evaluate(() => scrollY))).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y).toBeLessThan(height);
        for (const { label } of windows) {
            await popup.getByText(label, { exact: true }).scrollIntoViewIfNeeded();
            await expect(popup.getByText(label, { exact: true })).toBeInViewport({ ratio: 0.99 });
        }
        expect(await popup.evaluate(popup => popup.scrollWidth - popup.clientWidth)).toBe(0);
        await closeButton(page, id).click();
    }
}

async function expectPanelsInside(page: Page) {
    for (const opener of await page.locator("[popovertarget]:visible").all()) {
        await opener.click();
        const panel = page.locator(`#${await opener.getAttribute("popovertarget")} .slide`);
        await expect(panel).toBeInViewport({ ratio: 1 });
        const hidden = await panel.evaluate(panel =>
            [panel, ...panel.querySelectorAll("*")]
                .filter(part => part.scrollWidth > part.clientWidth + 1 && part.clientWidth > 1)
                .map(part => part.outerHTML.slice(0, 80)),
        );
        expect(hidden).toEqual([]);
        await page.keyboard.press("Escape");
    }
}

for (const [width, height] of [...SINGLE_VIEW_SIZES, [844, 390]]) {
    test(`the title stays clear of the sun and of the big palm in ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        for (const path of ["/", "/this-page-does-not-exist"]) {
            await openAtRest(page, path);
            const [chrome, script] = [await titleInk(page, "chrome"), await titleInk(page, "script")];
            expect(script.toDisc).toBeGreaterThan(8);
            expect(width - script.right).toBeGreaterThanOrEqual(width / height < 1.5 ? 24 : 16);
            expect([chrome.onCrown, script.onCrown]).toEqual([0, 0]);
        }
    });
}

for (const [width, height] of SINGLE_VIEW_SIZES) {
    test(`both pages fit in ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await openAtRest(page, "/");
        expect(await expectCleanLayout(page, homeTexts)).toBe(0);
        await expectCleanTitle(page);
        await expectEveryWindowInside(page);
        await expectPanelsInside(page);
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);
        await openAtRest(page, "/this-page-does-not-exist");
        expect(await expectCleanLayout(page, notFoundTexts)).toBe(0);
        await expectCleanTitle(page);
    });
}

for (const [width, height] of SCROLLING_SIZES) {
    test(`both pages can be read by scrolling in ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await openAtRest(page, "/");
        const scroll = await expectCleanLayout(page, homeTexts);
        await expectCleanTitle(page);
        await expectScrollsTo(page, scroll);
        await expectEveryWindowInside(page);
        await expectPanelsInside(page);
        await openAtRest(page, "/this-page-does-not-exist");
        const notFoundScroll = await expectCleanLayout(page, notFoundTexts);
        await expectCleanTitle(page);
        await expectScrollsTo(page, notFoundScroll);
    });
}

for (const [width, height] of LARGE_TEXT_SIZES) {
    test(`both pages grow with the browser text size in ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await openAtRest(page, "/");
        const textSize = () => page.getByText(home.lead).evaluate(text => parseFloat(getComputedStyle(text).fontSize));
        const usual = await textSize();
        await setTextSize(page, 32);
        await openAtRest(page, "/");
        expect(await textSize()).toBeGreaterThan(usual * 1.7);
        const scroll = await expectCleanLayout(page, homeTexts);
        await expectCleanTitle(page);
        await expectScrollsTo(page, scroll);
        const first = windowOf(page, widgets[0].id);
        expect(await first.evaluate(popup => popup.scrollHeight - popup.clientHeight)).toBe(0);
        await expectEveryWindowInside(page);
        await expectPanelsInside(page);
        await openAtRest(page, "/this-page-does-not-exist");
        const notFoundScroll = await expectCleanLayout(page, notFoundTexts);
        await expectCleanTitle(page);
        await expectScrollsTo(page, notFoundScroll);
    });
}
