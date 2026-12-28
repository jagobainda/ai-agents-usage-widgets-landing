import type { Page } from "@playwright/test";

export const SINGLE_VIEW_SIZES = [
    [2560, 1440],
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1280, 720],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [360, 740],
];

export async function openAtRest(page: Page, path: string) {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
}

export async function setTextSize(page: Page, standard: number) {
    const session = await page.context().newCDPSession(page);
    await session.send("Page.enable");
    await session.send("Page.setFontSizes", { fontSizes: { standard } });
}

export function auditLayout(page: Page) {
    return page.evaluate(() => {
        const TOLERANCE = 1;
        const EMPTY_LINE_BOX = 0.2;
        const READABLE_PANEL = 0.7;

        const root = document.documentElement;
        const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
        const opacityOf = (colour: string) => {
            canvas.clearRect(0, 0, 1, 1);
            canvas.fillStyle = colour;
            canvas.fillRect(0, 0, 1, 1);
            return canvas.getImageData(0, 0, 1, 1).data[3] / 255;
        };
        const isOnPanel = (element: Element): boolean =>
            opacityOf(getComputedStyle(element).backgroundColor) >= READABLE_PANEL ||
            (element !== document.body && isOnPanel(element.parentElement!));
        const textNodes = (element: Element) =>
            [...element.childNodes].filter(({ nodeType, textContent }) => nodeType === 3 && textContent?.trim());
        const linesOf = (element: Element) =>
            textNodes(element).flatMap(node => {
                const range = document.createRange();
                range.selectNodeContents(node);
                return [...range.getClientRects()].map(
                    ({ x, y, width, height }) =>
                        new DOMRect(
                            x + scrollX,
                            y + scrollY + height * EMPTY_LINE_BOX,
                            width,
                            height * (1 - 2 * EMPTY_LINE_BOX),
                        ),
                );
            });
        const overlap = (a: DOMRect, b: DOMRect) =>
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > TOLERANCE &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > TOLERANCE;
        const nameOf = (element: Element) =>
            textNodes(element)
                .map(({ textContent }) => textContent)
                .join("")
                .trim()
                .replace(/\s+/g, " ") || element.className;

        const visible = [...document.querySelectorAll("body *")].filter(
            element =>
                element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
                !element.closest("[aria-hidden], .sr-only"),
        );
        const texts = visible
            .filter(element => textNodes(element).length > 0)
            .map(element => ({ element, lines: linesOf(element) }));
        const reading = texts.filter(({ element }) => !element.closest("h1"));
        const isCut = (element: Element) => {
            const { left, right, top, bottom } = element.getBoundingClientRect();
            return (
                left < -TOLERANCE ||
                right > innerWidth + TOLERANCE ||
                top + scrollY < -TOLERANCE ||
                bottom + scrollY > root.scrollHeight + TOLERANCE ||
                (textNodes(element).length > 0 &&
                    element.clientWidth > 0 &&
                    element.scrollWidth > element.clientWidth + TOLERANCE)
            );
        };
        return {
            overflow: { x: root.scrollWidth - innerWidth, y: root.scrollHeight - innerHeight },
            texts: texts.map(({ element }) => nameOf(element)),
            cut: visible.filter(element => !element.closest("h1") && isCut(element)).map(nameOf),
            withoutPanel: reading.filter(({ element }) => !isOnPanel(element)).map(({ element }) => nameOf(element)),
            collisions: reading.flatMap((a, i) =>
                reading
                    .slice(i + 1)
                    .filter(b => a.lines.some(line => b.lines.some(other => overlap(line, other))))
                    .map(b => `${nameOf(a.element)} / ${nameOf(b.element)}`),
            ),
        };
    });
}

const CROWN_HEIGHT = 96;

export async function titleInk(page: Page, line: "chrome" | "script") {
    const style = await page.addStyleTag({
        content: `
            body { background: #fff !important; }
            body * { visibility: hidden !important; }
            h1 .${line} {
                visibility: visible !important;
                background: none !important;
                color: #000 !important;
                filter: none !important;
                text-shadow: none !important;
            }`,
    });
    const image = (await page.screenshot({ fullPage: true })).toString("base64");
    await style.evaluate(element => (element as HTMLElement).remove());
    return page.evaluate(
        async ({ image, CROWN_HEIGHT }) => {
            const picture = new Image();
            picture.src = `data:image/png;base64,${image}`;
            await picture.decode();
            const { width, height } = picture;
            const canvas = document.createElement("canvas");
            Object.assign(canvas, { width, height });
            const context = canvas.getContext("2d")!;
            context.drawImage(picture, 0, 0);
            const { data } = context.getImageData(0, 0, width, height);
            const view = document.querySelector<SVGSVGElement>("svg.view")!.getScreenCTM()!;
            const disc = document.querySelector<SVGCircleElement>("#sun-disc circle")!;
            const centre = new DOMPoint(disc.cx.baseVal.value, disc.cy.baseVal.value).matrixTransform(view);
            const radius = disc.r.baseVal.value * view.a;
            const palm = document.querySelector<SVGPathElement>("#palm-0")!;
            const crownEnd = new DOMPoint(0, palm.getBBox().y + CROWN_HEIGHT).matrixTransform(view).y;
            context.setTransform(view);
            const shape = new Path2D(palm.getAttribute("d")!);
            const ink = { left: width, right: 0, top: height, bottom: 0, toDisc: Infinity, onCrown: 0 };
            for (let i = 0; i < width * height; i++) {
                if (data[i * 4] > 128) continue;
                const x = i % width;
                const y = Math.floor(i / width);
                ink.left = Math.min(ink.left, x);
                ink.right = Math.max(ink.right, x + 1);
                ink.top = Math.min(ink.top, y);
                ink.bottom = Math.max(ink.bottom, y + 1);
                ink.toDisc = Math.min(ink.toDisc, Math.hypot(x - centre.x, y - centre.y) - radius);
                if (y < crownEnd && context.isPointInPath(shape, x, y)) ink.onCrown++;
            }
            return ink;
        },
        { image, CROWN_HEIGHT },
    );
}
