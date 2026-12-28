const DELAY = 800;
const DELAY_AFTER_ANOTHER = 400;
const ANOTHER = 200;
const GRACE = 100;
const GAP = 12;
const MARGIN = 8;

const box = document.querySelector<HTMLElement>("[data-tooltip-box]")!;
let timer = 0;
let closedAt = -ANOTHER;

const ownerOf = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>("[data-tooltip]") : null;

function show(owner: HTMLElement) {
    box.textContent = owner.dataset.tooltip!;
    box.showPopover();
    const { left, top, width } = owner.getBoundingClientRect();
    const centred = left + width / 2 - box.offsetWidth / 2;
    box.style.left = `${Math.max(MARGIN, Math.min(centred, innerWidth - box.offsetWidth - MARGIN))}px`;
    box.style.top = `${Math.max(MARGIN, top - box.offsetHeight - GAP)}px`;
}

function hide() {
    clearTimeout(timer);
    if (!box.matches(":popover-open")) return;
    box.hidePopover();
    closedAt = performance.now();
}

function schedule(owner: HTMLElement) {
    hide();
    const delay = performance.now() - closedAt < ANOTHER ? DELAY_AFTER_ANOTHER : DELAY;
    timer = window.setTimeout(show, delay, owner);
}

document.addEventListener("pointerover", ({ target, relatedTarget, pointerType }) => {
    if (target === box) return clearTimeout(timer);
    const owner = ownerOf(target);
    if (owner && owner !== ownerOf(relatedTarget) && pointerType !== "touch") schedule(owner);
});
document.addEventListener("pointerout", ({ target, relatedTarget }) => {
    const owner = ownerOf(target);
    if ((!owner && target !== box) || (owner && owner === ownerOf(relatedTarget))) return;
    clearTimeout(timer);
    timer = window.setTimeout(hide, GRACE);
});
document.addEventListener("focusin", ({ target }) => {
    const owner = ownerOf(target);
    if (owner?.matches(":focus-visible")) schedule(owner);
});
document.addEventListener("focusout", hide);
document.addEventListener("pointerdown", hide);
document.addEventListener("keydown", hide);
