import { expect, test, type Page } from "@playwright/test";

const LONGEST_WITHOUT_CONTROL = 5000;
const PATHS = ["/", "/this-page-does-not-exist"];

const animations = (page: Page) =>
    page.evaluate(() =>
        document
            .getAnimations()
            .filter(animation => animation instanceof CSSAnimation)
            .map(animation => {
                const effect = animation.effect as KeyframeEffect;
                const metadata = ["offset", "computedOffset", "easing", "composite"];
                return {
                    name: animation.animationName,
                    state: animation.playState,
                    end: Number(effect.getComputedTiming().endTime),
                    properties: effect
                        .getKeyframes()
                        .flatMap(frame => Object.keys(frame).filter(key => !metadata.includes(key))),
                };
            }),
    );
const statesByName = async (page: Page) =>
    Object.fromEntries((await animations(page)).map(({ name, state }) => [name, state]));
const everyAnimation = (state: AnimationPlayState) => ({ approach: state, breathe: state, "switch-on": state });

async function setHidden(page: Page, hidden: boolean) {
    await page.evaluate(hidden => {
        Object.defineProperty(document, "hidden", { value: hidden, configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
}

for (const path of PATHS) {
    test(`the ambience of ${path} only moves transform and opacity, and ends`, async ({ page }) => {
        await page.goto(path);
        const running = await animations(page);
        expect(running.length).toBeGreaterThan(10);
        const properties = new Set(running.flatMap(({ properties }) => properties));
        expect([...properties].sort()).toEqual(["opacity", "transform"]);
        for (const { end } of running) expect(end).toBeLessThanOrEqual(LONGEST_WITHOUT_CONTROL);
        await expect.poll(() => animations(page), { timeout: LONGEST_WITHOUT_CONTROL + 3000 }).toEqual([]);
    });
}

test("the ambience waits in a hidden tab and pauses when the tab is hidden", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(document, "hidden", { value: true, configurable: true }));
    await page.goto("/");
    expect(await statesByName(page)).toEqual(everyAnimation("paused"));
    await setHidden(page, false);
    expect(await statesByName(page)).toEqual(everyAnimation("running"));
    await setHidden(page, true);
    expect(await statesByName(page)).toEqual(everyAnimation("paused"));
});

test("reduced motion removes the ambience, also with the page open, and it does not come back", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    expect(await animations(page)).toEqual([]);

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    expect((await animations(page)).length).toBeGreaterThan(10);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveAttribute("data-ambience", "off");
    expect(await animations(page)).toEqual([]);
    await page.evaluate(() =>
        window
            .matchMedia("(prefers-reduced-motion: reduce)")
            .addEventListener("change", () => (document.documentElement.dataset.motionIsBack = "")),
    );
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(page.locator("html")).toHaveAttribute("data-motion-is-back");
    expect(await animations(page)).toEqual([]);
});

test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    for (const path of PATHS) {
        test(`the ambience of ${path} never starts`, async ({ page }) => {
            await page.goto(path);
            const names = await page
                .locator("body *")
                .evaluateAll(elements => elements.map(element => getComputedStyle(element).animationName));
            expect([...new Set(names)]).toEqual(["none"]);
        });
    }
});
