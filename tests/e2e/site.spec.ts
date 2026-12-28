import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import notFound from "../../src/content/pages/404.json" with { type: "json" };
import shell from "../../src/content/desktop/shell.json" with { type: "json" };
import home from "../../src/content/pages/index.json" with { type: "json" };
import { serializeJsonLd, SITE_URL } from "../../src/lib/seo";
import { iconOf, openWidget, startButton, widgets } from "./content";
import { openAtRest } from "./layout";

const MISSING_PATH = "/this-page-does-not-exist";

async function expectAccessible(page: Page) {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
}

async function checkPage(page: Page) {
    await expect(page).toHaveTitle(/\S/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /\S/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/\S/);
    await expectAccessible(page);
}

async function watchProblems(page: Page, baseURL: string | undefined) {
    const problems = {
        errors: [] as { text: string; url: string }[],
        failed: [] as string[],
        external: [] as string[],
    };
    page.on("pageerror", error => problems.errors.push({ text: error.message, url: page.url() }));
    page.on("console", message => {
        if (message.type() === "error") problems.errors.push({ text: message.text(), url: message.location().url });
    });
    page.on("requestfailed", request => problems.failed.push(request.url()));
    page.on("response", response => {
        if (!response.ok() && !response.request().isNavigationRequest()) problems.failed.push(response.url());
    });
    await page.route(
        url => url.origin !== baseURL,
        route => {
            problems.external.push(route.request().url());
            return route.abort();
        },
    );
    return problems;
}

test("home loads without console errors or third-party requests", async ({ page, baseURL }) => {
    const problems = await watchProblems(page, baseURL);
    expect((await page.goto("/", { waitUntil: "networkidle" }))?.status()).toBe(200);
    await checkPage(page);
    expect(problems).toEqual({ errors: [], failed: [], external: [] });
});

test("unknown routes return a noindex 404", async ({ page, baseURL }) => {
    const problems = await watchProblems(page, baseURL);
    expect((await page.goto(MISSING_PATH, { waitUntil: "networkidle" }))?.status()).toBe(404);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    await expect(page.locator('link[rel="canonical"], meta[property^="og:"]')).toHaveCount(0);
    await checkPage(page);
    const expectedError = { text: expect.stringContaining("404"), url: new URL(MISSING_PATH, baseURL).href };
    expect(problems).toEqual({ errors: [expectedError], failed: [], external: [] });
});

test("JSON-LD cannot close its script element", async ({ page }) => {
    const data = { name: "</script><script>document.title = 'injected'</script>" };
    await page.setContent(`<title>safe</title><script type="application/ld+json">${serializeJsonLd(data)}</script>`);
    const scripts = page.locator("script");
    await expect(scripts).toHaveCount(1);
    expect(JSON.parse(await scripts.innerHTML())).toEqual(data);
    await expect(page).toHaveTitle("safe");
});

test("the structured data describes the product without a version, a price or a rating", async ({ page }) => {
    await page.goto("/");
    const data = JSON.parse(await page.locator('script[type="application/ld+json"]').innerHTML());
    expect(data).toEqual({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: home.heading.join(" "),
        description: home.description,
        url: `${SITE_URL}/`,
        downloadUrl: home.actions[0].href,
        operatingSystem: "Windows",
        applicationCategory: "DeveloperApplication",
        license: expect.stringContaining(home.actions[1].href),
        author: { "@type": "Person", name: home.credits.label, url: home.credits.href },
    });
});

