import { expect, test, type Page } from "@playwright/test";
import notFound from "../../src/content/pages/404.json" with { type: "json" };
import home from "../../src/content/pages/index.json" with { type: "json" };
import { expectOpenPopup, popupTexts, widgets } from "./content";
import { auditLayout, openAtRest, setTextSize, SINGLE_VIEW_SIZES, titleInk } from "./layout";

const SCROLLING_SIZES = [
    [320, 568],
    [390, 664],
    [720, 450],
];
const LARGE_TEXT_SIZES = [
    [1440, 900],
    [1024, 768],
    [768, 1024],
    [390, 844],
];

const homeTexts = [
    ...home.heading,
    home.script,
    home.lead,
    home.note,
    ...home.actions.map(({ label }) => label),
    ...widgets.map(({ name }) => name),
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
    expect(script.bottom).toBeGreaterThan(chrome.bottom);
    const panels = await page
        .locator(".brief, .frame:visible")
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

async function checkEveryWidget(page: Page) {
    const heights = new Set<number>();
    for (const [i, widget] of widgets.entries()) {
        await page.getByRole("radio").nth(i).check();
        await expectOpenPopup(page, i);
        heights.add(await expectCleanLayout(page, [...homeTexts, ...popupTexts(widget)]));
    }
    expect(heights.size).toBe(1);
    return [...heights][0];
}

for (const [width, height] of SINGLE_VIEW_SIZES) {
    test(`both pages fit in ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await openAtRest(page, "/");
        expect(await checkEveryWidget(page)).toBe(0);
        await expectCleanTitle(page);
        await openAtRest(page, "/this-page-does-not-exist");
        expect(await expectCleanLayout(page, notFoundTexts)).toBe(0);
        await expectCleanTitle(page);
    });
}

for (const [width, height] of SCROLLING_SIZES) {
    test(`both pages can be read by scrolling in ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await openAtRest(page, "/");
        const scroll = await checkEveryWidget(page);
        expect(scroll).toBeGreaterThan(0);
        await expectCleanTitle(page);
        await expectScrollsTo(page, scroll);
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
        const scroll = await checkEveryWidget(page);
        await expectCleanTitle(page);
        await expectScrollsTo(page, scroll);
        await openAtRest(page, "/this-page-does-not-exist");
        const notFoundScroll = await expectCleanLayout(page, notFoundTexts);
        await expectCleanTitle(page);
        await expectScrollsTo(page, notFoundScroll);
    });
}
