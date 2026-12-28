import { resetsText, tooltipText, updatedText, type Limit } from "../lib/usage";

const REFRESH_INTERVAL = 60_000;
const BUTTONS_WIDTH = 76;
const REACHABLE = 96;

const desktop = document.querySelector<HTMLElement>("[data-desktop]")!;
const windows = [...desktop.querySelectorAll<HTMLElement>("[data-window]")];
const icons = [...desktop.querySelectorAll<HTMLElement>("[data-tray]")];
const draggable = window.matchMedia("(width >= 48rem)");
const loadedAt = Date.now();

const windowOf = (id: string) => windows.find(({ dataset }) => dataset.window === id)!;
const iconOf = (id: string) => icons.find(({ dataset }) => dataset.tray === id)!;
const activeWindow = () => windows.findLast(({ hidden }) => !hidden);
const between = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));

function raise(popup: HTMLElement) {
    windows.push(...windows.splice(windows.indexOf(popup), 1));
    windows.forEach(({ style }, i) => (style.zIndex = String(i + 2)));
}

function place(popup: HTMLElement, x: number, y: number) {
    popup.dataset.moved = "";
    popup.style.setProperty("--x", `${x}px`);
    popup.style.setProperty("--y", `${y}px`);
}

function drag(popup: HTMLElement) {
    const titlebar = popup.querySelector<HTMLElement>("[data-titlebar]")!;
    let [grabX, grabY] = [0, 0];
    titlebar.addEventListener("pointerdown", event => {
        if (event.button || !draggable.matches || (event.target as Element).closest("button")) return;
        [grabX, grabY] = [popup.offsetLeft - event.clientX, popup.offsetTop - event.clientY];
        titlebar.setPointerCapture(event.pointerId);
    });
    titlebar.addEventListener("pointermove", ({ pointerId, clientX, clientY }) => {
        if (!titlebar.hasPointerCapture(pointerId)) return;
        const left = REACHABLE - popup.offsetWidth + BUTTONS_WIDTH;
        place(
            popup,
            between(clientX + grabX, left, desktop.clientWidth - REACHABLE),
            between(clientY + grabY, 0, desktop.clientHeight - titlebar.offsetHeight),
        );
    });
}

function keepInside(popup: HTMLElement) {
    if (popup.hidden || !("moved" in popup.dataset) || !draggable.matches) return;
    place(
        popup,
        between(popup.offsetLeft, 0, Math.max(0, desktop.clientWidth - popup.offsetWidth)),
        between(popup.offsetTop, 0, Math.max(0, desktop.clientHeight - popup.offsetHeight)),
    );
}

function closeWindow(popup: HTMLElement) {
    const focused = popup.contains(document.activeElement);
    popup.hidden = true;
    if (focused) (activeWindow() ?? iconOf(popup.dataset.window!)).focus();
}

export function openWindow(id: string) {
    const popup = windowOf(id);
    iconOf(id).hidden = false;
    if (popup.hidden) delete popup.dataset.moved;
    popup.hidden = false;
    raise(popup);
    popup.focus();
}

export function refresh(id: string) {
    const [popup, icon] = [windowOf(id), iconOf(id)];
    const elapsed = Math.floor((Date.now() - loadedAt) / 60_000);
    popup.querySelector("[data-updated]")!.textContent = updatedText(new Date().toTimeString().slice(0, 8));
    for (const line of popup.querySelectorAll<HTMLElement>("[data-resets-in]")) {
        line.textContent = resetsText(Number(line.dataset.resetsIn) - elapsed);
    }
    const limits: Limit[] = JSON.parse(icon.dataset.limits!);
    icon.dataset.tooltip = tooltipText(icon.dataset.name!, limits, elapsed);
    icon.setAttribute("aria-label", icon.dataset.tooltip);
}

export function quit(id: string) {
    windowOf(id).hidden = true;
    iconOf(id).hidden = true;
}

function allowKeyboardScroll(content: Element) {
    if (content.scrollHeight > content.clientHeight) content.setAttribute("tabindex", "0");
    else content.removeAttribute("tabindex");
}

const refreshAll = () => icons.forEach(({ dataset }) => refresh(dataset.tray!));

for (const popup of windows) {
    drag(popup);
    popup.addEventListener("pointerdown", () => raise(popup));
    popup.addEventListener("focusin", () => raise(popup));
    popup.querySelector("[data-close]")!.addEventListener("click", () => closeWindow(popup));
    popup.querySelector("[data-refresh]")!.addEventListener("click", () => refresh(popup.dataset.window!));
}

document.addEventListener(
    "keydown",
    ({ key }) => {
        const popup = activeWindow();
        if (key === "Escape" && popup && !document.querySelector(":popover-open")) closeWindow(popup);
    },
    true,
);
for (const content of desktop.querySelectorAll("[data-content]")) {
    const observer = new ResizeObserver(() => allowKeyboardScroll(content));
    [content, content.firstElementChild!].forEach(box => observer.observe(box));
}
new ResizeObserver(() => windows.forEach(keepInside)).observe(desktop);
setInterval(refreshAll, REFRESH_INTERVAL);
refreshAll();
