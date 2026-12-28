import { readdirSync, readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import shell from "../../src/content/desktop/shell.json" with { type: "json" };

interface Widget {
    id: string;
    order: number;
    name: string;
    tooltipName: string;
    popupTitle: string;
    accent: string;
    accentHover: string;
    labelColor?: string;
    windows: { label: string; shortLabel: string; percent: number; resetsIn: number }[];
    details: string[];
}

const folder = "src/content/widgets";

export const widgets = readdirSync(folder)
    .map((file): Widget => ({
        id: file.replace(".json", ""),
        ...JSON.parse(readFileSync(`${folder}/${file}`, "utf8")),
    }))
    .sort((a, b) => a.order - b.order);

export const windowOf = (page: Page, id: string) => page.locator(`[data-window="${id}"]`);
export const contentOf = (page: Page, id: string) => windowOf(page, id).locator("[data-content]");
export const iconOf = (page: Page, id: string) => page.locator(`[data-tray="${id}"]`);
export const closeButton = (page: Page, id: string) =>
    windowOf(page, id).getByRole("button", { name: shell.window.close });
export const refreshButton = (page: Page, id: string) =>
    windowOf(page, id).getByRole("button", { name: shell.window.refresh });
export const startButton = (page: Page) => page.getByRole("button", { name: shell.start.label, exact: true });
export const wallpaper = (page: Page) => page.locator("html");

export async function openWidget(page: Page, id: string) {
    await iconOf(page, id).click();
    await expectSettled(page, id);
}

export async function expectSettled(page: Page, id: string) {
    await expect(windowOf(page, id)).toBeVisible();
    await expect.poll(() => windowOf(page, id).evaluate(popup => popup.getAnimations().length)).toBe(0);
}

export async function expectOpenWindows(page: Page, ids: string[]) {
    for (const { id } of widgets) await expect(windowOf(page, id)).toBeVisible({ visible: ids.includes(id) });
}

export async function boxOf(page: Page, id: string) {
    return (await windowOf(page, id).boundingBox())!;
}

export const topWindow = (page: Page) =>
    page.locator("[data-window]:visible").evaluateAll(popups => {
        const level = (popup: Element) => Number(getComputedStyle(popup).zIndex);
        return popups.toSorted((a, b) => level(b) - level(a))[0]?.getAttribute("data-window");
    });