test("downloads open in a new tab and say so, and the credits stay as they were", async ({ page }) => {
    await page.goto("/");
    const [release, repository] = home.actions.map(({ href }) => href);
    expect(release).toBe(`${repository}/releases/latest`);
    const external = page.locator(`a[href="${release}"], a[href="${repository}"]`);
    await expect(external).toHaveCount(6);
    for (const link of await external.all()) {
        await expect(link).toHaveAttribute("target", "_blank");
        await expect(link).toHaveAttribute("rel", "noopener");
        await expect(link).toContainText(shell.newTab);
    }
    for (const { label, href } of home.actions) {
        await expect(page.locator(".brief").getByRole("link", { name: label })).toHaveAttribute("href", href);
    }
    await expect(page.getByRole("link", { name: home.credits.label })).toHaveAttribute("href", home.credits.href);
    expect(await page.locator("body").innerText()).not.toMatch(/\bv?\d+\.\d+/);

    await page.goto(MISSING_PATH);
    await page.getByRole("link", { name: notFound.actions[0].label }).click();
    await expect(page).toHaveURL("/");
});

test("search engines and social cards get the copy, the address and the image", async ({ page, request }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(home.title);
    const metadata = {
        'link[rel="canonical"]': ["href", `${SITE_URL}/`],
        'meta[name="description"]': ["content", home.description],
        'meta[property="og:url"]': ["content", `${SITE_URL}/`],
        'meta[property="og:title"]': ["content", home.title],
        'meta[property="og:image"]': ["content", new RegExp(`^${RegExp.escape(SITE_URL)}/`)],
        'meta[property="og:image:alt"]': ["content", home.ogImageAlt],
        'meta[name="twitter:card"]': ["content", "summary_large_image"],
    } as const;
    for (const [selector, [attribute, value]] of Object.entries(metadata)) {
        await expect(page.locator(selector)).toHaveAttribute(attribute, value);
    }

    const image = await page.locator('meta[property="og:image"]').getAttribute("content");
    const icons = await page
        .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
        .evaluateAll(links => links.map(link => link.getAttribute("href")!));
    expect(icons).toHaveLength(3);
    for (const path of [new URL(image!).pathname, ...icons]) {
        const response = await request.get(path);
        expect(response.ok()).toBe(true);
        expect(response.headers()["content-type"]).toMatch(/^image\//);
    }

    expect(await (await request.get("/robots.txt")).text()).toContain(`Sitemap: ${SITE_URL}/sitemap-index.xml`);
    const locations = async (path: string) =>
        [...(await (await request.get(path)).text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(([, location]) => location);
    expect(await locations("/sitemap-index.xml")).toEqual([`${SITE_URL}/sitemap-0.xml`]);
    expect(await locations("/sitemap-0.xml")).toEqual([`${SITE_URL}/`]);
});

test("every icon is a sun without a background", async ({ page, request }) => {
    await page.goto("/");
    const pngs = [await (await request.get("/imgs/favicon/favicon.png")).body()];
    const ico = await (await request.get("/imgs/favicon/favicon.ico")).body();
    for (let entry = 6; entry < 6 + 16 * ico.readUInt16LE(4); entry += 16) {
        const start = ico.readUInt32LE(entry + 12);
        pngs.push(ico.subarray(start, start + ico.readUInt32LE(entry + 8)));
    }
    const icons = await page.evaluate(
        pictures =>
            Promise.all(
                pictures.map(async picture => {
                    const image = new Image();
                    image.src = `data:image/png;base64,${picture}`;
                    await image.decode();
                    const { width, height } = image;
                    const context = new OffscreenCanvas(width, height).getContext("2d")!;
                    context.drawImage(image, 0, 0);
                    const { data } = context.getImageData(0, 0, width, height);
                    const alphaAt = (x: number, y: number) => data[(Math.floor(y) * width + Math.floor(x)) * 4 + 3];
                    const corners = [0, width - 1].flatMap(x => [0, height - 1].map(y => alphaAt(x, y)));
                    return { width, corners, face: alphaAt(width / 2, height / 4) };
                }),
            ),
        pngs.map(png => png.toString("base64")),
    );
    expect(icons).toEqual([512, 16, 32, 48].map(width => ({ width, corners: [0, 0, 0, 0], face: 255 })));
});

test("texts on translucent surfaces have contrast over the brightest wallpaper", async ({ page }) => {
    await openAtRest(page, "/");
    const poor = await page.evaluate(() => {
        const [BRIGHTEST, MINIMUM] = [[45, 226, 255], 4.5];
        const channels = (colour: string) => {
            const [red, green, blue, alpha = 1] = colour.match(/[\d.]+/g)!.map(Number);
            return { colour: [red, green, blue], alpha };
        };
        const mix = (top: number[], bottom: number[], alpha: number) =>
            top.map((channel, i) => channel * alpha + bottom[i] * (1 - alpha));
        const luminance = (colour: number[]) => {
            const [red, green, blue] = colour.map(channel => {
                const value = channel / 255;
                return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
        };
        for (const panel of document.querySelectorAll<HTMLElement>(".flyout")) panel.popover = "manual";
        for (const panel of document.querySelectorAll<HTMLElement>(".flyout")) panel.showPopover();
        return [...document.querySelectorAll<HTMLElement>(".taskbar, .pane, .brief")].flatMap(surface => {
            const { backgroundColor } = getComputedStyle(surface);
            const { colour, alpha } = channels(backgroundColor);
            const background = mix(colour, BRIGHTEST, alpha);
            return [...surface.querySelectorAll<HTMLElement>("*")]
                .filter(
                    element =>
                        element.checkVisibility() &&
                        [...element.childNodes].some(
                            ({ nodeType, data }: Node & { data?: string }) => nodeType === 3 && data!.trim(),
                        ) &&
                        !element.closest(".hot, .line, .sr-only, [aria-current]"),
                )
                .flatMap(element => {
                    const foreground = channels(getComputedStyle(element).color);
                    let opacity = foreground.alpha;
                    for (let parent = element; parent !== surface; parent = parent.parentElement!) {
                        opacity *= Number(getComputedStyle(parent).opacity);
                    }
                    const text = mix(foreground.colour, background, opacity);
                    const [low, high] = [luminance(text), luminance(background)].sort((a, b) => a - b);
                    const contrast = (high + 0.05) / (low + 0.05);
                    return contrast < MINIMUM ? [`${element.textContent.trim()}: ${contrast.toFixed(2)}`] : [];
                });
        });
    });
    expect([...new Set(poor)]).toEqual([]);
});

for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [360, 740],
]) {
    test(`axe finds nothing at ${width}×${height} with every window and panel`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await openAtRest(page, "/");
        await expectAccessible(page);
        for (const { id } of widgets) await openWidget(page, id);
        await expectAccessible(page);
        for (const opener of await page.locator("[popovertarget]:visible").all()) {
            await opener.click();
            await expectAccessible(page);
            await page.keyboard.press("Escape");
        }
        await iconOf(page, widgets[0].id).click({ button: "right" });
        await expect(page.getByRole("menu")).toBeVisible();
        await expectAccessible(page);
        await openAtRest(page, MISSING_PATH);
        await expectAccessible(page);
    });
}

for (const { preference, value, property } of [
    { preference: "prefers-reduced-transparency", value: "reduce", property: "backgroundColor" },
    { preference: "prefers-contrast", value: "more", property: "borderTopColor" },
] as const) {
    test(`${preference} makes every translucent ${property} solid`, async ({ page }) => {
        await openAtRest(page, "/");
        await startButton(page).click();
        const opacities = () =>
            page
                .locator(".taskbar, .taskbar *, .pane, .brief, .brief *")
                .evaluateAll(
                    (elements, property) =>
                        elements.map(element =>
                            Number(/(?:^rgba.*,|\/) ?([\d.]+)\)$/.exec(getComputedStyle(element)[property])?.[1] ?? 1),
                        ),
                    property,
                );
        const translucent = (await opacities()).flatMap((opacity, i) => (opacity > 0 && opacity < 1 ? [i] : []));
        expect(translucent.length).toBeGreaterThan(0);

        const session = await page.context().newCDPSession(page);
        await session.send("Emulation.setEmulatedMedia", { features: [{ name: preference, value }] });
        const preferred = await opacities();
        expect(translucent.map(i => preferred[i])).toEqual(translucent.map(() => 1));
    });
}
