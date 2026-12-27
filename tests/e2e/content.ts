import { readdirSync, readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import home from "../../src/content/pages/index.json" with { type: "json" };

interface Widget {
    order: number;
    name: string;
    popupTitle: string;
    needs: string;
    windows: { label: string; percent: number; resets: string }[];
    details: string[];
    updated: string;
}

const folder = "src/content/widgets";

export const widgets = readdirSync(folder)
    .map((file): Widget => JSON.parse(readFileSync(`${folder}/${file}`, "utf8")))
    .sort((a, b) => a.order - b.order);

export const optionName = ({ name, windows }: Widget) => `${name}, ${windows[0].percent}${home.demo.usedSuffix}`;

export const popupTexts = ({ popupTitle, needs, windows, details, updated }: Widget) => [
    home.demo.exampleLabel,
    needs,
    popupTitle,
    ...windows.flatMap(({ label, percent, resets }) => [label, `${percent}%`, resets]),
    ...details,
    updated,
];

export async function expectOpenPopup(page: Page, i: number) {
    const popups = page.locator("[data-usage]");
    for (const other of widgets.keys()) await expect(popups.nth(other)).toBeVisible({ visible: other === i });
    await expect(popups.nth(i)).toHaveCSS("opacity", "1");
    return popups.nth(i);
}
