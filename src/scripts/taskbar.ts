import { openWindow, quit, refresh } from "./windows";

const LONG_PRESS = 500;
const BOUNCE = [0, -5.5, 1.4, 0].map(y => ({ translate: `0 ${y}px` }));

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const menu = document.querySelector<HTMLElement>("[data-tray-menu]")!;
const items = [...menu.querySelectorAll<HTMLElement>("[role=menuitem]")];
const start = document.querySelector<HTMLElement>("#start")!;
let owner: HTMLElement;

function openMenu(icon: HTMLElement, x: number, y: number, byTouch: boolean) {
    owner = icon;
    menu.toggleAttribute("data-touch", byTouch);
    document.querySelector<HTMLElement>("[popover=auto]:popover-open")?.hidePopover();
    menu.setAttribute("aria-label", icon.dataset.name!);
    if (!menu.matches(":popover-open")) menu.showPopover();
    const { offsetWidth, offsetHeight } = menu;
    menu.style.left = `${Math.max(0, Math.min(x, innerWidth - offsetWidth))}px`;
    menu.style.top = `${Math.max(0, y - offsetHeight)}px`;
}

function closeMenu() {
    menu.hidePopover();
    owner.focus();
}

const commands: Record<string, (id: string) => void> = {
    open: openWindow,
    refresh,
    quit(id) {
        quit(id);
        document.querySelector<HTMLElement>("[popovertarget=start]")!.focus();
    },
};

for (const icon of document.querySelectorAll<HTMLElement>("[data-tray]")) {
    let press = 0;
    let held = false;
    icon.addEventListener("click", () => openWindow(icon.dataset.tray!));
    icon.addEventListener("contextmenu", event => {
        event.preventDefault();
        clearTimeout(press);
        if (held && menu.matches(":popover-open")) return;
        const byTouch = event.pointerType === "touch";
        const byKeyboard = event.button !== 2 && !byTouch;
        const { left, top } = icon.getBoundingClientRect();
        openMenu(icon, byKeyboard ? left : event.clientX, byKeyboard ? top : event.clientY, byTouch);
        (byKeyboard ? items[0] : menu).focus();
    });
    icon.addEventListener("pointerdown", ({ pointerType, clientX, clientY }) => {
        held = false;
        if (pointerType !== "touch") return;
        press = window.setTimeout(() => {
            held = true;
            openMenu(icon, clientX, clientY, true);
            menu.focus();
        }, LONG_PRESS);
    });
    icon.addEventListener("touchend", event => held && event.preventDefault());
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
        icon.addEventListener(type, () => clearTimeout(press));
    }
}

for (const item of items) {
    item.addEventListener("pointermove", () => item.focus());
    item.addEventListener("click", () => {
        closeMenu();
        commands[item.dataset.command!](owner.dataset.tray!);
    });
}

menu.addEventListener("focusout", ({ relatedTarget }) => {
    if (!menu.contains(relatedTarget as Node | null)) menu.hidePopover();
});

menu.addEventListener("keydown", event => {
    const current = items.indexOf(document.activeElement as HTMLElement);
    const letter = items.find(({ textContent }) => textContent.toLowerCase().startsWith(event.key.toLowerCase()));
    const target = {
        ArrowDown: items[(current + 1) % items.length],
        ArrowUp: items.at(current < 0 ? -1 : current - 1),
        Home: items[0],
        End: items.at(-1),
    }[event.key];
    if (event.key === "Escape" || event.key === "Tab") closeMenu();
    else (target ?? letter)?.focus();
    if (target || event.key === "Tab") event.preventDefault();
});

for (const item of start.querySelectorAll<HTMLElement>("a, button")) {
    item.addEventListener("click", () => {
        start.hidePopover();
        if (item.dataset.launch) openWindow(item.dataset.launch);
    });
}

for (const app of document.querySelectorAll<HTMLElement>("[data-app]")) {
    app.addEventListener("click", () => {
        if (!reducedMotion.matches) app.querySelector("svg")!.animate(BOUNCE, { duration: 500, easing: "ease-out" });
    });
}

for (const button of document.querySelectorAll<HTMLElement>("[popovertarget]")) {
    const panel = document.getElementById(button.getAttribute("popovertarget")!)!;
    button.setAttribute("aria-expanded", "false");
    panel.addEventListener("beforetoggle", event => {
        button.setAttribute("aria-expanded", String(event.newState === "open"));
        panel.style.setProperty("--opener", `${button.offsetLeft + button.offsetWidth / 2}px`);
    });
}
