import { Spring } from "../lib/spring";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

export function animateTray(tray: HTMLElement) {
    const radios = [...tray.querySelectorAll<HTMLInputElement>("input")];
    const popups = radios.map(radio => document.getElementById(radio.getAttribute("aria-describedby")!)!);
    const indicator = tray.querySelector<HTMLElement>("[data-indicator]")!;
    const chosen = () => radios.findIndex(radio => radio.checked);
    const slides = () => !reducedMotion.matches && getComputedStyle(indicator).display !== "none";

    const spring = new Spring(position => {
        const sliding = slides();
        indicator.style.transform = `translateX(${position * 100}%)`;
        popups.forEach((popup, i) => {
            const distance = sliding ? i - position : 0;
            popup.style.transform = `translateX(${distance / (1 + Math.abs(distance))}rem)`;
        });
    });
    const finishUnlessSliding = () => {
        if (!slides()) spring.finish();
    };

    tray.addEventListener("change", () => (slides() ? spring.to(chosen()) : spring.jump(chosen())));
    reducedMotion.addEventListener("change", finishUnlessSliding);
    new ResizeObserver(finishUnlessSliding).observe(tray);
    window.addEventListener("pageshow", () => spring.jump(chosen()));
    spring.jump(chosen());
    tray.dataset.animated = "";
}
